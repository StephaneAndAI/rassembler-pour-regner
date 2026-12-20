import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

export type GaugeAccent = 'cyan' | 'emerald' | 'amber' | 'crimson' | 'violet';

export interface MetricGaugeProps {
  testId: string;
  label: string;
  value: number;
  delta?: number;
  inverted?: boolean;
  accent?: GaugeAccent;
  icon?: ReactNode;
  compact?: boolean;
  subtitle?: string;
}

function getFillColor(value: number, inverted: boolean, accent?: GaugeAccent): string {
  if (accent === 'violet') return 'bg-purple-500';
  if (accent === 'cyan') return 'bg-sky-400';

  const health = inverted ? 100 - value : value;
  if (health >= 60) return 'bg-emerald-500';
  if (health >= 35) return 'bg-amber-500';
  return 'bg-red-500';
}

function getValueTextColor(value: number, inverted: boolean, accent?: GaugeAccent): string {
  if (accent === 'violet') return 'text-[#c084fc]';
  if (accent === 'cyan') return 'text-sky-300';

  const health = inverted ? 100 - value : value;
  if (health >= 60) return 'text-emerald-300';
  if (health >= 35) return 'text-amber-300';
  return 'text-[#f87171]';
}

export function MetricGauge({
  testId,
  label,
  value,
  delta = 0,
  inverted = false,
  accent,
  icon,
  compact = false,
  subtitle,
}: MetricGaugeProps) {
  const rounded = Math.max(0, Math.min(100, Math.round(value)));
  const trend: 'up' | 'down' | 'flat' = delta > 0.2 ? 'up' : delta < -0.2 ? 'down' : 'flat';

  const isPositiveTrend =
    trend === 'flat' ? null : inverted ? trend === 'down' : trend === 'up';
  const trendColorClass =
    isPositiveTrend === null
      ? 'text-slate-300'
      : isPositiveTrend
        ? 'text-emerald-300'
        : 'text-[#f87171]';

  const barColor = getFillColor(rounded, inverted, accent);
  const valueColor = getValueTextColor(rounded, inverted, accent);
  const trendLabel =
    trend === 'up'
      ? `en hausse de ${Math.abs(Math.round(delta))}`
      : trend === 'down'
        ? `en baisse de ${Math.abs(Math.round(delta))}`
        : 'stable';

  return (
    <div
      data-testid={testId}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={rounded}
      aria-valuetext={`${rounded} sur 100, ${trendLabel}`}
      data-gauge-value={rounded}
      data-trend={trend}
      className={`rounded-lg border border-slate-800 bg-[#111827]/95 ${
        compact ? 'px-2.5 py-2' : 'px-3 py-2.5'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {icon ? (
            <span aria-hidden="true" className="shrink-0 text-slate-300">
              {icon}
            </span>
          ) : null}
          <span className="truncate text-xs font-medium text-slate-200">{label}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className={`tabular-nums text-sm font-semibold ${valueColor}`}>{rounded}</span>
          <span
            aria-hidden="true"
            className={`inline-flex items-center text-xs ${trendColorClass}`}
            title={trendLabel}
          >
            {trend === 'up' ? (
              <ArrowUpRight className="h-3.5 w-3.5" />
            ) : trend === 'down' ? (
              <ArrowDownRight className="h-3.5 w-3.5" />
            ) : (
              <Minus className="h-3.5 w-3.5" />
            )}
          </span>
        </div>
      </div>

      <div
        className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800"
        aria-hidden="true"
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColor}`}
          style={{ width: `${rounded}%` }}
        />
      </div>

      {subtitle && !compact ? (
        <p className="mt-1 text-[11px] text-slate-300">{subtitle}</p>
      ) : null}
    </div>
  );
}
