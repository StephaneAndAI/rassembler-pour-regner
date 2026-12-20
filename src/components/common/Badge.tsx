import type { ReactNode } from 'react';

export type BadgeTone = 'cyan' | 'emerald' | 'amber' | 'crimson' | 'violet' | 'slate';

export interface BadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  icon?: ReactNode;
  className?: string;
  testId?: string;
  title?: string;
  dataStep?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  cyan: 'border-sky-500/40 bg-sky-950/60 text-sky-300',
  emerald: 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300',
  amber: 'border-amber-500/40 bg-amber-950/60 text-amber-300',
  crimson: 'border-red-500/40 bg-red-950/60 text-[#f87171]',
  violet: 'border-purple-500/40 bg-purple-950/60 text-[#c084fc]',
  slate: 'border-slate-600/60 bg-slate-800/80 text-slate-200',
};

export function Badge({
  children,
  tone = 'slate',
  icon,
  className = '',
  testId,
  title,
  dataStep,
}: BadgeProps) {
  return (
    <span
      data-testid={testId}
      data-step={dataStep}
      title={title}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide ${TONE_CLASSES[tone]} ${className}`}
    >
      {icon ? <span aria-hidden="true" className="shrink-0">{icon}</span> : null}
      <span>{children}</span>
    </span>
  );
}
