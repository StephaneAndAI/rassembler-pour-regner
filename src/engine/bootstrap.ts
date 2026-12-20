import type { GameAction, GameState, SimulationPhaseModule } from './types';
import { registerPhaseModule } from './runtime';
import { campaignPhaseModule } from './campaign';
import { presidencyPhaseModule, resolveCrisisDecisionSpecialEffects } from './presidency';
import { processDailyCrisesAndEvents, spawnCrisis } from './crises';
import { localFrenchAnalyzer } from './nlp/analyzer';
import { applyMetricDelta } from './runtime';

const coreCrossPhaseModule: SimulationPhaseModule = {
  id: 'presidency',
  handlesPhases: ['campaign', 'between_rounds', 'presidency'],

  onDayAdvance(state: GameState): GameState {
    let next = state;
    if (next.phase === 'presidency') {
      next = presidencyPhaseModule.onDayAdvance(next);
    }
    return processDailyCrisesAndEvents(next);
  },

  onAction(state: GameState, action: GameAction): GameState | null {
    if (action.type === 'RESOLVE_DECISION') {
      const dec = state.pendingDecisions.find((d) => d.id === action.decisionId);
      if (!dec) return state;
      const choice = dec.choices.find((c) => c.id === action.choiceId);
      if (!choice) return state;
      let next = applyMetricDelta(state, choice.deltas);
      next = {
        ...next,
        pendingDecisions: next.pendingDecisions.filter((d) => d.id !== dec.id),
        chronicle: [
          {
            id: `chr-dec-${dec.id}-${next.day}`,
            day: next.day,
            date: next.currentDate,
            category: 'decision' as const,
            title: dec.title,
            detailFr: `Choix retenu : ${choice.labelFr}`,
            deltas: choice.deltas,
          },
          ...next.chronicle,
        ].slice(0, 250),
        lastAudioCue: 'click' as const,
      };
      next = resolveCrisisDecisionSpecialEffects(next, choice.specialEffect);
      return next;
    }

    if (action.type === 'SUBMIT_FREE_TEXT') {
      const analysis = localFrenchAnalyzer.analyze(action.text, action.analysisMode, {
        phase: state.phase,
        playerCompass: state.player.compass,
        promises: state.player.promises,
        deficitPctGdp: state.presidency.fiscal.deficitPctGdp,
        pmPersonId: state.presidency.cabinet.pm.personId,
        cabinetMembers: Object.values(state.presidency.cabinet).map((m) => ({
          poleId: m.poleId,
          personId: m.personId,
          compass: m.compass,
          redLineDomains: m.redLineDomains,
        })),
      });
      if (analysis.needsClarification) {
        return state;
      }
      let next = applyMetricDelta(state, analysis.statEffects);
      if (action.decisionId) {
        next = {
          ...next,
          pendingDecisions: next.pendingDecisions.filter((d) => d.id !== action.decisionId),
        };
      }
      if (analysis.giletsJaunesRisk >= 28) {
        next = spawnCrisis(next, {
          type: 'gilets_jaunes',
          title: 'Retour des Gilets Jaunes (suite à votre mesure)',
          descriptionFr: analysis.pressHeadlineFr,
          scale: 'national' as const,
          severity: 70,
          regionCodes: ['32', '76', '75', '11'],
          parisHubId: 'republique_concorde',
          sourceDecisionTitle: action.text.slice(0, 60),
        });
      }
      return {
        ...next,
        newsFeed: [
          {
            id: `news-ft-${next.day}-${next.newsFeed.length}`,
            day: next.day,
            date: next.currentDate,
            title: analysis.pressHeadlineFr,
            bodyFr: `Mesure libre : « ${action.text.trim()} » (${analysis.extractedPillarsFr.join(', ')}).`,
            severity: (analysis.radicalityScore >= 65 ? 'critical' : 'info') as 'critical' | 'info',
            scale: next.activeScale,
            read: false,
          },
          ...next.newsFeed,
        ].slice(0, 80),
        chronicle: [
          {
            id: `chr-ft-${next.day}-${next.chronicle.length}`,
            day: next.day,
            date: next.currentDate,
            category: 'decision' as const,
            title: 'Action en saisie libre',
            detailFr: `« ${action.text.trim()} » — ${analysis.inferredLabelFr}`,
            deltas: analysis.statEffects,
          },
          ...next.chronicle,
        ].slice(0, 250),
        lastAudioCue: 'vote_pass' as const,
      };
    }

    if (action.type === 'SUPPRESS_RUMOR') {
      return {
        ...applyMetricDelta(state, { credibilite: 1, fondsCampagne: -15 }),
        activeRumors: state.activeRumors.filter((r) => r.id !== action.rumorId),
        lastAudioCue: 'click' as const,
      };
    }

    if (state.phase === 'presidency') {
      return presidencyPhaseModule.onAction(state, action);
    }
    return null;
  },
};

let bootstrapped = false;

export function bootstrapGameEngine(): void {
  if (bootstrapped) return;
  bootstrapped = true;
  registerPhaseModule(campaignPhaseModule);
  registerPhaseModule(coreCrossPhaseModule);
}
