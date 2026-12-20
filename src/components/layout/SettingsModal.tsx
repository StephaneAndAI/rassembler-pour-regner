import { useState } from 'react';
import { Bot, CheckCircle2, ShieldAlert, Sliders, Volume2 } from 'lucide-react';
import { createPoliticalAnalyzer } from '../../engine/nlp/llmAdapter';
import { useGameStore, type GameStoreHook } from '../../store/useGameStore';
import { Badge } from '../common/Badge';
import { ResponsiveSheet } from '../common/ResponsiveSheet';

export interface SettingsModalProps {
  storeHook?: GameStoreHook;
}

interface SwitchRowProps {
  testId: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

function SwitchRow({ testId, label, description, checked, onChange }: SwitchRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2.5">
      <div className="min-w-0">
        <div className="text-sm font-medium text-slate-100">{label}</div>
        <p className="text-xs text-slate-300">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        data-testid={testId}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex min-h-11 min-w-14 shrink-0 items-center rounded-full border p-1 transition ${
          checked
            ? 'border-sky-400/70 bg-sky-500/30 justify-end'
            : 'border-slate-700 bg-slate-800 justify-start'
        }`}
      >
        <span
          aria-hidden="true"
          className={`h-6 w-6 rounded-full transition ${
            checked ? 'bg-sky-300' : 'bg-slate-400'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsModal({ storeHook = useGameStore }: SettingsModalProps) {
  const open = storeHook((s) => s.isSettingsOpen);
  const openSettings = storeHook((s) => s.openSettings);
  const preferences = storeHook((s) => s.preferences);
  const updatePreferences = storeHook((s) => s.updatePreferences);

  const [llmTesting, setLlmTesting] = useState(false);
  const [llmTestResult, setLlmTestResult] = useState<{
    engineUsed: 'local-fr-v1' | 'llm-adapter';
    message: string;
  } | null>(null);

  const handleTestLlm = async () => {
    setLlmTesting(true);
    try {
      const analyzer = createPoliticalAnalyzer(preferences.llm);
      const res = await analyzer.analyze(
        "Je veux renforcer l'hôpital public et maîtriser le déficit.",
        'SPEECH',
        { phase: 'campaign' },
      );
      if (res.engineUsed === 'llm-adapter') {
        setLlmTestResult({
          engineUsed: 'llm-adapter',
          message: 'Connecteur LLM opérationnel.',
        });
      } else {
        setLlmTestResult({
          engineUsed: 'local-fr-v1',
          message: preferences.llm.enabled
            ? 'Adresse de l’API injoignable : repli automatique vers le moteur français local.'
            : 'Moteur sémantique français local actif (< 5 ms, 100 % hors-ligne).',
        });
      }
    } finally {
      setLlmTesting(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onClose={() => openSettings(false)}
      title="Réglages du poste de commandement"
      subtitle="Personnalités, auto-pause, audio/haptique et connecteur IA optionnel"
      testId="settings-modal"
      closeTestId="settings-close-btn"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-6">
        {/* Person Registry Mode (F-08) */}
        <section aria-labelledby="settings-section-persons" className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <h3 id="settings-section-persons" className="text-sm font-semibold text-slate-100">
              Registre centralisé des personnalités
            </h3>
          </div>
          <p className="text-xs text-slate-300">
            Basculez instantanément entre les vrais noms 2027 et le pack de pseudonymes sécurisé
            pour la publication sur les stores mobiles.
          </p>
          <div
            data-testid="settings-person-mode"
            role="radiogroup"
            aria-label="Mode d’affichage des personnalités politiques"
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            <button
              type="button"
              role="radio"
              aria-checked={preferences.personNameMode === 'real'}
              data-testid="settings-person-mode-real"
              onClick={() => void updatePreferences({ personNameMode: 'real' })}
              className={`min-h-11 rounded-lg border px-3 py-2 text-left text-sm transition ${
                preferences.personNameMode === 'real'
                  ? 'border-sky-400 bg-sky-950/60 text-sky-100'
                  : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <div className="font-semibold">Vrais noms 2027</div>
              <div className="text-xs text-slate-300">Paysage politique réel et ton satirique</div>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={preferences.personNameMode === 'fictional_safe'}
              data-testid="settings-person-mode-fictional"
              onClick={() => void updatePreferences({ personNameMode: 'fictional_safe' })}
              className={`min-h-11 rounded-lg border px-3 py-2 text-left text-sm transition ${
                preferences.personNameMode === 'fictional_safe'
                  ? 'border-emerald-400 bg-emerald-950/60 text-emerald-100'
                  : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <div className="font-semibold">Pseudonymes sécurisés</div>
              <div className="text-xs text-slate-300">Mode prêt pour Play Store / App Store</div>
            </button>
          </div>
        </section>

        {/* Auto-Pause Settings (F-52) */}
        <section aria-labelledby="settings-section-autopause" className="space-y-2.5">
          <h3 id="settings-section-autopause" className="text-sm font-semibold text-slate-100">
            Auto-pause intelligente
          </h3>
          <div className="space-y-2">
            <SwitchRow
              testId="settings-autopause-news"
              label="Pause sur Flash Info critique"
              description="Met en pause à vitesse Lente/Normale lors d’une dépêche majeure."
              checked={preferences.autoPause.onBreakingNews}
              onChange={(v) => void updatePreferences({ autoPause: { onBreakingNews: v } })}
            />
            <SwitchRow
              testId="settings-autopause-crisis"
              label="Pause sur déclenchement de crise"
              description="Interrompt l’horloge dès qu’une crise nationale ou climatique éclate."
              checked={preferences.autoPause.onCrisis}
              onChange={(v) => void updatePreferences({ autoPause: { onCrisis: v } })}
            />
            <SwitchRow
              testId="settings-autopause-rumor"
              label="Pause sur rumeur naissante"
              description="Permet d’étouffer une rumeur avant qu’elle ne devienne un scandale d’État."
              checked={preferences.autoPause.onRumor}
              onChange={(v) => void updatePreferences({ autoPause: { onRumor: v } })}
            />
            <SwitchRow
              testId="settings-autopause-milestone"
              label="Pause sur dates clés institutionnelles"
              description="Arrête le temps aux échéances (12 mars parrainages, 18 avril, 2 mai…)."
              checked={preferences.autoPause.onMilestoneDate}
              onChange={(v) => void updatePreferences({ autoPause: { onMilestoneDate: v } })}
            />
          </div>
        </section>

        {/* Audio, Haptics, Codex & Optional No-Rollback Mode */}
        <section aria-labelledby="settings-section-comfort" className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Volume2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <h3 id="settings-section-comfort" className="text-sm font-semibold text-slate-100">
              Audio, haptique & mode de sauvegarde
            </h3>
          </div>
          <div className="space-y-2">
            <SwitchRow
              testId="settings-audio-toggle"
              label="Effets sonores locaux (Web Audio)"
              description="Sons synthétisés localement, sans fichier externe."
              checked={!preferences.soundMuted}
              onChange={(enabled) => void updatePreferences({ soundMuted: !enabled })}
            />
            <SwitchRow
              testId="settings-haptics-toggle"
              label="Vibrations haptiques sur mobile"
              description="Retours tactiles discrets sur Android / iOS (Capacitor)."
              checked={preferences.hapticsEnabled}
              onChange={(v) => void updatePreferences({ hapticsEnabled: v })}
            />
            <SwitchRow
              testId="settings-onboarding-toggle"
              label="Afficher les rappels du Codex"
              description="Conseils contextuels de la Ve République pendant la partie."
              checked={preferences.showCodexHints}
              onChange={(v) => void updatePreferences({ showCodexHints: v })}
            />
            <SwitchRow
              testId="settings-no-rollback-toggle"
              label="Mode sans retour arrière (facultatif)"
              description="Désactive les sauvegardes manuelles ; la sauvegarde automatique fin de journée et post-décision reste toujours active."
              checked={preferences.noRollbackMode}
              onChange={(v) => void updatePreferences({ noRollbackMode: v })}
            />
          </div>
        </section>

        {/* Optional LLM Adapter (F-40) */}
        <section aria-labelledby="settings-section-llm" className="space-y-3 rounded-xl border border-slate-800 bg-[#0d1424] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <h3 id="settings-section-llm" className="text-sm font-semibold text-slate-100">
                Connecteur LLM / IA optionnel (Saisie libre)
              </h3>
            </div>
            <Badge
              testId="settings-llm-engine-badge"
              tone={
                llmTestResult?.engineUsed === 'llm-adapter'
                  ? 'emerald'
                  : preferences.llm.enabled
                    ? 'amber'
                    : 'cyan'
              }
            >
              {llmTestResult?.engineUsed === 'llm-adapter'
                ? 'Moteur : LLM distant'
                : 'Moteur : Local FR (< 5 ms)'}
            </Badge>
          </div>

          <SwitchRow
            testId="settings-llm-toggle"
            label="Activer un serveur LLM externe"
            description="Optionnel : bascule automatiquement vers le moteur français local en cas d’échec ou de mode hors-ligne."
            checked={preferences.llm.enabled}
            onChange={(v) => void updatePreferences({ llm: { enabled: v } })}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-200">Adresse de l’API (compatible OpenAI)</span>
              <input
                type="url"
                data-testid="settings-llm-endpoint"
                value={preferences.llm.endpoint}
                onChange={(e) => void updatePreferences({ llm: { endpoint: e.target.value } })}
                placeholder="https://api.exemple.fr/v1/chat/completions"
                className="min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-200">Clé API (stockée localement)</span>
              <input
                type="password"
                data-testid="settings-llm-apikey"
                value={preferences.llm.apiKey}
                onChange={(e) => void updatePreferences({ llm: { apiKey: e.target.value } })}
                placeholder="sk-..."
                className="min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-200">Délai max (ms)</span>
              <input
                type="number"
                min={500}
                max={10000}
                step={250}
                data-testid="settings-llm-timeout"
                value={preferences.llm.timeoutMs}
                onChange={(e) =>
                  void updatePreferences({
                    llm: { timeoutMs: Math.max(500, Math.min(10000, Number(e.target.value) || 3000)) },
                  })
                }
                className="tabular-nums min-h-11 w-32 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </label>

            <button
              type="button"
              data-testid="settings-llm-test-btn"
              disabled={llmTesting}
              onClick={() => void handleTestLlm()}
              className="min-h-11 rounded-lg border border-sky-500/60 bg-sky-950/70 px-4 text-sm font-medium text-sky-200 transition hover:bg-sky-900/70 disabled:opacity-60"
            >
              {llmTesting ? 'Test en cours…' : 'Tester la connexion / repli'}
            </button>
          </div>

          {llmTestResult ? (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-xs text-slate-200"
            >
              {llmTestResult.engineUsed === 'llm-adapter' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
              ) : (
                <ShieldAlert className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
              )}
              <span>{llmTestResult.message}</span>
            </div>
          ) : null}
        </section>
      </div>
    </ResponsiveSheet>
  );
}
