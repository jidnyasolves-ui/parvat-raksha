import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { AuthSplitLayout } from '../components/AuthSplitLayout';
import {
  fetchAdminStatusApi,
  loginAdminApi,
  setupAdminApi,
  type AdminStatusResponse,
  type AuthUserProfile,
} from '../lib/api';
import { setAppSessionToken } from '../lib/firebase';
import type { PageId, UserRole } from '../types/parvatraksha';

interface AdminLoginPageProps {
  role: UserRole;
  authUser: AuthUserProfile | null;
  onAdminAuthenticated: (user: AuthUserProfile) => Promise<void>;
  onContinueAsGuest: () => void;
  onNavigate: (page: PageId) => void;
}

export function AdminLoginPage({
  role,
  authUser,
  onAdminAuthenticated,
  onContinueAsGuest,
  onNavigate,
}: AdminLoginPageProps) {
  const [status, setStatus] = useState<AdminStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchAdminStatusApi()
      .then((res) => {
        if (active) setStatus(res);
      })
      .catch(() => {
        if (active) setError('Unable to check administrator login status.');
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (status?.setupRequired) {
      if (password.length < 12) {
        setError('Administrator password must be at least 12 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = status?.setupRequired
        ? await setupAdminApi({
            name: name.trim(),
            email: email.trim(),
            password,
            confirmPassword,
          })
        : await loginAdminApi({
            email: email.trim(),
            password,
          });
      setAppSessionToken(res.token);
      setNotice('Administrator session verified. Opening Admin Console…');
      await onAdminAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Administrator authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout
      onNavigate={onNavigate}
      variant="admin"
      eyebrow="ParvatRaksha · Authorized Administration"
      headline="Protected Governance for Critical Warnings."
      description="Restricted to the single verified administrator account for report verification, dataset synchronization, alert publication, and activity oversight."
    >
      <div className="space-y-4">
        {role === 'user' && authUser && (
          <div
            role="alert"
            className="p-4 bg-[#FBF0F0] border border-[#C94040]/30 rounded-xl flex items-start gap-3 text-xs text-[#611B1B]"
          >
            <ShieldAlert className="w-5 h-5 text-[#C94040] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <div className="font-semibold">Regular User Session Active</div>
              <p className="leading-relaxed">
                Signed in as <strong>{authUser.email}</strong> with regular user permissions.
                Administrator access requires separate password verification below. Email addresses alone never grant admin access.
              </p>
            </div>
          </div>
        )}

        <div className="bg-white border border-[#D9DED8] rounded-xl shadow-[0_12px_36px_rgba(24,61,50,0.06)] p-7 sm:p-8 space-y-5">
          {/* Header */}
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#183D32] text-[#F5F2E9] flex items-center justify-center shrink-0">
              {status?.setupRequired ? (
                <KeyRound className="w-5 h-5 text-[#F2B544]" aria-hidden="true" />
              ) : (
                <Lock className="w-5 h-5 text-[#A8BFA5]" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold tracking-tight text-[#183D32]">
                {status?.setupRequired ? 'First-Run Admin Setup' : 'Administrator Sign In'}
              </h2>
              <p className="text-[12.5px] text-[#4B5B52] mt-1 leading-relaxed">
                {status?.setupRequired
                  ? 'Configure the single administrator account once. This setup locks permanently after submission.'
                  : 'Sign in with your verified administrator email and secret password.'}
              </p>
            </div>
          </div>

          {loadingStatus ? (
            <div className="py-8 text-center text-xs text-[#6C7B72]">
              Checking administrator setup status…
            </div>
          ) : (
            <>
              {status?.envPasswordConfigured && (
                <div className="p-3 bg-[#EAF4EE] border border-[#3D9565]/30 rounded-lg text-[11.5px] text-[#1F5437] flex items-start gap-2.5 leading-relaxed">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#3D9565]" aria-hidden="true" />
                  <span>
                    Administrator authentication is protected by the server secret{' '}
                    <code className="font-mono font-semibold">ADMIN_PASSCODE</code>.
                  </span>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="p-3 bg-[#FBF0F0] border border-[#C94040]/30 rounded-lg text-xs text-[#8E2424] flex items-start gap-2.5 leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 text-[#C94040] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {notice && (
                <div
                  role="status"
                  className="p-3 bg-[#EAF4EE] border border-[#3D9565]/30 rounded-lg text-xs text-[#1F5437] flex items-start gap-2.5 leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#3D9565] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{notice}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                {status?.setupRequired && (
                  <div>
                    <label htmlFor="admin-name" className="block font-medium text-[#1D2B24] mb-1.5">
                      Administrator Name
                    </label>
                    <input
                      id="admin-name"
                      required
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full h-11 px-3.5 text-[13.5px] bg-[#FAF8F2] border border-[#D9DED8] rounded-lg text-[#1D2B24] placeholder:text-[#7E8C84]"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="admin-email" className="block font-medium text-[#1D2B24] mb-1.5">
                    Administrator Email
                  </label>
                  <input
                    id="admin-email"
                    required
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@example.com"
                    className="w-full h-11 px-3.5 text-[13.5px] bg-[#FAF8F2] border border-[#D9DED8] rounded-lg text-[#1D2B24] placeholder:text-[#7E8C84]"
                  />
                </div>

                <div>
                  <label htmlFor="admin-password" className="block font-medium text-[#1D2B24] mb-1.5">
                    {status?.setupRequired
                      ? 'Create Strong Password (min 12 chars)'
                      : 'Administrator Password'}
                  </label>
                  <div className="relative">
                    <input
                      id="admin-password"
                      required
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={status?.setupRequired ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        status?.setupRequired ? 'At least 12 characters' : 'Enter administrator password'
                      }
                      className="w-full h-11 pl-3.5 pr-11 text-[13.5px] bg-[#FAF8F2] border border-[#D9DED8] rounded-lg text-[#1D2B24] placeholder:text-[#7E8C84]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md text-[#6C7B72] hover:text-[#183D32] hover:bg-[#ECE8DD]/70 transition-colors"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {status?.setupRequired && (
                  <div>
                    <label htmlFor="admin-confirm" className="block font-medium text-[#1D2B24] mb-1.5">
                      Confirm Administrator Password
                    </label>
                    <div className="relative">
                      <input
                        id="admin-confirm"
                        required
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter administrator password"
                        className="w-full h-11 pl-3.5 pr-11 text-[13.5px] bg-[#FAF8F2] border border-[#D9DED8] rounded-lg text-[#1D2B24] placeholder:text-[#7E8C84]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md text-[#6C7B72] hover:text-[#183D32] hover:bg-[#ECE8DD]/70 transition-colors"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 bg-[#183D32] hover:bg-[#214F41] disabled:opacity-55 text-[#F5F2E9] font-semibold text-[13.5px] rounded-lg inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  {submitting
                    ? 'Verifying…'
                    : status?.setupRequired
                      ? 'Configure Administrator Account'
                      : 'Sign In as Administrator'}
                </button>
              </form>

              <button
                type="button"
                disabled={submitting}
                onClick={onContinueAsGuest}
                className="w-full h-10 bg-[#FAF8F2] hover:bg-[#ECE8DD] border border-[#D9DED8] text-[#183D32] font-medium text-xs rounded-lg inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Compass className="w-3.5 h-3.5 text-[#477A5C]" aria-hidden="true" />
                <span>Explore Public Dashboard as Guest</span>
              </button>

              <div className="pt-4 border-t border-[#D9DED8]/75 text-[11.5px] text-[#6C7B72] leading-relaxed flex flex-wrap items-center justify-between gap-2">
                {status?.setupRequired ? (
                  <span>
                    Or set <code className="font-mono text-[#183D32]">ADMIN_PASSCODE</code> in{' '}
                    <strong>Settings → Secrets</strong> before sharing.
                  </span>
                ) : (
                  <span>Not an administrator?</span>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="text-[#477A5C] font-semibold hover:text-[#183D32] hover:underline whitespace-nowrap"
                >
                  User Login
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </AuthSplitLayout>
  );
}
