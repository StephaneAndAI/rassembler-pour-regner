import { BarChart3, Compass, Landmark, Map, Newspaper } from 'lucide-react';
import { useGameStore, type GameStoreHook, type MobileTab } from '../../store/useGameStore';

export interface MobileBottomNavProps {
  storeHook?: GameStoreHook;
}

const MOBILE_TABS: ReadonlyArray<{
  id: MobileTab;
  label: string;
  icon: typeof Map;
}> = [
  { id: 'map', label: 'Carte', icon: Map },
  { id: 'actions', label: 'Actions', icon: Compass },
  { id: 'news', label: 'Actus', icon: Newspaper },
  { id: 'institutions', label: 'Institutions', icon: Landmark },
  { id: 'metrics', label: 'Bilan', icon: BarChart3 },
];

export function MobileBottomNav({ storeHook = useGameStore }: MobileBottomNavProps) {
  const mobileTab = storeHook((s) => s.mobileTab);
  const setMobileTab = storeHook((s) => s.setMobileTab);
  const unreadCount = storeHook((s) => s.game.newsFeed.filter((n) => !n.read).length);

  return (
    <nav
      data-testid="mobile-bottom-nav"
      aria-label="Navigation principale mobile"
      className="safe-pb fixed inset-x-0 bottom-0 z-30 border-t border-slate-800 bg-[#0b1120]/95 backdrop-blur-md md:hidden"
    >
      <div
        role="tablist"
        aria-label="Navigation principale mobile"
        className="grid grid-cols-5 gap-0.5 px-1 py-1"
      >
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`mobile-nav-tab-${tab.id}`}
              onClick={() => setMobileTab(tab.id)}
              className={`relative flex min-h-12 min-w-11 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-[11px] font-medium transition ${
                active
                  ? 'bg-sky-500/15 text-sky-300'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{tab.label}</span>
              {tab.id === 'news' && unreadCount > 0 ? (
                <span
                  aria-label={`${unreadCount} dépêches non lues`}
                  className="tabular-nums absolute right-1.5 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-sky-500 px-1 text-[10px] font-bold text-slate-950"
                >
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
