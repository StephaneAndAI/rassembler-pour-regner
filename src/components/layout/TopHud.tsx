import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Info,
  Loader2,
  Menu,
  MessageSquareText,
  Save,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GamePhase } from '../../engine/types';
import { formatDateFr } from '../../engine/clock';
import { useGameStore, type GameStoreHook } from '../../store/useGameStore';
import { Badge } from '../common/Badge';
import { SpeedControls } from './SpeedControls';

const PHASE_LABELS_FR: Record<GamePhase, string> = {
  setup: 'Préparation',
  campaign: 'Campagne 2027',
  between_rounds: 'Entre-deux-tours',
  presidency: 'Quinquennat 2027–2032',
  ended: 'Bilan final',
};

export interface TopHudProps {
  storeHook?: GameStoreHook;
  onOpenFreeText?: () => void;
}

export function TopHud({ storeHook = useGameStore, onOpenFreeText }: TopHudProps) {
  const playerName = storeHook((s) => s.game.player.name);
  const partyName = storeHook((s) => s.game.player.partyName);
  const phase = storeHook((s) => s.game.phase);
  const day = storeHook((s) => s.game.day);
  const currentDate = storeHook((s) => s.game.currentDate);
  const speed = storeHook((s) => s.game.speed);
  const pausedReason = storeHook((s) => s.game.pausedReason);
  const soundMuted = storeHook((s) => s.preferences.soundMuted);
  const saveIndicator = storeHook((s) => s.lastSaveIndicator);
  const isTabletDrawerOpen = storeHook((s) => s.isTabletDrawerOpen);

  const toggleMute = storeHook((s) => s.toggleMute);
  const openSaveModal = storeHook((s) => s.openSaveModal);
  const openSettings = storeHook((s) => s.openSettings);
  const openCodex = storeHook((s) => s.openCodex);
  const openCredits = storeHook((s) => s.openCredits);
  const setTabletDrawerOpen = storeHook((s) => s.setTabletDrawerOpen);

  const formattedDate = formatDateFr(currentDate);

  return (
    <header
      data-testid="top-hud"
      className="safe-pt sticky top-0 z-30 w-full border-b border-slate-800 bg-[#0b1120]/95 backdrop-blur-md"
    >
      <div className="tricolor-hairline" aria-hidden="true" />

      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4">
        {/* Left: Identity & Phase */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            data-testid="tablet-drawer-toggle"
            aria-label="Afficher ou masquer le panneau latéral"
            aria-expanded={isTabletDrawerOpen}
            onClick={() => setTabletDrawerOpen(!isTabletDrawerOpen)}
            className="hidden min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-slate-200 transition hover:bg-slate-800 md:inline-flex lg:hidden"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="hud-player-name"
                className="truncate text-sm font-semibold text-slate-100 sm:text-base"
              >
                {playerName}
              </span>
              <Badge testId="hud-phase-badge" tone="cyan">
                {PHASE_LABELS_FR[phase]}
              </Badge>
            </div>
            <p className="hidden truncate text-xs text-slate-300 sm:block">{partyName}</p>
          </div>
        </div>

        {/* Center: Date & Simulation Speed */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div
            data-testid="hud-date"
            data-day={day}
            data-date-iso={currentDate}
            className="tabular-nums flex min-h-11 items-center gap-2 rounded-xl border border-slate-700/80 bg-[#0d1424] px-3 py-1.5"
          >
            <Calendar className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
            <div className="leading-tight">
              <div className="tabular-nums text-xs font-semibold text-slate-100 sm:text-sm">
                {formattedDate}
              </div>
              <div className="tabular-nums text-[11px] text-slate-300">Jour {day}</div>
            </div>
          </div>

          <SpeedControls storeHook={storeHook} />

          {speed === 0 && pausedReason ? (
            <span
              data-testid="hud-pause-reason"
              className="hidden max-w-xs truncate rounded-lg border border-amber-500/40 bg-amber-950/50 px-2.5 py-1 text-xs font-medium text-amber-200 xl:inline-block"
              title={pausedReason}
            >
              {pausedReason}
            </span>
          ) : null}
        </div>

        {/* Right: Auto-Save Badge & Utility Actions */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div
            data-testid="hud-autosave-badge"
            data-autosave-trigger={saveIndicator.trigger ?? 'none'}
            data-autosave-day={saveIndicator.day}
            data-autosave-seq={saveIndicator.seq}
            role="status"
            aria-live="polite"
            className="flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0d1424] px-2.5 text-xs font-medium text-slate-200"
            title={
              saveIndicator.decisionLabel
                ? `Dernière sauvegarde : ${saveIndicator.decisionLabel}`
                : 'Sauvegarde automatique active (fin de journée & post-décision)'
            }
          >
            {saveIndicator.status === 'saving' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" aria-hidden="true" />
            ) : (
              <CheckCircle2
                className={`h-3.5 w-3.5 ${
                  saveIndicator.status === 'error' ? 'text-[#f87171]' : 'text-emerald-400'
                }`}
                aria-hidden="true"
              />
            )}
            <span className="hidden sm:inline">
              {saveIndicator.status === 'saving'
                ? 'Sauvegarde…'
                : saveIndicator.status === 'error'
                  ? 'Échec sauv.'
                  : 'Sauvegardé'}
            </span>
          </div>

          {onOpenFreeText ? (
            <button
              type="button"
              data-testid="hud-freetext-btn"
              onClick={onOpenFreeText}
              aria-label="Prendre une initiative en saisie libre"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-950/60 px-2.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-900/70 sm:px-3"
            >
              <MessageSquareText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Saisie libre</span>
            </button>
          ) : null}

          <button
            type="button"
            data-testid="hud-audio-mute-toggle"
            aria-label={soundMuted ? 'Réactiver les effets sonores' : 'Couper le son'}
            aria-pressed={soundMuted}
            onClick={() => void toggleMute()}
            className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg border transition ${
              soundMuted
                ? 'border-amber-500/50 bg-amber-950/40 text-amber-200 hover:bg-amber-900/50'
                : 'border-slate-700 bg-slate-900/90 text-slate-200 hover:bg-slate-800'
            }`}
          >
            {soundMuted ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            data-testid="hud-saveload-btn"
            aria-label="Sauvegardes et import/export JSON"
            onClick={() => openSaveModal(true)}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-slate-200 transition hover:bg-slate-800"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="hud-codex-btn"
            aria-label="Ouvrir le Codex de la Ve République"
            onClick={() => openCodex(true)}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-slate-200 transition hover:bg-slate-800"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="hud-credits-btn"
            aria-label="Ouvrir les crédits et mentions légales"
            onClick={() => openCredits(true)}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-slate-200 transition hover:bg-slate-800"
          >
            <Info className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            data-testid="hud-settings-btn"
            aria-label="Ouvrir les réglages"
            onClick={() => openSettings(true)}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-slate-200 transition hover:bg-slate-800"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
