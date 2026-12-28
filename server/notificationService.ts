import { and, eq } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { alerts, notificationDeliveries, userNotifications, users } from '../src/db/schema.ts';

export type RiskLevel = 'low' | 'moderate' | 'high' | 'very-high';

const RISK_RANK: Record<RiskLevel, number> = {
  low: 1,
  moderate: 2,
  high: 3,
  'very-high': 4,
};

export function riskMeetsMinimum(alertRisk: string, minRisk: string): boolean {
  const a = RISK_RANK[alertRisk as RiskLevel] ?? 1;
  const m = RISK_RANK[minRisk as RiskLevel] ?? 3;
  return a >= m;
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const head = local.slice(0, Math.min(2, local.length));
  return `${head}***@${domain}`;
}

export function maskPhone(phone: string): string {
  if (phone.length < 6) return '***';
  return `${phone.slice(0, 3)}***${phone.slice(-3)}`;
}

export interface ChannelStatusInfo {
  inApp: { configured: true; provider: string; requiresConsent: false };
  browserPush: {
    configured: boolean;
    foregroundSupported: true;
    provider: string;
    missingEnvVars: string[];
  };
  email: {
    configured: boolean;
    provider: string;
    missingEnvVars: string[];
  };
  sms: {
    configured: boolean;
    provider: string;
    missingEnvVars: string[];
  };
}

export function getDeliveryChannelStatus(): ChannelStatusInfo {
  const resendKey = process.env['RESEND_API_KEY']?.trim();
  const sendgridKey = process.env['SENDGRID_API_KEY']?.trim();
  const fromEmail = process.env['ALERT_FROM_EMAIL']?.trim();
  const smtpHost = process.env['SMTP_HOST']?.trim();

  const emailProvider =
    resendKey && fromEmail
      ? 'Resend HTTPS API'
      : sendgridKey && fromEmail
        ? 'SendGrid HTTPS API'
        : smtpHost
          ? 'SMTP (requires runtime mailer wiring)'
          : 'Not configured';
  const emailConfigured = Boolean((resendKey || sendgridKey) && fromEmail);

  const twilioSid = process.env['TWILIO_ACCOUNT_SID']?.trim();
  const twilioToken = process.env['TWILIO_AUTH_TOKEN']?.trim();
  const twilioFrom = process.env['TWILIO_FROM_NUMBER']?.trim();
  const smsConfigured = Boolean(twilioSid && twilioToken && twilioFrom);

  const vapidPub = process.env['VAPID_PUBLIC_KEY']?.trim();
  const vapidPriv = process.env['VAPID_PRIVATE_KEY']?.trim();
  const webPushConfigured = Boolean(vapidPub && vapidPriv);

  return {
    inApp: {
      configured: true,
      provider: 'PostgreSQL Persistent Inbox',
      requiresConsent: false,
    },
    browserPush: {
      configured: webPushConfigured,
      foregroundSupported: true,
      provider: webPushConfigured
        ? 'Web Push (VAPID keys present)'
        : 'Foreground Browser Notifications only (no VAPID keys)',
      missingEnvVars: webPushConfigured ? [] : ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'],
    },
    email: {
      configured: emailConfigured,
      provider: emailProvider,
      missingEnvVars: emailConfigured
        ? []
        : ['RESEND_API_KEY (or SENDGRID_API_KEY)', 'ALERT_FROM_EMAIL'],
    },
    sms: {
      configured: smsConfigured,
      provider: smsConfigured ? 'Twilio REST API' : 'Not configured',
      missingEnvVars: smsConfigured
        ? []
        : ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM_NUMBER'],
    },
  };
}

function classificationLabel(classification: string): string {
  if (classification === 'official_agency') return 'OFFICIAL AGENCY WARNING';
  if (classification === 'admin_advisory') return 'PARVATRAKSHA ADMIN ADVISORY';
  if (classification === 'demo_scenario') return 'DEMO SCENARIO (NOT LIVE)';
  return 'PARVATRAKSHA MODEL-BASED ASSESSMENT';
}

async function sendRealEmail(params: {
  to: string;
  subject: string;
  textBody: string;
}): Promise<{ ok: boolean; provider: string; error?: string }> {
  const fromEmail = process.env['ALERT_FROM_EMAIL']?.trim();
  const resendKey = process.env['RESEND_API_KEY']?.trim();
  const sendgridKey = process.env['SENDGRID_API_KEY']?.trim();

  if (resendKey && fromEmail) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [params.to],
          subject: params.subject,
          text: params.textBody,
        }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        return { ok: false, provider: 'Resend', error: `HTTP ${res.status}: ${body.slice(0, 180)}` };
      }
      return { ok: true, provider: 'Resend HTTPS API' };
    } catch (err) {
      return { ok: false, provider: 'Resend', error: err instanceof Error ? err.message : 'Network error' };
    }
  }

  if (sendgridKey && fromEmail) {
    try {
      const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sendgridKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: params.to }] }],
          from: { email: fromEmail },
          subject: params.subject,
          content: [{ type: 'text/plain', value: params.textBody }],
        }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        return { ok: false, provider: 'SendGrid', error: `HTTP ${res.status}: ${body.slice(0, 180)}` };
      }
      return { ok: true, provider: 'SendGrid HTTPS API' };
    } catch (err) {
      return { ok: false, provider: 'SendGrid', error: err instanceof Error ? err.message : 'Network error' };
    }
  }

  return { ok: false, provider: 'unconfigured', error: 'No email API provider configured on backend.' };
}

async function sendRealSms(params: {
  to: string;
  body: string;
}): Promise<{ ok: boolean; provider: string; error?: string }> {
  const sid = process.env['TWILIO_ACCOUNT_SID']?.trim();
  const token = process.env['TWILIO_AUTH_TOKEN']?.trim();
  const from = process.env['TWILIO_FROM_NUMBER']?.trim();
  if (!sid || !token || !from) {
    return { ok: false, provider: 'unconfigured', error: 'Twilio SMS credentials not configured.' };
  }
  try {
    const form = new URLSearchParams({
      To: params.to,
      From: from,
      Body: params.body.slice(0, 1500),
    });
    const auth = Buffer.from(`${sid}:${token}`).toString('base64');
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return { ok: false, provider: 'Twilio', error: `HTTP ${res.status}: ${body.slice(0, 180)}` };
    }
    return { ok: true, provider: 'Twilio REST API' };
  } catch (err) {
    return { ok: false, provider: 'Twilio', error: err instanceof Error ? err.message : 'Network error' };
  }
}

export interface DispatchSummary {
  alertId: string;
  skippedReason?: string;
  eligibleUsers: number;
  inAppDelivered: number;
  emailDelivered: number;
  emailSkippedNoConsent: number;
  emailSkippedUnconfigured: number;
  emailFailed: number;
  browserSkippedNoConsent: number;
  browserSkippedUnconfigured: number;
  smsDelivered: number;
  smsSkippedNoConsent: number;
  smsSkippedUnconfigured: number;
  smsFailed: number;
}

export async function dispatchAlertNotifications(alertId: string): Promise<DispatchSummary> {
  const summary: DispatchSummary = {
    alertId,
    eligibleUsers: 0,
    inAppDelivered: 0,
    emailDelivered: 0,
    emailSkippedNoConsent: 0,
    emailSkippedUnconfigured: 0,
    emailFailed: 0,
    browserSkippedNoConsent: 0,
    browserSkippedUnconfigured: 0,
    smsDelivered: 0,
    smsSkippedNoConsent: 0,
    smsSkippedUnconfigured: 0,
    smsFailed: 0,
  };

  const [alertRow] = await db.select().from(alerts).where(eq(alerts.id, alertId)).limit(1);
  if (!alertRow) {
    summary.skippedReason = 'Alert not found.';
    return summary;
  }

  // HARD SAFETY GUARD: Never send demo alerts or cancelled alerts to real users
  if (alertRow.isDemo || alertRow.classification === 'demo_scenario') {
    summary.skippedReason = 'Demo scenario alerts are strictly isolated and never delivered to users.';
    return summary;
  }
  if (alertRow.lifecycleStatus === 'cancelled') {
    summary.skippedReason = 'Cancelled alerts are not dispatched.';
    return summary;
  }

  const channelStatus = getDeliveryChannelStatus();
  const alertChannels = (alertRow.notificationChannels ?? {}) as {
    email?: boolean;
    sms?: boolean;
    browser?: boolean;
  };
  const allUsers = await db.select().from(users);

  const label = classificationLabel(alertRow.classification);
  const subject = `[${label}] ${alertRow.riskLevel.toUpperCase()} — ${alertRow.title}`;
  const textBody = [
    `${label}`,
    `Title: ${alertRow.title}`,
    `Location: ${alertRow.location}, ${alertRow.district}, ${alertRow.state}`,
    `Risk Level: ${alertRow.riskLevel.toUpperCase()}`,
    `Observed At: ${alertRow.observedAt ?? alertRow.issuedAt}`,
    `Data Source: ${alertRow.dataSource ?? alertRow.sourceType}`,
    alertRow.reason ? `Rule / Reason: ${alertRow.reason}` : null,
    '',
    alertRow.description,
    '',
    'This message was sent only because you opted in to ParvatRaksha advisories. Verify emergency instructions with your local SDMA/DEOC or call 112.',
  ]
    .filter((v): v is string => Boolean(v))
    .join('\n');

  for (const user of allUsers) {
    const prefs = user.notificationPrefs ?? {
      emailAlerts: false,
      smsAlerts: false,
      browserAlerts: false,
      preferredState: 'ALL',
      minRiskLevel: 'high',
    };

    const stateMatches = prefs.preferredState === 'ALL' || prefs.preferredState === alertRow.state;
    const riskMatches = riskMeetsMinimum(alertRow.riskLevel, prefs.minRiskLevel);
    if (!stateMatches || !riskMatches) continue;

    summary.eligibleUsers += 1;

    // 1) In-App Persistent Inbox (deduplicated)
    const insertedNotif = await db
      .insert(userNotifications)
      .values({ userId: user.id, alertId: alertRow.id, isRead: false })
      .onConflictDoNothing({ target: [userNotifications.userId, userNotifications.alertId] })
      .returning({ id: userNotifications.id });

    if (insertedNotif.length > 0) {
      summary.inAppDelivered += 1;
    }

    await db
      .insert(notificationDeliveries)
      .values({
        alertId: alertRow.id,
        userId: user.id,
        channel: 'in_app',
        recipientHint: maskEmail(user.email),
        status: 'delivered',
        provider: 'PostgreSQL Persistent Inbox',
        deliveredAt: new Date(),
      })
      .onConflictDoNothing({
        target: [notificationDeliveries.alertId, notificationDeliveries.userId, notificationDeliveries.channel],
      });

    // Check existing delivery row helper so re-running never double-sends
    const existingDelivery = async (ch: string) => {
      const rows = await db
        .select({ id: notificationDeliveries.id })
        .from(notificationDeliveries)
        .where(
          and(
            eq(notificationDeliveries.alertId, alertRow.id),
            eq(notificationDeliveries.userId, user.id),
            eq(notificationDeliveries.channel, ch)
          )
        )
        .limit(1);
      return rows.length > 0;
    };

    // 2) Email (only with explicit consent + configured provider)
    if (alertChannels.email && !(await existingDelivery('email'))) {
      const hasConsent = Boolean(prefs.emailAlerts && user.consentEmailAt);
      if (!hasConsent) {
        summary.emailSkippedNoConsent += 1;
        await db
          .insert(notificationDeliveries)
          .values({
            alertId: alertRow.id,
            userId: user.id,
            channel: 'email',
            recipientHint: maskEmail(user.email),
            status: 'skipped_no_consent',
            provider: channelStatus.email.provider,
          })
          .onConflictDoNothing();
      } else if (!channelStatus.email.configured) {
        summary.emailSkippedUnconfigured += 1;
        await db
          .insert(notificationDeliveries)
          .values({
            alertId: alertRow.id,
            userId: user.id,
            channel: 'email',
            recipientHint: maskEmail(user.email),
            status: 'skipped_provider_unconfigured',
            provider: channelStatus.email.provider,
            errorMessage: 'Configure RESEND_API_KEY (or SENDGRID_API_KEY) and ALERT_FROM_EMAIL on backend.',
          })
          .onConflictDoNothing();
      } else {
        const res = await sendRealEmail({ to: user.email, subject, textBody });
        if (res.ok) summary.emailDelivered += 1;
        else summary.emailFailed += 1;
        await db
          .insert(notificationDeliveries)
          .values({
            alertId: alertRow.id,
            userId: user.id,
            channel: 'email',
            recipientHint: maskEmail(user.email),
            status: res.ok ? 'delivered' : 'failed',
            provider: res.provider,
            errorMessage: res.error ?? null,
            deliveredAt: res.ok ? new Date() : null,
          })
          .onConflictDoNothing();
      }
    }

    // 3) Browser Push (consent recorded; background push requires VAPID keys)
    if (alertChannels.browser && !(await existingDelivery('browser_push'))) {
      const hasConsent = Boolean(prefs.browserAlerts && user.consentBrowserAt);
      if (!hasConsent) {
        summary.browserSkippedNoConsent += 1;
        await db
          .insert(notificationDeliveries)
          .values({
            alertId: alertRow.id,
            userId: user.id,
            channel: 'browser_push',
            recipientHint: maskEmail(user.email),
            status: 'skipped_no_consent',
            provider: channelStatus.browserPush.provider,
          })
          .onConflictDoNothing();
      } else {
        summary.browserSkippedUnconfigured += 1;
        await db
          .insert(notificationDeliveries)
          .values({
            alertId: alertRow.id,
            userId: user.id,
            channel: 'browser_push',
            recipientHint: maskEmail(user.email),
            status: 'skipped_provider_unconfigured',
            provider: channelStatus.browserPush.provider,
            errorMessage: channelStatus.browserPush.configured
              ? 'VAPID keys present; background Web Push requires web-push sender wiring. Foreground notifications remain active.'
              : 'Configure VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT for closed-tab push. Foreground browser notifications remain available.',
          })
          .onConflictDoNothing();
      }
    }

    // 4) SMS (strictly Twilio + explicit consent + phone number)
    if (alertChannels.sms && !(await existingDelivery('sms'))) {
      const hasConsent = Boolean(prefs.smsAlerts && user.consentSmsAt && user.phoneE164);
      if (!hasConsent) {
        summary.smsSkippedNoConsent += 1;
        await db
          .insert(notificationDeliveries)
          .values({
            alertId: alertRow.id,
            userId: user.id,
            channel: 'sms',
            recipientHint: user.phoneE164 ? maskPhone(user.phoneE164) : 'no-phone',
            status: 'skipped_no_consent',
            provider: channelStatus.sms.provider,
          })
          .onConflictDoNothing();
      } else if (!channelStatus.sms.configured) {
        summary.smsSkippedUnconfigured += 1;
        await db
          .insert(notificationDeliveries)
          .values({
            alertId: alertRow.id,
            userId: user.id,
            channel: 'sms',
            recipientHint: maskPhone(user.phoneE164!),
            status: 'skipped_provider_unconfigured',
            provider: channelStatus.sms.provider,
            errorMessage: 'Configure TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER on backend.',
          })
          .onConflictDoNothing();
      } else {
        const res = await sendRealSms({
          to: user.phoneE164!,
          body: `${label}: ${alertRow.riskLevel.toUpperCase()} — ${alertRow.location}, ${alertRow.state}. ${alertRow.reason ?? alertRow.title}. Verify with SDMA/112.`,
        });
        if (res.ok) summary.smsDelivered += 1;
        else summary.smsFailed += 1;
        await db
          .insert(notificationDeliveries)
          .values({
            alertId: alertRow.id,
            userId: user.id,
            channel: 'sms',
            recipientHint: maskPhone(user.phoneE164!),
            status: res.ok ? 'delivered' : 'failed',
            provider: res.provider,
            errorMessage: res.error ?? null,
            deliveredAt: res.ok ? new Date() : null,
          })
          .onConflictDoNothing();
      }
    }
  }

  return summary;
}
