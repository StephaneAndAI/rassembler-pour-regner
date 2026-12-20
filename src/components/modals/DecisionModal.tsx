import { useMemo, useState } from 'react';
import { AlertTriangle, MessageSquareText, ShieldAlert, Send } from 'lucide-react';
import type { AnalysisMode, GameState, PendingDecision } from '../../engine/types';
import { localFrenchAnalyzer } from '../../engine/nlp/analyzer';
import { interpolatePersonTokens } from '../../data/personRegistry';
import { Badge } from '../common/Badge';

interface DecisionModalProps {
  decision: PendingDecision;
  game: GameState;
  personNameMode: 'real' | 'fictional_safe';
  onChoose: (decisionId: string, choiceId: string) => void;
  onSubmitFreeText: (text: string, mode: AnalysisMode, decisionId: string) => void;
}

export function DecisionModal({
  decision,
  game,
  personNameMode,
  onChoose,
  onSubmitFreeText,
}: DecisionModalProps) {
  const [showFreeText, setShowFreeText] = useState(false);
  const [freeText, setFreeText] = useState('');
  const [confirmRisk, setConfirmRisk] = useState(false);

  const analysis = useMemo(
    () =>
      freeText.trim().length > 0
        ? localFrenchAnalyzer.analyze(freeText, decision.analysisMode ?? 'DECISION', {
            phase: game.phase,
            playerCompass: game.player.compass,
            promises: game.player.promises,
            deficitPctGdp: game.presidency.fiscal.deficitPctGdp,
            pmPersonId: game.presidency.cabinet.pm.personId,
            personNameMode,
          })
        : null,
    [freeText, decision.analysisMode, game, personNameMode],
  );

  const isConsequence = decision.mode === 'consequence';

  return (
    <div
      data-testid="decision-modal"
      data-mode={decision.mode}
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-[#111827] p-5 shadow-2xl sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone={isConsequence ? 'crimson' : 'amber'}>
            {isConsequence ? 'Réponse en conséquence (Obligatoire)' : 'Arbitrage stratégique'}
          </Badge>
          {decision.speakerFr && (
            <span className="text-xs font-medium text-slate-400">{decision.speakerFr}</span>
          )}
        </div>

        <h2 className="mt-3 text-lg font-bold text-white sm:text-xl">
          {interpolatePersonTokens(decision.title, personNameMode)}
        </h2>
        <p className="mt-1 text-xs font-medium text-sky-300">
          {interpolatePersonTokens(decision.subtitleFr, personNameMode)}
        </p>
        <p className="mt-3 rounded-xl border border-slate-800 bg-[#0b1120] p-3.5 text-sm leading-relaxed text-slate-200">
          {interpolatePersonTokens(decision.bodyFr, personNameMode)}
        </p>

        <div className="mt-4 space-y-2.5">
          {decision.choices.map((choice) => (
            <button
              key={choice.id}
              type="button"
              data-testid={`decision-choice-${choice.id}`}
              onClick={() => onChoose(decision.id, choice.id)}
              className={`w-full rounded-xl border p-3.5 text-left transition ${
                isConsequence
                  ? 'border-red-500/70 bg-red-950/35 hover:bg-red-950/60'
                  : 'border-slate-700 bg-slate-900/80 hover:border-sky-400 hover:bg-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-white">{choice.labelFr}</span>
                {choice.riskTag && (
                  <Badge
                    tone={
                      choice.riskTag === 'critique'
                        ? 'crimson'
                        : choice.riskTag === 'eleve'
                          ? 'amber'
                          : 'slate'
                    }
                  >
                    Risque {choice.riskTag}
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-300">{choice.descriptionFr}</p>
            </button>
          ))}
        </div>

        {decision.allowFreeTextHybrid && !isConsequence && (
          <div className="mt-4 border-t border-slate-800 pt-4">
            {!showFreeText ? (
              <button
                type="button"
                onClick={() => setShowFreeText(true)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-950/30 px-4 text-xs font-semibold text-sky-200 hover:bg-sky-950/60"
              >
                <MessageSquareText className="h-4 w-4" />
                <span>Ou formuler une réponse libre</span>
              </button>
            ) : (
              <div className="space-y-3">
                <textarea
                  rows={3}
                  data-testid="decision-hybrid-freetext"
                  value={freeText}
                  onChange={(e) => {
                    setFreeText(e.target.value);
                    setConfirmRisk(false);
                  }}
                  placeholder="Écrivez librement votre décision politique..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
                />
                {analysis && !analysis.needsClarification && analysis.cabinetWarnings.length > 0 && (
                  <div className="rounded-xl border border-amber-500/50 bg-amber-950/30 p-3 text-xs text-amber-200">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <ShieldAlert className="h-4 w-4 text-amber-400" />
                      Avertissement du Cabinet ({analysis.cabinetWarnings[0].speakerName})
                    </div>
                    <p className="mt-1">{analysis.cabinetWarnings[0].messageFr}</p>
                  </div>
                )}
                <button
                  type="button"
                  disabled={!analysis || analysis.needsClarification}
                  onClick={() => {
                    if (analysis?.requiresConfirmation && !confirmRisk) {
                      setConfirmRisk(true);
                      return;
                    }
                    onSubmitFreeText(freeText, decision.analysisMode ?? 'DECISION', decision.id);
                  }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sky-400 bg-sky-700 px-4 text-xs font-semibold text-white disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                  <span>
                    {confirmRisk ? 'Confirmer malgré le risque du Cabinet' : 'Valider ma réponse libre'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface FreeTextModalProps {
  open: boolean;
  onClose: () => void;
  game: GameState;
  personNameMode: 'real' | 'fictional_safe';
  onSubmit: (text: string, mode: AnalysisMode) => void;
}

export function FreeTextModal({
  open,
  onClose,
  game,
  personNameMode,
  onSubmit,
}: FreeTextModalProps) {
  const [text, setText] = useState('');
  const [confirmRisk, setConfirmRisk] = useState(false);

  const analysis = useMemo(
    () =>
      text.trim().length > 0
        ? localFrenchAnalyzer.analyze(text, game.phase === 'presidency' ? 'LAW_PROPOSAL' : 'SPEECH', {
            phase: game.phase,
            playerCompass: game.player.compass,
            promises: game.player.promises,
            deficitPctGdp: game.presidency.fiscal.deficitPctGdp,
            pmPersonId: game.presidency.cabinet.pm.personId,
            personNameMode,
          })
        : null,
    [text, game, personNameMode],
  );

  if (!open) return null;

  return (
    <div
      data-testid="free-text-modal"
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-700 bg-[#111827] p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">Action / Prise de parole en saisie libre</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
          >
            Fermer
          </button>
        </div>

        <p className="mt-1 text-xs text-slate-300">
          Écrivez librement une annonce, une loi ou une directive. Votre Cabinet l’analyse
          instantanément et vous alerte si le choix est risqué.
        </p>

        <textarea
          rows={4}
          data-testid="free-text-input"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setConfirmRisk(false);
          }}
          placeholder="Ex. Augmenter la TVA à 25 % pour réduire la dette, ou baisser les impôts mais taxer les superprofits..."
          className="mt-3 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
        />

        {analysis && (
          <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-[#0b1120] p-3 text-xs">
            {analysis.needsClarification ? (
              <p className="text-amber-300">{analysis.clarificationPromptFr}</p>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sky-300">{analysis.inferredLabelFr}</span>
                  <span className="tabular-nums text-slate-400">{analysis.latencyMs} ms</span>
                </div>
                <p className="text-slate-200">{analysis.pressHeadlineFr}</p>
                {analysis.cabinetWarnings.length > 0 && (
                  <div
                    data-testid="cabinet-risk-warning"
                    className="rounded-lg border border-amber-500/50 bg-amber-950/35 p-2.5 text-amber-200"
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                      {analysis.cabinetWarnings[0].speakerName} — Êtes-vous bien sûr ?
                    </div>
                    <p className="mt-1">{analysis.cabinetWarnings[0].messageFr}</p>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-slate-700 bg-slate-900 px-4 text-xs font-medium text-slate-200"
          >
            Annuler
          </button>
          <button
            type="button"
            data-testid="free-text-submit-btn"
            disabled={!analysis || analysis.needsClarification}
            onClick={() => {
              if (analysis?.requiresConfirmation && !confirmRisk) {
                setConfirmRisk(true);
                return;
              }
              onSubmit(text, game.phase === 'presidency' ? 'LAW_PROPOSAL' : 'SPEECH');
              setText('');
              setConfirmRisk(false);
              onClose();
            }}
            className={`min-h-11 rounded-xl border px-5 text-xs font-semibold text-white disabled:opacity-40 ${
              confirmRisk
                ? 'border-amber-400 bg-amber-600 hover:bg-amber-500'
                : 'border-sky-400 bg-sky-700 hover:bg-sky-600'
            }`}
          >
            {confirmRisk ? 'Assumer le risque et exécuter' : 'Exécuter cette décision'}
          </button>
        </div>
      </div>
    </div>
  );
}
