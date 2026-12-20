import type {
  AutoPauseSettings,
  ChronicleEntry,
  DelayedEffect,
  GameAction,
  GamePhase,
  GameState,
  MetricDelta,
  SimulationPhaseModule,
} from './types';
import { DECISION_ACTION_TYPES, DEFAULT_AUTO_PAUSE } from './constants';
import { addDaysIso, evaluateAutoPause } from './clock';

const registry = new Map<SimulationPhaseModule['id'], SimulationPhaseModule>();

export function registerPhaseModule(mod: SimulationPhaseModule): void {
  registry.set(mod.id, mod);
}

export function getRegisteredPhaseModules(): readonly SimulationPhaseModule[] {
  return Array.from(registry.values());
}

export function getPhaseModulesFor(phase: GamePhase): SimulationPhaseModule[] {
  return Array.from(registry.values()).filter((m) => m.handlesPhases.includes(phase));
}

export function clearPhaseModulesForTest(): void {
  registry.clear();
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function isDecisionAction(action: GameAction): boolean {
  return DECISION_ACTION_TYPES.has(action.type);
}

export function runPhaseDayAdvance(state: GameState): GameState {
  const startPhase = state.phase;
  const modules = getPhaseModulesFor(startPhase);
  let current = state;
  for (const mod of modules) {
    if (current.phase === 'ended') {
      break;
    }
    current = mod.onDayAdvance(current);
  }
  return current;
}

export function dispatchPhaseAction(state: GameState, action: GameAction): GameState | null {
  const modules = getPhaseModulesFor(state.phase);
  for (const mod of modules) {
    const result = mod.onAction(state, action);
    if (result !== null) {
      return result;
    }
  }
  return null;
}

export function applyMetricDelta(state: GameState, delta: MetricDelta): GameState {
  const ind = state.indicators;
  const intl = state.international;
  const camp = state.campaign;

  return {
    ...state,
    indicators: {
      popularite: clamp(ind.popularite + (delta.popularite ?? 0), 0, 100),
      financesPubliques: clamp(ind.financesPubliques + (delta.financesPubliques ?? 0), 0, 100),
      economie: clamp(ind.economie + (delta.economie ?? 0), 0, 100),
      tensionSociale: clamp(ind.tensionSociale + (delta.tensionSociale ?? 0), 0, 100),
      santePublique: clamp(ind.santePublique + (delta.santePublique ?? 0), 0, 100),
      securite: clamp(ind.securite + (delta.securite ?? 0), 0, 100),
      ecologie: clamp(ind.ecologie + (delta.ecologie ?? 0), 0, 100),
      credibilite: clamp(ind.credibilite + (delta.credibilite ?? 0), 0, 100),
    },
    international: {
      relationsUE: clamp(intl.relationsUE + (delta.relationsUE ?? 0), 0, 100),
      alliancesDefense: clamp(intl.alliancesDefense + (delta.alliancesDefense ?? 0), 0, 100),
      influenceMondiale: clamp(intl.influenceMondiale + (delta.influenceMondiale ?? 0), 0, 100),
    },
    campaign: {
      ...camp,
      notoriete: clamp(camp.notoriete + (delta.notoriete ?? 0), 0, 100),
      fondsCampagne: Math.max(
        0,
        Math.round(
          (Number.isFinite(camp.fondsCampagne) ? camp.fondsCampagne : 0) +
            (typeof delta.fondsCampagne === 'number' && Number.isFinite(delta.fondsCampagne)
              ? delta.fondsCampagne
              : 0),
        ),
      ),
    },
    metricsDeltaTick: { ...delta },
  };
}

function hasBlockingDecision(state: GameState): boolean {
  return state.pendingDecisions.some((d) => d.isBlocking || d.mode === 'consequence');
}

export function advanceDayBase(
  state: GameState,
  autoPause: AutoPauseSettings = DEFAULT_AUTO_PAUSE,
): GameState {
  if (state.phase === 'setup' || state.phase === 'ended') {
    return state;
  }

  const blocking = state.pendingDecisions.find(
    (d) => d.isBlocking || d.mode === 'consequence',
  );
  if (blocking) {
    return {
      ...state,
      speed: 0,
      pausedReason: `Décision obligatoire : ${blocking.title}`,
    };
  }

  const nextDay = state.day + 1;
  const nextDate = addDaysIso(state.currentDate, 1);

  const remainingDecisions = state.pendingDecisions.filter((d) => {
    if (d.isBlocking || d.mode === 'consequence') return true;
    if (typeof d.expiresDay === 'number' && d.expiresDay < nextDay) return false;
    return true;
  });

  const nextHistory =
    nextDay % 7 === 0
      ? [
          ...state.indicatorHistory,
          {
            date: nextDate,
            popularite: Math.round(state.indicators.popularite),
            financesPubliques: Math.round(state.indicators.financesPubliques),
            tensionSociale: Math.round(state.indicators.tensionSociale),
            economie: Math.round(state.indicators.economie),
          },
        ].slice(-300)
      : state.indicatorHistory;

  const stepped: GameState = {
    ...state,
    day: nextDay,
    currentDate: nextDate,
    pendingDecisions: remainingDecisions,
    indicatorHistory: nextHistory,
    campaign: {
      ...state.campaign,
      actionsRemainingToday: 2,
    },
    metricsDeltaTick: {},
    lastAudioCue: null,
  };

  const afterModules = runPhaseDayAdvance(stepped);
  const pauseEval = evaluateAutoPause(state, afterModules, autoPause);
  if (pauseEval.shouldPause) {
    return {
      ...afterModules,
      speed: 0,
      pausedReason: pauseEval.reason,
    };
  }

  return afterModules;
}

export function applyBaseAction(
  state: GameState,
  action: GameAction,
  autoPause: AutoPauseSettings = DEFAULT_AUTO_PAUSE,
): GameState {
  switch (action.type) {
    case 'ADVANCE_DAY':
      return advanceDayBase(state, autoPause);

    case 'SET_SPEED': {
      if (action.speed > 0 && hasBlockingDecision(state)) {
        const blocking = state.pendingDecisions.find(
          (d) => d.isBlocking || d.mode === 'consequence',
        );
        return {
          ...state,
          speed: 0,
          pausedReason: blocking
            ? `Décision obligatoire : ${blocking.title}`
            : 'Décision obligatoire en attente',
        };
      }
      return {
        ...state,
        speed: action.speed,
        pausedReason: action.speed > 0 ? null : state.pausedReason,
      };
    }

    case 'SET_SCALE':
      return {
        ...state,
        activeScale: action.scale,
        selectedMapTarget:
          action.targetCode !== undefined ? action.targetCode : state.selectedMapTarget,
      };

    case 'MARK_NEWS_READ':
      return {
        ...state,
        newsFeed: state.newsFeed.map((item) => (item.read ? item : { ...item, read: true })),
      };

    case 'RESOLVE_DECISION': {
      const handled = dispatchPhaseAction(state, action);
      if (handled !== null) return handled;

      const decision = state.pendingDecisions.find((d) => d.id === action.decisionId);
      if (!decision) return state;
      const choice = decision.choices.find((c) => c.id === action.choiceId);
      if (!choice) return state;

      let next = applyMetricDelta(state, choice.deltas);

      const newDelayed: DelayedEffect[] = (choice.delayedEffects ?? []).map((ef, idx) => ({
        id: `delayed-${decision.id}-${choice.id}-${state.day}-${idx}`,
        triggerDay: state.day + ef.delayDays,
        sourceTitle: `${decision.title} — ${choice.labelFr}`,
        descriptionFr: ef.descriptionFr,
        deltas: ef.deltas,
        spawnCrisisType: ef.spawnCrisisType,
        spawnCrisisRegionCodes: ef.spawnCrisisRegionCodes,
      }));

      const remaining = next.pendingDecisions.filter((d) => d.id !== decision.id);
      const chronicleEntry: ChronicleEntry = {
        id: `chr-${state.day}-${decision.id}-${choice.id}`,
        day: state.day,
        date: state.currentDate,
        category: 'decision',
        title: `${decision.title} : ${choice.labelFr}`,
        detailFr: choice.descriptionFr,
        causeRef: decision.id,
        deltas: choice.deltas,
      };

      const stillBlocking = remaining.some((d) => d.isBlocking || d.mode === 'consequence');
      next = {
        ...next,
        pendingDecisions: remaining,
        delayedEffects: [...next.delayedEffects, ...newDelayed],
        chronicle: [chronicleEntry, ...next.chronicle].slice(0, 250),
        pausedReason: stillBlocking ? next.pausedReason : null,
        lastAudioCue: 'click',
      };
      return next;
    }

    case 'CONTINUE_FREE_MODE': {
      if (!state.endGame?.canContinueFreeMode) {
        return state;
      }
      return {
        ...state,
        phase: 'presidency',
        speed: 0,
        pausedReason: null,
        endGame: null,
        presidency: {
          ...state.presidency,
          freeModeExtended: true,
        },
      };
    }

    case 'RESIGN_PRESIDENCY': {
      const promisesKept = state.player.promises.filter((p) => p.status === 'kept').length;
      const lawsPromulgated = state.presidency.laws.filter((l) => l.status === 'promulgated').length;
      return {
        ...state,
        phase: 'ended',
        speed: 0,
        pausedReason: 'Démission présidentielle',
        endGame: {
          reason: 'resignation',
          titleFr: 'Démission de la présidence de la République',
          summaryFr:
            'Vous avez choisi de quitter l’Élysée avant le terme du quinquennat. Le président du Sénat assure l’intérim.',
          grade: 'D',
          historicalScore: Math.round(
            clamp((state.indicators.popularite + state.indicators.credibilite) / 2, 0, 100),
          ),
          promisesKept,
          promisesTotal: state.player.promises.length,
          lawsPromulgated,
          canContinueFreeMode: false,
        },
      };
    }

    default:
      return dispatchPhaseAction(state, action) ?? state;
  }
}
