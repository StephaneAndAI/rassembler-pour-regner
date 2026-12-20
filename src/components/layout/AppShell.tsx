import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { useGameStore, type GameStoreHook } from '../../store/useGameStore';
import { TopHud } from './TopHud';
import { MobileBottomNav } from './MobileBottomNav';

export interface AppShellProps {
  storeHook?: GameStoreHook;
  leftPanel: ReactNode;
  centerPanel: ReactNode;
  rightPanel: ReactNode;
  actionsPanel?: ReactNode;
  institutionsPanel?: ReactNode;
  onOpenFreeText?: () => void;
}

/**
 * 3-breakpoint Dark Command Center shell with SINGLE-MOUNT DOM panels
 * (zero duplicated data-testid elements across Mobile / iPad / Desktop):
 * - Desktop (>= 1024px): 3-zone grid (Left metrics/actions | Center map/stage | Right news/chronicle)
 * - iPad (768–1023px): Main stage + right panel + slide-over left drawer (`tablet-drawer-toggle`)
 * - Mobile (< 768px): Active tab view + bottom navigation bar (`MobileBottomNav`)
 */
export function AppShell({
  storeHook = useGameStore,
  leftPanel,
  centerPanel,
  rightPanel,
  actionsPanel,
  institutionsPanel,
  onOpenFreeText,
}: AppShellProps) {
  const phase = storeHook((s) => s.game.phase);
  const mobileTab = storeHook((s) => s.mobileTab);
  const isTabletDrawerOpen = storeHook((s) => s.isTabletDrawerOpen);
  const setTabletDrawerOpen = storeHook((s) => s.setTabletDrawerOpen);

  const showLeftOnMobile =
    mobileTab === 'metrics' ||
    (mobileTab === 'actions' && !actionsPanel) ||
    (mobileTab === 'institutions' && !institutionsPanel);
  const showCenterOnMobile = mobileTab === 'map';
  const showRightOnMobile = mobileTab === 'news';

  const leftAsideClasses = isTabletDrawerOpen
    ? 'fixed inset-y-0 left-0 z-40 flex w-80 max-w-[85vw] flex-col gap-3 overflow-y-auto border-r border-slate-700 bg-[#0d1424] p-3 shadow-2xl lg:static lg:z-auto lg:col-span-3 lg:w-auto lg:max-w-none lg:overflow-visible lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none'
    : `${showLeftOnMobile ? 'flex' : 'hidden'} min-w-0 flex-col gap-3 md:hidden lg:col-span-3 lg:flex`;

  return (
    <div
      data-testid="app-shell"
      data-phase={phase}
      className="flex min-h-dvh w-full max-w-full flex-col overflow-x-clip bg-[#090D16] bg-command-grid text-slate-100"
    >
      <TopHud storeHook={storeHook} onOpenFreeText={onOpenFreeText} />

      {/* Tablet drawer backdrop (768px–1023px only) */}
      {isTabletDrawerOpen ? (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30 hidden bg-black/70 backdrop-blur-sm md:block lg:hidden"
          onClick={() => setTabletDrawerOpen(false)}
        />
      ) : null}

      <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-3 px-3 pb-20 pt-3 md:grid-cols-12 md:gap-4 md:px-4 md:pb-4 md:pt-4">
        {/* Left Command Panel (single DOM mount across Mobile / iPad Drawer / Desktop) */}
        <aside aria-label="Indicateurs et commandes" className={leftAsideClasses}>
          {isTabletDrawerOpen ? (
            <div className="flex items-center justify-between border-b border-slate-800 pb-2 lg:hidden">
              <span className="text-sm font-semibold text-slate-100">Tableau de bord</span>
              <button
                type="button"
                aria-label="Fermer le panneau latéral"
                onClick={() => setTabletDrawerOpen(false)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          ) : null}
          {leftPanel}
        </aside>

        {/* Optional dedicated Mobile-only Actions / Institutions panels */}
        {actionsPanel && mobileTab === 'actions' ? (
          <section aria-label="Actions politiques" className="flex min-w-0 flex-col gap-3 md:hidden">
            {actionsPanel}
          </section>
        ) : null}

        {institutionsPanel && mobileTab === 'institutions' ? (
          <section aria-label="Institutions" className="flex min-w-0 flex-col gap-3 md:hidden">
            {institutionsPanel}
          </section>
        ) : null}

        {/* Central Strategic Stage (single DOM mount) */}
        <section
          aria-label="Carte et vue stratégique"
          className={`${showCenterOnMobile ? 'flex' : 'hidden'} min-w-0 flex-col gap-3 md:col-span-8 md:flex lg:col-span-6`}
        >
          {centerPanel}
        </section>

        {/* Right Feed & Chronicle (single DOM mount) */}
        <aside
          aria-label="Actualités et chronique causale"
          className={`${showRightOnMobile ? 'flex' : 'hidden'} min-w-0 flex-col gap-3 md:col-span-4 md:flex lg:col-span-3`}
        >
          {rightPanel}
        </aside>
      </main>

      <MobileBottomNav storeHook={storeHook} />
    </div>
  );
}
