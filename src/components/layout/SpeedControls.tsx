import { FastForward, Pause, Play, Rewind, Zap } from 'lucide-react';
import type { SimulationSpeed } from '../../engine/types';
import { SPEED_LABELS } from '../../engine/constants';
import { useGameStore, type GameStoreHook } from '../../store/useGameStore';

export interface SpeedControlsProps {
  storeHook?: GameStoreHook;
  compact?: boolean;
}

const SPEED_ITEMS: ReadonlyArray<{
  speed: SimulationSpeed;
  shortLabel: string;
  ariaLabel: string;
  icon: typeof Pause;
}> = [
  { speed: 0, shortLabel: 'Pause', ariaLabel: 'Mettre en pause (Espace)', icon: Pause },
  { speed: 1, shortLabel: '1×', ariaLabel: 'Vitesse lente — 5 secondes par jour (1)', icon: Rewind },
  { speed: 2, shortLabel: '2×', ariaLabel: 'Vitesse normale — 2,5 secondes par jour (2)', icon: Play },
  { speed: 3, shortLabel: '3×', ariaLabel: 'Vitesse rapide — 1,2 seconde par jour (3)', icon: FastForward },
  { speed: 4, shortLabel: '4×', ariaLabel: 'Vitesse ultra — 0,5 seconde par jour (4)', icon: Zap },
];

export function SpeedControls({ storeHook = useGameStore, compact = false }: SpeedControlsProps) {
  const speed = storeHook((s) => s.game.speed);
  const setSpeed = storeHook((s) => s.setSpeed);
  const isPaused = speed === 0;

  return (
    <div
      data-testid="speed-controls"
      data-paused={String(isPaused)}
      data-speed={String(speed)}
      role="group"
      aria-label="Contrôles de vitesse de simulation"
      className="inline-flex items-center gap-1 rounded-xl border border-slate-700/80 bg-[#0d1424] p-1"
    >
      {SPEED_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = speed === item.speed;
        const isPauseBtn = item.speed === 0;
        const activeClasses = isPauseBtn
          ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
          : 'border-sky-400/80 bg-sky-500/20 text-sky-200';

        return (
          <button
            key={item.speed}
            type="button"
            data-testid={`speed-btn-${item.speed}`}
            aria-label={item.ariaLabel}
            aria-pressed={active}
            title={SPEED_LABELS[item.speed]}
            onClick={() => setSpeed(item.speed)}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-semibold transition ${
              active
                ? activeClasses
                : 'border-transparent bg-transparent text-slate-300 hover:border-slate-700 hover:bg-slate-800/80 hover:text-white'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!compact ? <span className="hidden xl:inline">{item.shortLabel}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
