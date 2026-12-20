import { useEffect, useState, type ReactNode } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  Building2,
  Coins,
  Compass,
  Flame,
  Globe2,
  HeartPulse,
  Info,
  Landmark,
  Leaf,
  Newspaper,
  Play,
  RotateCcw,
  Save,
  Scale,
  Settings,
  Shield,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import type { DifficultyLevel, MapScale } from './engine/types';
import { DIFFICULTY_LIST } from './engine/difficulty';
import { formatDateFr } from './engine/clock';
import { applyMetricDelta } from './engine/runtime';
import { useGameStore, type AppScreen, type GameStoreHook } from './store/useGameStore';
import { useSimulationClock } from './hooks/useSimulationClock';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { Badge } from './components/common/Badge';
import { MetricGauge } from './components/common/MetricGauge';
import { OnboardingCodexModal } from './components/common/OnboardingCodexModal';
import { ResponsiveSheet } from './components/common/ResponsiveSheet';
import { AppShell } from './components/layout/AppShell';
import { SaveLoadModal } from './components/layout/SaveLoadModal';
import { SettingsModal } from './components/layout/SettingsModal';
import { bootstrapGameEngine } from './engine/bootstrap';
import { NewGameWizard } from './components/screens/NewGameWizard';
import { GameScreen } from './components/screens/GameScreen';

bootstrapGameEngine();

export interface AppProps {
  storeHook?: GameStoreHook;
  screenSlots?: Partial<Record<AppScreen, ReactNode>>;
}

function DefaultTitleScreen({ storeHook }: { storeHook: GameStoreHook }) {
  const hasAutoSave = storeHook((s) => s.hasAutoSave);
  const autoSaveMeta = storeHook((s) => s.autoSaveMeta);
  const setScreen = storeHook((s) => s.setScreen);
  const resumeAutoSave = storeHook((s) => s.resumeAutoSave);
  const openSaveModal = storeHook((s) => s.openSaveModal);
  const openSettings = storeHook((s) => s.openSettings);
  const openCodex = storeHook((s) => s.openCodex);
  const openCredits = storeHook((s) => s.openCredits);

  return (
    <main
      data-testid="title-screen"
      className="safe-pt safe-pb flex min-h-dvh w-full flex-col items-center justify-center bg-[#090D16] bg-command-grid px-4 py-10 text-slate-100"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-[#111827]/95 p-6 shadow-2xl sm:p-8">
        <div className="tricolor-hairline mb-6 rounded-full" aria-hidden="true" />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge testId="beta-version-badge" tone="cyan" icon={<Sparkles className="h-3.5 w-3.5" />}>
              v0.1 Bêta — 100 % Hors-ligne
            </Badge>
            <Badge
              testId="env-badge"
              tone={import.meta.env.VITE_APP_ENV === 'dev' ? 'amber' : 'emerald'}
            >
              {import.meta.env.VITE_APP_ENV_LABEL ?? (import.meta.env.DEV ? 'DEV / TEST' : 'PROD')}
            </Badge>
          </div>
          <Badge tone="slate">Présidentielle 2027 & Quinquennat</Badge>
        </div>

        <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Rassembler pour Régner
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-300 sm:text-base">
          Simulateur stratégique de la Ve République : bâtissez votre candidature 2027, décrochez
          vos 500 parrainages, remportez l’Élysée et gouvernez face au Parlement, au Cabinet et aux
          crises nationales et mondiales.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          {hasAutoSave ? (
            <button
              type="button"
              data-testid="title-resume-btn"
              onClick={() => void resumeAutoSave()}
              className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-emerald-400/70 bg-emerald-600/20 px-5 py-3 text-left text-emerald-100 transition hover:bg-emerald-600/30"
            >
              <span className="flex items-center gap-2.5 text-sm font-semibold sm:text-base">
                <RotateCcw className="h-5 w-5 text-emerald-300" aria-hidden="true" />
                <span>Reprendre la partie</span>
              </span>
              {autoSaveMeta ? (
                <span className="tabular-nums text-xs text-emerald-200">
                  {autoSaveMeta.playerName} • {formatDateFr(autoSaveMeta.currentDate)}
                </span>
              ) : null}
            </button>
          ) : null}

          <button
            type="button"
            data-testid="title-new-game-btn"
            onClick={() => setScreen('setup')}
            className="flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-sky-400/80 bg-sky-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-sky-600 sm:text-base"
          >
            <Play className="h-5 w-5" aria-hidden="true" />
            <span>Nouvelle campagne 2027</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <button
              type="button"
              data-testid="title-load-btn"
              onClick={() => openSaveModal(true)}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-3 text-xs font-medium text-slate-200 transition hover:bg-slate-800 sm:text-sm"
            >
              <Save className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>Charger</span>
            </button>

            <button
              type="button"
              data-testid="title-settings-btn"
              onClick={() => openSettings(true)}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-3 text-xs font-medium text-slate-200 transition hover:bg-slate-800 sm:text-sm"
            >
              <Settings className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>Réglages</span>
            </button>

            <button
              type="button"
              data-testid="title-codex-btn"
              onClick={() => openCodex(true)}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-3 text-xs font-medium text-slate-200 transition hover:bg-slate-800 sm:text-sm"
            >
              <BookOpen className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>Codex</span>
            </button>

            <button
              type="button"
              data-testid="title-credits-btn"
              onClick={() => openCredits(true)}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-3 text-xs font-medium text-slate-200 transition hover:bg-slate-800 sm:text-sm"
            >
              <Info className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>Crédits</span>
            </button>
          </div>
        </div>

        <p
          data-testid="title-disclaimer"
          className="mt-6 rounded-lg border border-slate-800 bg-[#0d1424] px-3.5 py-2.5 text-xs leading-relaxed text-slate-300"
        >
          Œuvre de simulation et de satire politique. Les personnalités politiques sont centralisées
          dans un registre commutable en un clic depuis les Réglages (vrais noms 2027 ou pseudonymes
          sécurisés).
        </p>
      </div>
    </main>
  );
}

export function DefaultSetupScreen({ storeHook }: { storeHook: GameStoreHook }) {
  const envDifficulty = storeHook((s) => s.environmentDifficulty);
  const noRollbackMode = storeHook((s) => s.preferences.noRollbackMode);
  const startNewGame = storeHook((s) => s.startNewGame);
  const updatePreferences = storeHook((s) => s.updatePreferences);
  const setScreen = storeHook((s) => s.setScreen);

  const [playerName, setPlayerName] = useState('Camille Laurent');
  const [partyName, setPartyName] = useState('Mouvement Républicain 2027');
  const [slogan, setSlogan] = useState('Rassembler le pays, gouverner dans la clarté');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(envDifficulty ?? 'moyen');

  const selectedDiff = DIFFICULTY_LIST.find((d) => d.id === difficulty) ?? DIFFICULTY_LIST[1];

  return (
    <main
      data-testid="new-game-wizard"
      className="safe-pt safe-pb flex min-h-dvh w-full flex-col items-center justify-center bg-[#090D16] bg-command-grid px-4 py-8 text-slate-100"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-[#111827]/95 p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-4">
          <div>
            <h1 className="text-xl font-bold text-white">Préparer votre candidature 2027</h1>
            <p className="text-xs text-slate-300">
              Identité politique et paramètres de difficulté avant l’entrée en campagne
            </p>
          </div>
          <Badge testId="wizard-step-indicator" dataStep="1" tone="cyan">
            Étape 1 / 1
          </Badge>
        </div>

        <form
          className="mt-5 space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            void startNewGame({
              playerName,
              partyName,
              slogan,
              difficulty,
            });
          }}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-200">Nom du candidat</span>
              <input
                type="text"
                required
                data-testid="wizard-input-name"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                className="min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-200">Parti ou mouvement</span>
              <input
                type="text"
                required
                data-testid="wizard-input-party"
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                className="min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-200">Slogan de campagne</span>
            <input
              type="text"
              data-testid="wizard-input-slogan"
              value={slogan}
              onChange={(e) => setSlogan(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
            />
          </label>

          <fieldset className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="text-sm font-semibold text-slate-100">Mode de difficulté</legend>
              <Badge
                testId="wizard-difficulty-pandemic-badge"
                tone={selectedDiff.pandemicEligible ? 'violet' : 'emerald'}
              >
                {selectedDiff.pandemicEligible
                  ? 'Pandémie extrême possible (~20 %)'
                  : '0 % pandémie garantie'}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DIFFICULTY_LIST.map((cfg) => {
                const active = cfg.id === difficulty;
                return (
                  <button
                    key={cfg.id}
                    type="button"
                    data-testid={`wizard-difficulty-${cfg.id}`}
                    aria-pressed={active}
                    onClick={() => setDifficulty(cfg.id)}
                    className={`min-h-16 rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-sky-400 bg-sky-950/60 text-sky-100'
                        : 'border-slate-800 bg-slate-900/60 text-slate-200 hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{cfg.label}</span>
                      <span className="tabular-nums text-[11px] text-slate-300">
                        {cfg.startingParrainages} parrainages
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300">{cfg.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0d1424] px-3.5 py-2.5">
            <div>
              <div className="text-sm font-medium text-slate-100">
                Mode sans retour arrière (facultatif)
              </div>
              <p className="text-xs text-slate-300">
                La sauvegarde automatique fin de journée et post-décision reste toujours active.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={noRollbackMode}
              aria-label="Activer le mode sans retour arrière"
              data-testid="wizard-no-rollback-toggle"
              onClick={() => void updatePreferences({ noRollbackMode: !noRollbackMode })}
              className={`relative inline-flex min-h-11 min-w-14 shrink-0 items-center rounded-full border p-1 transition ${
                noRollbackMode
                  ? 'justify-end border-amber-400 bg-amber-500/30'
                  : 'justify-start border-slate-700 bg-slate-800'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-6 w-6 rounded-full ${
                  noRollbackMode ? 'bg-amber-300' : 'bg-slate-400'
                }`}
              />
            </button>
          </div>

          <div className="flex flex-wrap justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setScreen('title')}
              className="min-h-11 rounded-xl border border-slate-700 bg-slate-900 px-4 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
            >
              Retour
            </button>
            <button
              type="submit"
              data-testid="wizard-launch-btn"
              className="min-h-11 rounded-xl border border-sky-400/80 bg-sky-700 px-6 text-sm font-semibold text-white transition hover:bg-sky-600"
            >
              Lancer la campagne 2027
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}

export function DefaultGameScreen({ storeHook }: { storeHook: GameStoreHook }) {
  const game = storeHook((s) => s.game);
  const setActiveScale = storeHook((s) => s.setActiveScale);
  const commitDecision = storeHook((s) => s.commitDecision);

  const ind = game.indicators;
  const intl = game.international;
  const d = game.metricsDeltaTick;

  const scales: ReadonlyArray<{ id: MapScale; label: string; badge: number }> = [
    {
      id: 'international',
      label: 'Monde',
      badge: game.presidency.dossiers.filter((dos) => dos.pendingAction).length,
    },
    {
      id: 'national',
      label: 'France',
      badge: game.activeCrises.filter((c) => c.scale === 'national').length,
    },
    {
      id: 'paris',
      label: 'Paris',
      badge: game.pendingDecisions.length,
    },
  ];

  const handleCabinetDecision = () => {
    void commitDecision(
      'Directive de cabinet : réunion stratégique',
      (prev) => {
        const updated = applyMetricDelta(prev, {
          popularite: 1,
          credibilite: 2,
          tensionSociale: -1,
        });
        const entryId = `chr-cabinet-${prev.day}-${prev.chronicle.length}`;
        return {
          ...updated,
          chronicle: [
            {
              id: entryId,
              day: prev.day,
              date: prev.currentDate,
              category: 'cabinet' as const,
              title: 'Directive de cabinet engagée',
              detailFr:
                'Votre équipe de campagne ajuste la feuille de route stratégique (sauvegarde post-décision immédiate).',
              deltas: { popularite: 1, credibilite: 2, tensionSociale: -1 },
            },
            ...updated.chronicle,
          ].slice(0, 250),
          lastAudioCue: 'click' as const,
        };
      },
      { audioCue: 'click', haptic: 'medium' },
    );
  };

  const leftPanel = (
    <section
      data-testid="metrics-panel"
      aria-label="Jauges nationales et piliers internationaux"
      className="space-y-3"
    >
      <div className="rounded-xl border border-slate-800 bg-[#111827]/95 p-3">
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
          Indicateurs nationaux
        </h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
          <MetricGauge
            testId="gauge-popularite"
            label="Popularité"
            value={ind.popularite}
            delta={d.popularite}
            icon={<Users className="h-3.5 w-3.5" />}
            compact
          />
          <MetricGauge
            testId="gauge-financesPubliques"
            label="Finances publiques"
            value={ind.financesPubliques}
            delta={d.financesPubliques}
            icon={<Coins className="h-3.5 w-3.5" />}
            compact
          />
          <MetricGauge
            testId="gauge-economie"
            label="Économie & Emploi"
            value={ind.economie}
            delta={d.economie}
            icon={<TrendingUp className="h-3.5 w-3.5" />}
            compact
          />
          <MetricGauge
            testId="gauge-tensionSociale"
            label="Tension sociale"
            value={ind.tensionSociale}
            delta={d.tensionSociale}
            inverted
            icon={<Flame className="h-3.5 w-3.5" />}
            compact
          />
          <MetricGauge
            testId="gauge-sante"
            label="Santé publique"
            value={ind.santePublique}
            delta={d.santePublique}
            icon={<HeartPulse className="h-3.5 w-3.5" />}
            compact
          />
          <MetricGauge
            testId="gauge-securite"
            label="Sécurité intérieure"
            value={ind.securite}
            delta={d.securite}
            icon={<Shield className="h-3.5 w-3.5" />}
            compact
          />
          <MetricGauge
            testId="gauge-ecologie"
            label="Écologie & Climat"
            value={ind.ecologie}
            delta={d.ecologie}
            icon={<Leaf className="h-3.5 w-3.5" />}
            compact
          />
          <MetricGauge
            testId="gauge-credibilite"
            label="Crédibilité"
            value={ind.credibilite}
            delta={d.credibilite}
            icon={<Scale className="h-3.5 w-3.5" />}
            compact
          />
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#111827]/95 p-3">
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
          Piliers internationaux
        </h2>
        <div className="space-y-2">
          <MetricGauge
            testId="gauge-unionEuropeenne"
            label="Union européenne"
            value={intl.relationsUE}
            delta={d.relationsUE}
            accent="cyan"
            icon={<Globe2 className="h-3.5 w-3.5" />}
            compact
          />
          <MetricGauge
            testId="gauge-alliancesOccidentales"
            label="Alliances & Défense"
            value={intl.alliancesDefense}
            delta={d.alliancesDefense}
            accent="cyan"
            icon={<Shield className="h-3.5 w-3.5" />}
            compact
          />
          <MetricGauge
            testId="gauge-influenceMondiale"
            label="Influence mondiale"
            value={intl.influenceMondiale}
            delta={d.influenceMondiale}
            accent="cyan"
            icon={<Activity className="h-3.5 w-3.5" />}
            compact
          />
        </div>
      </div>
    </section>
  );

  const centerPanel = (
    <div className="space-y-3">
      {/* Multi-Scale Switcher */}
      <div
        data-testid="scale-switcher"
        role="group"
        aria-label="Sélecteur d’échelle cartographique"
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#111827]/95 p-2"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {scales.map((sc) => {
            const active = game.activeScale === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                data-testid={`scale-btn-${sc.id}`}
                aria-pressed={active}
                onClick={() => setActiveScale(sc.id)}
                className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3.5 text-xs font-semibold transition sm:text-sm ${
                  active
                    ? 'border-sky-400 bg-sky-950/70 text-sky-200'
                    : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <span>{sc.label}</span>
                <span
                  data-testid={`scale-badge-${sc.id}`}
                  className="tabular-nums rounded-full bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-200"
                >
                  {sc.badge}
                </span>
              </button>
            );
          })}
        </div>

        <Badge tone="slate" icon={<Compass className="h-3.5 w-3.5" />}>
          {game.player.inferredLabelFr}
        </Badge>
      </div>

      {/* Central Strategic Command Stage (M1 shell ready for M6 SVG Atlas) */}
      <div className="rounded-2xl border border-slate-800 bg-[#111827]/95 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">
              Poste de commandement — Échelle{' '}
              {game.activeScale === 'international'
                ? 'Internationale'
                : game.activeScale === 'paris'
                  ? 'Paris Institutions'
                  : 'Nationale (18 régions)'}
            </p>
            <h2 className="mt-1 text-lg font-bold text-white">
              QG de campagne : {game.player.partyName}
            </h2>
            <p className="mt-1 text-xs text-slate-300">« {game.player.slogan} »</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge tone="cyan">
              Sondage : <strong className="tabular-nums ml-1">{game.campaign.playerPoll.toFixed(1)} %</strong>
            </Badge>
            <Badge tone="emerald">
              Parrainages :{' '}
              <strong className="tabular-nums ml-1">
                {game.campaign.parrainages.total} / 500
              </strong>
            </Badge>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-300">
              <Building2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span>Départements couverts</span>
            </div>
            <div className="tabular-nums mt-1 text-lg font-bold text-white">
              {game.campaign.parrainages.departmentsCount} / 30
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-300">
              <Landmark className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span>Assemblée (XVIIe)</span>
            </div>
            <div className="tabular-nums mt-1 text-lg font-bold text-white">577 sièges</div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-300">
              <Globe2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>Dossiers ouverts UE/Monde</span>
            </div>
            <div className="tabular-nums mt-1 text-lg font-bold text-white">
              {game.presidency.dossiers.length} dossiers
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/30 bg-sky-950/25 p-4">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-sky-100">
              Décision rapide du Cabinet (M1)
            </h3>
            <p className="mt-0.5 text-xs text-slate-300">
              Engage une décision politique réelle et déclenche immédiatement la sauvegarde
              automatique post-décision.
            </p>
          </div>
          <button
            type="button"
            data-testid="m1-cabinet-decision-btn"
            onClick={handleCabinetDecision}
            className="min-h-11 rounded-xl border border-sky-400/70 bg-sky-700 px-4 text-xs font-semibold text-white transition hover:bg-sky-600 sm:text-sm"
          >
            Prendre une décision de cabinet
          </button>
        </div>
      </div>
    </div>
  );

  const rightPanel = (
    <div className="space-y-3">
      <section
        data-testid="news-feed-panel"
        aria-label="Fil d’actualités"
        className="rounded-xl border border-slate-800 bg-[#111827]/95 p-3.5"
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Newspaper className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Flash Info
            </h2>
          </div>
          <span className="tabular-nums text-xs text-slate-300">{game.newsFeed.length}</span>
        </div>

        <ul className="space-y-2">
          {game.newsFeed.slice(0, 6).map((item) => (
            <li
              key={item.id}
              data-testid="news-item"
              className="rounded-lg border border-slate-800 bg-[#0d1424] p-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-100">{item.title}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">{item.bodyFr}</p>
            </li>
          ))}
        </ul>
      </section>

      <section
        data-testid="chronicle-panel"
        aria-label="Chronique causale"
        className="rounded-xl border border-slate-800 bg-[#111827]/95 p-3.5"
      >
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
          Chronique des décisions
        </h2>
        <ul className="space-y-2">
          {game.chronicle.slice(0, 6).map((entry) => (
            <li
              key={entry.id}
              data-testid="chronicle-entry"
              className="rounded-lg border border-slate-800 bg-[#0d1424] p-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                <span className="font-semibold text-sky-300">{entry.title}</span>
                <span className="tabular-nums shrink-0">J{entry.day}</span>
              </div>
              <p className="mt-0.5 text-xs text-slate-300">{entry.detailFr}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );

  return (
    <AppShell
      storeHook={storeHook}
      leftPanel={leftPanel}
      centerPanel={centerPanel}
      rightPanel={rightPanel}
    />
  );
}

function DefaultEndGameScreen({ storeHook }: { storeHook: GameStoreHook }) {
  const endGame = storeHook((s) => s.game.endGame);
  const setScreen = storeHook((s) => s.setScreen);

  return (
    <main
      data-testid="endgame-summary"
      className="safe-pt safe-pb flex min-h-dvh w-full flex-col items-center justify-center bg-[#090D16] bg-command-grid px-4 py-10 text-slate-100"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-[#111827] p-6 text-center shadow-2xl">
        <Award className="mx-auto h-10 w-10 text-amber-400" aria-hidden="true" />
        <h1 data-testid="endgame-outcome" className="mt-3 text-2xl font-bold text-white">
          {endGame?.titleFr ?? 'Bilan de fin de partie'}
        </h1>
        <div
          data-testid="endgame-rank"
          className="tabular-nums mx-auto mt-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-400/60 bg-sky-950/60 text-2xl font-extrabold text-sky-200"
        >
          {endGame?.grade ?? 'B'}
        </div>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          {endGame?.summaryFr ??
            'Votre parcours politique s’achève. Consultez vos indicateurs ou lancez une nouvelle campagne 2027.'}
        </p>

        <div className="mt-6 flex justify-center">
          <button
            type="button"
            data-testid="endgame-new-game-btn"
            onClick={() => setScreen('setup')}
            className="min-h-11 rounded-xl border border-sky-400/80 bg-sky-700 px-6 text-sm font-semibold text-white transition hover:bg-sky-600"
          >
            Nouvelle campagne 2027
          </button>
        </div>
      </div>
    </main>
  );
}

export default function App({ storeHook = useGameStore, screenSlots }: AppProps) {
  const screen = storeHook((s) => s.screen);
  const toast = storeHook((s) => s.toast);
  const dismissToast = storeHook((s) => s.dismissToast);
  const isCreditsOpen = storeHook((s) => s.isCreditsOpen);
  const openCredits = storeHook((s) => s.openCredits);

  useEffect(() => {
    void storeHook.getState().bootstrapFromEnvironment();
  }, [storeHook]);

  useSimulationClock(storeHook);
  useKeyboardShortcuts(storeHook);

  const renderedScreen = (() => {
    if (screenSlots?.[screen]) {
      return screenSlots[screen];
    }
    switch (screen) {
      case 'title':
        return <DefaultTitleScreen storeHook={storeHook} />;
      case 'setup':
        return <NewGameWizard storeHook={storeHook} />;
      case 'game':
        return <GameScreen storeHook={storeHook} />;
      case 'endgame':
        return <DefaultEndGameScreen storeHook={storeHook} />;
    }
  })();

  return (
    <div data-testid="app-root" data-screen={screen} className="min-h-dvh w-full overflow-x-clip">
      {renderedScreen}

      <SettingsModal storeHook={storeHook} />
      <SaveLoadModal storeHook={storeHook} />
      <OnboardingCodexModal storeHook={storeHook} />

      <ResponsiveSheet
        open={isCreditsOpen}
        onClose={() => openCredits(false)}
        title="Crédits & Licences cartographiques"
        subtitle="Rassembler pour Régner — Simulation politique 100 % hors-ligne"
        testId="credits-modal"
        closeTestId="credits-close-btn"
      >
        <div data-testid="credits-cartography" className="space-y-3 text-sm text-slate-200">
          <p>
            Toutes les cartes vectorielles et données géographiques utilisées dans le jeu sont
            exclusivement sous licences commerciales ouvertes et embarquées hors-ligne :
          </p>
          <ul className="list-disc space-y-1.5 pl-5 text-xs text-slate-300">
            <li>
              <strong>Carte mondiale :</strong> Natural Earth / world-atlas (licence ISC).
            </li>
            <li>
              <strong>France (18 régions dont 5 DROM) & Paris (20 arrondissements) :</strong> IGN /
              Etalab (Licence Ouverte 2.0).
            </li>
            <li>
              <strong>Audio :</strong> synthèse locale pure Web Audio API (aucun actif tiers).
            </li>
          </ul>
        </div>
      </ResponsiveSheet>

      {toast ? (
        <div
          data-testid="notification-toast"
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-4 z-[60] flex max-w-sm items-center gap-2.5 rounded-xl border border-slate-700 bg-[#111827]/95 px-4 py-3 text-xs font-medium text-slate-100 shadow-2xl md:bottom-4"
        >
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            aria-label="Fermer la notification"
            onClick={dismissToast}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
