import type { ReactNode } from 'react';
import { X } from 'lucide-react';

export interface ResponsiveSheetProps {
  open: boolean;
  onClose?: () => void;
  title: string;
  subtitle?: string;
  dismissible?: boolean;
  testId?: string;
  closeTestId?: string;
  maxWidthClass?: string;
  headerRight?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Adaptive modal / bottom-sheet container for PC, iPad, and Mobile.
 * Supports `dismissible={false}` for mandatory blocking consequence decisions (F-45).
 */
export function ResponsiveSheet({
  open,
  onClose,
  title,
  subtitle,
  dismissible = true,
  testId,
  closeTestId,
  maxWidthClass = 'max-w-2xl',
  headerRight,
  children,
  footer,
}: ResponsiveSheetProps) {
  if (!open) return null;

  const titleId = testId ? `${testId}-title` : 'responsive-sheet-title';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="presentation"
      onClick={(e) => {
        if (dismissible && e.target === e.currentTarget && onClose) {
          onClose();
        }
      }}
    >
      <div
        data-testid={testId}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-700/90 bg-[#111827] text-slate-100 shadow-2xl sm:rounded-2xl ${maxWidthClass}`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 bg-[#0d1424] px-4 py-3.5 sm:px-5">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-base font-semibold tracking-tight text-slate-100 sm:text-lg">
              {title}
            </h2>
            {subtitle ? <p className="mt-0.5 text-xs text-slate-300">{subtitle}</p> : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {headerRight}
            {dismissible && onClose ? (
              <button
                type="button"
                data-testid={closeTestId}
                onClick={onClose}
                aria-label="Fermer la fenêtre"
                className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 transition hover:bg-slate-700 hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">{children}</div>

        {footer ? (
          <div className="safe-pb border-t border-slate-800 bg-[#0d1424] px-4 py-3 sm:px-5">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
