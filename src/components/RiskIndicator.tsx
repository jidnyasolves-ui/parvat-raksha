import { AlertTriangle, CheckCircle2, HelpCircle, Info, ShieldAlert } from 'lucide-react';
import { useI18n } from '../i18n';
import { getRiskMeta, type EffectiveRiskLevel } from '../lib/riskEngine';

interface RiskIndicatorProps {
  level: EffectiveRiskLevel;
  showIcon?: boolean;
  compact?: boolean;
}

export function RiskIndicator({ level, showIcon = false, compact = false }: RiskIndicatorProps) {
  const { tRisk } = useI18n();
  const meta = getRiskMeta(level);

  const Icon =
    level === 'unknown'
      ? HelpCircle
      : level === 'very-high'
        ? ShieldAlert
        : level === 'high'
          ? AlertTriangle
          : level === 'moderate'
            ? Info
            : CheckCircle2;

  const label = level === 'unknown' ? meta.label : tRisk(level);

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${
        compact ? 'text-xs' : 'text-[13px]'
      }`}
      style={{ color: meta.text }}
    >
      {showIcon ? (
        <Icon className="w-4 h-4 shrink-0" style={{ color: meta.color }} aria-hidden="true" />
      ) : (
        <span
          className={`inline-block w-2.5 h-2.5 shrink-0 ${
            level === 'unknown' ? 'rounded-full border border-dashed border-[#414D46]' : 'rounded-[2px]'
          }`}
          style={{ backgroundColor: level === 'unknown' ? '#D9DED8' : meta.color }}
          aria-hidden="true"
        />
      )}
      <span>{label}</span>
    </span>
  );
}
