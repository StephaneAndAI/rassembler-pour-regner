import type { AutoPauseSettings, GameState, SimulationSpeed } from './types';
import { MILESTONE_DATES, SPEED_INTERVAL_MS } from './constants';

const MONTHS_FR = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

const SHORT_MONTHS_FR = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysIso(startIso: string, endIso: string): number {
  const [y1, m1, d1] = startIso.split('-').map(Number);
  const [y2, m2, d2] = endIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

export function formatDateFr(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const monthName = MONTHS_FR[(m - 1) % 12] ?? '';
  return `${d} ${monthName} ${y}`;
}

export function formatShortDateFr(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const monthName = SHORT_MONTHS_FR[(m - 1) % 12] ?? '';
  return `${d} ${monthName} ${y}`;
}

export function getSpeedIntervalMs(speed: SimulationSpeed): number | null {
  return SPEED_INTERVAL_MS[speed];
}

/**
 * Evaluates whether the simulation clock must auto-pause after a day tick.
 * Blocking or consequence decisions ALWAYS pause. Faster speeds (Rapide/Ultra) skip minor
 * non-blocking pauses so the player experiences the speed-vs-control tradeoff.
 */
export function evaluateAutoPause(
  prevState: GameState,
  nextState: GameState,
  prefs: AutoPauseSettings,
): { shouldPause: boolean; reason: string | null } {
  if (nextState.phase === 'ended') {
    return { shouldPause: true, reason: 'Fin de partie' };
  }

  // Blocking decisions or consequence prompts ALWAYS pause immediately regardless of speed
  const blocking = nextState.pendingDecisions.find(
    (d) => d.isBlocking || d.mode === 'consequence',
  );
  if (blocking) {
    return {
      shouldPause: true,
      reason: `Décision obligatoire : ${blocking.title}`,
    };
  }

  if (nextState.campaign.debate?.active) {
    return { shouldPause: true, reason: "Débat télévisé d'entre-deux-tours" };
  }

  if (prevState.phase !== nextState.phase) {
    return { shouldPause: true, reason: 'Changement de phase institutionnelle' };
  }

  if (prefs.onMilestoneDate && prevState.currentDate !== nextState.currentDate) {
    const milestoneLabel = MILESTONE_DATES[nextState.currentDate];
    if (milestoneLabel) {
      return { shouldPause: true, reason: `Échéance : ${milestoneLabel}` };
    }
  }

  const isFastOrUltra = nextState.speed >= 3;

  // Newly spawned critical crisis (diffed strictly by ID so same-tick expiry + spawn never misses)
  if (prefs.onCrisis) {
    const prevCrisisIds = new Set(prevState.activeCrises.map((c) => c.id));
    const newlyAddedCrises = nextState.activeCrises.filter((c) => !prevCrisisIds.has(c.id));
    const highestNewCrisis = newlyAddedCrises.sort((a, b) => b.severity - a.severity)[0];
    if (highestNewCrisis && (!isFastOrUltra || highestNewCrisis.severity >= 65)) {
      return { shouldPause: true, reason: `Alerte crise : ${highestNewCrisis.title}` };
    }
  }

  // Newly spawned non-blocking decision (diffed strictly by ID)
  if (!isFastOrUltra) {
    const prevDecisionIds = new Set(prevState.pendingDecisions.map((d) => d.id));
    const newestDecision = nextState.pendingDecisions.find((d) => !prevDecisionIds.has(d.id));
    if (newestDecision) {
      return { shouldPause: true, reason: `Arbitrage attendu : ${newestDecision.title}` };
    }
  }

  // Newly spawned rumor (diffed strictly by ID; only pauses at Lent/Normal — at Rapide/Ultra rumors escalate silently!)
  if (prefs.onRumor && !isFastOrUltra) {
    const prevRumorIds = new Set(prevState.activeRumors.map((r) => r.id));
    const hasNewRumor = nextState.activeRumors.some((r) => !prevRumorIds.has(r.id));
    if (hasNewRumor) {
      return { shouldPause: true, reason: 'Rumeur détectée — intervention rapide possible' };
    }
  }

  // Breaking critical news
  if (prefs.onBreakingNews && !isFastOrUltra) {
    const prevNewsIds = new Set(prevState.newsFeed.map((n) => n.id));
    const newCritical = nextState.newsFeed.find(
      (n) => !prevNewsIds.has(n.id) && n.severity === 'critical',
    );
    if (newCritical) {
      return { shouldPause: true, reason: `Flash Info : ${newCritical.title}` };
    }
  }

  return { shouldPause: false, reason: null };
}
