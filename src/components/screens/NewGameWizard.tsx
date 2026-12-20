import { useMemo, useState } from 'react';
import { Compass, Sparkles, AlertTriangle, CheckCircle2, ArrowRight, ArrowLeft } from 'lucide-react';
import type { DifficultyLevel, OriginProfileId } from '../../engine/types';
import { DIFFICULTY_LIST } from '../../engine/difficulty';
import { ORIGIN_PROFILES, QUICK_START_PRESETS } from '../../data/originProfiles';
import { localFrenchAnalyzer } from '../../engine/nlp/analyzer';
import type { GameStoreHook } from '../../store/useGameStore';
import { Badge } from '../common/Badge';

export function NewGameWizard({ storeHook }: { storeHook: GameStoreHook }) {
  const envDifficulty = storeHook((s) => s.environmentDifficulty);
  const startNewGame = storeHook((s) => s.startNewGame);
  const setScreen = storeHook((s) => s.setScreen);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [playerName, setPlayerName] = useState(QUICK_START_PRESETS[0].candidateName);
  const [partyName, setPartyName] = useState(QUICK_START_PRESETS[0].partyName);
  const [slogan, setSlogan] = useState(QUICK_START_PRESETS[0].slogan);
  const [accentColor, setAccentColor] = useState(QUICK_START_PRESETS[0].accentColor);
  const [originProfile, setOriginProfile] = useState<OriginProfileId>('maire_terrain');
  const [programText, setProgramText] = useState(QUICK_START_PRESETS[0].programText);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(envDifficulty ?? 'moyen');

  const analysis = useMemo(
    () =>
      localFrenchAnalyzer.analyze(programText, 'PROGRAM_DECLARATION', {
        phase: 'setup',
      }),
    [programText],
  );

  const selectedDiff = DIFFICULTY_LIST.find((d) => d.id === difficulty) ?? DIFFICULTY_LIST[1];

  const applyPreset = (presetId: string) => {
    const p = QUICK_START_PRESETS.find((x) => x.id === presetId);
    if (!p) return;
    setPlayerName(p.candidateName);
    setPartyName(p.partyName);
    setSlogan(p.slogan);
    setAccentColor(p.accentColor);
    setOriginProfile(p.originProfile);
    setProgramText(p.programText);
  };

  const handleLaunch = () => {
    void startNewGame({
      playerName,
      partyName,
      slogan,
      accentColor,
      originProfile,
      programText,
      difficulty,
    });
  };

  return (
    <main
      data-testid="new-game-wizard"
      className="safe-pt safe-pb flex min-h-dvh w-full flex-col items-center justify-center bg-[#090D16] bg-command-grid px-4 py-8 text-slate-100"
    >
      <div className="w-full max-w-3xl rounded-2xl border border-slate-800 bg-[#111827]/95 p-5 shadow-2xl sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
          <div>
            <h1 className="text-xl font-bold text-white sm:text-2xl">
              Candidature Présidentielle 2027
            </h1>
            <p className="text-xs text-slate-300">
              Création rapide en 3 étapes — Saisie libre du programme & boussole 5 axes en direct
            </p>
          </div>
          <Badge testId="wizard-step-indicator" dataStep={String(step)} tone="cyan">
            Étape {step} / 3
          </Badge>
        </div>

        {/* Presets bar */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-400">Presets rapides :</span>
          {QUICK_START_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              data-testid={`wizard-preset-${p.id}`}
              onClick={() => applyPreset(p.id)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-sky-500 hover:text-sky-200"
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* STEP 1: Identity & Origin Profile */}
        {step === 1 && (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-200">Nom du candidat</span>
                <input
                  type="text"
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

            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Profil d’origine (bonus / malus de départ)
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {ORIGIN_PROFILES.map((op) => {
                  const active = originProfile === op.id;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      data-testid={`wizard-origin-${op.id}`}
                      aria-pressed={active}
                      onClick={() => setOriginProfile(op.id)}
                      className={`rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-sky-400 bg-sky-950/50 text-sky-100'
                          : 'border-slate-800 bg-slate-900/60 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <div className="text-sm font-semibold">{op.label}</div>
                      <p className="mt-0.5 text-xs text-slate-300">{op.tagline}</p>
                      <p className="mt-1.5 text-[11px] text-emerald-300">+ {op.bonusFr}</p>
                      <p className="text-[11px] text-amber-300">- {op.malusFr}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Free-Text Program & Live 5-Axis Compass */}
        {step === 2 && (
          <div className="mt-5 space-y-4">
            <label className="block space-y-1.5">
              <span className="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>Votre programme présidentiel (saisie libre — analysé en &lt; 5 ms)</span>
                <span className="tabular-nums text-[11px] text-sky-400">
                  Moteur local FR ({analysis.latencyMs} ms)
                </span>
              </span>
              <textarea
                rows={4}
                data-testid="wizard-program-textarea"
                value={programText}
                onChange={(e) => setProgramText(e.target.value)}
                placeholder="Ex. Je ne veux pas augmenter les impôts des ménages, mais taxer les superprofits, relancer le nucléaire et renforcer l'hôpital public..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm leading-relaxed text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </label>

            <div className="rounded-xl border border-slate-800 bg-[#0d1424] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-300">
                  <Compass className="h-4 w-4" />
                  Boussole 5 axes détectée
                </span>
                <Badge tone="cyan" icon={<Sparkles className="h-3 w-3" />}>
                  {analysis.inferredLabelFr}
                </Badge>
              </div>

              {analysis.needsClarification ? (
                <p className="mt-2 text-xs text-amber-300">{analysis.clarificationPromptFr}</p>
              ) : (
                <>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {(
                      [
                        ['Économie', analysis.compassDelta.economie],
                        ['Social', analysis.compassDelta.social],
                        ['Écologie', analysis.compassDelta.ecologie],
                        ['Europe', analysis.compassDelta.europe],
                        ['Autorité', analysis.compassDelta.autorite],
                      ] as const
                    ).map(([label, val]) => (
                      <div
                        key={label}
                        className="rounded-lg border border-slate-800 bg-slate-950/70 p-2 text-center"
                      >
                        <div className="text-[11px] text-slate-400">{label}</div>
                        <div className="tabular-nums mt-0.5 text-sm font-bold text-slate-100">
                          {val > 0 ? `+${val}` : val}
                        </div>
                      </div>
                    ))}
                  </div>

                  {analysis.extractedPillarsFr.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {analysis.extractedPillarsFr.map((pillar) => (
                        <span
                          key={pillar}
                          className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-950/40 px-2.5 py-0.5 text-[11px] text-emerald-200"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          {pillar}
                        </span>
                      ))}
                    </div>
                  )}

                  {analysis.cabinetWarnings.length > 0 && (
                    <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-950/30 p-2.5 text-xs text-amber-200">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle className="h-4 w-4 text-amber-400" />
                        Avertissement de votre équipe de campagne
                      </div>
                      <p className="mt-1">{analysis.cabinetWarnings[0].messageFr}</p>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* STEP 3: Difficulty & Launch */}
        {step === 3 && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-100">Mode de difficulté</span>
              <Badge
                testId="wizard-difficulty-pandemic-badge"
                tone={selectedDiff.pandemicEligible ? 'violet' : 'emerald'}
              >
                {selectedDiff.pandemicEligible
                  ? 'Pandémie extrême activée (~1 chance sur 5)'
                  : '0 % pandémie garantie'}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {DIFFICULTY_LIST.map((cfg) => {
                const active = cfg.id === difficulty;
                return (
                  <button
                    key={cfg.id}
                    type="button"
                    data-testid={`wizard-difficulty-${cfg.id}`}
                    aria-pressed={active}
                    onClick={() => setDifficulty(cfg.id)}
                    className={`rounded-xl border p-3.5 text-left transition ${
                      active
                        ? 'border-sky-400 bg-sky-950/60 text-sky-100'
                        : 'border-slate-800 bg-slate-900/60 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold">{cfg.label}</span>
                      <span className="tabular-nums text-[11px] text-slate-300">
                        {cfg.startingParrainages} parrainages
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300">{cfg.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Navigation Footer */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
          <button
            type="button"
            onClick={() => (step === 1 ? setScreen('title') : setStep((s) => (s - 1) as 1 | 2))}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{step === 1 ? 'Accueil' : 'Précédent'}</span>
          </button>

          {step < 3 ? (
            <button
              type="button"
              data-testid="wizard-next-btn"
              onClick={() => setStep((s) => (s + 1) as 2 | 3)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sky-400/80 bg-sky-700 px-5 text-sm font-semibold text-white hover:bg-sky-600"
            >
              <span>Continuer</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              data-testid="wizard-launch-btn"
              onClick={handleLaunch}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-400/80 bg-emerald-600 px-6 text-sm font-semibold text-white hover:bg-emerald-500"
            >
              <span>Lancer la campagne 2027</span>
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
