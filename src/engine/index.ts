export type * from './types';

export {
  normalizeSeed,
  parseSeed,
  nextFloat,
  nextInt,
  nextChance,
  pickOne,
  type PrngResult,
} from './prng';

export {
  SCHEMA_VERSION,
  SATIRICAL_PRESS_NAME,
  CAMPAIGN_START_DATE,
  COUR_CASSATION_DATE,
  PARRAINAGES_DEADLINE_DATE,
  OFFICIAL_LIST_DATE,
  OFFICIAL_CAMPAIGN_DATE,
  ROUND1_DATE,
  DEBATE_DATE,
  ROUND2_DATE,
  INVESTITURE_DATE,
  QUINQUENNAT_END_DATE,
  MILESTONE_DATES,
  PARRAINAGES_REQUIRED,
  PARRAINAGES_MIN_DEPTS,
  PARRAINAGES_MAX_PER_DEPT,
  PARRAINAGES_MAX_PER_DEPT_RATIO,
  ASSEMBLEE_SEATS,
  ABSOLUTE_MAJORITY,
  CENSURE_SIGNATURES_MIN,
  SENAT_SEATS,
  DISSOLUTION_COOLDOWN_DAYS,
  SPEED_INTERVAL_MS,
  SPEED_LABELS,
  DEFAULT_AUTO_PAUSE,
  DEFAULT_USER_PREFERENCES,
  DECISION_ACTION_TYPES,
  FRENCH_REGIONS,
  PARIS_POWER_HUBS,
  INITIAL_DIPLOMACY_DOSSIERS,
  type FrenchRegionMeta,
  type ParisHubMeta,
} from './constants';

export {
  DIFFICULTY_CONFIGS,
  DIFFICULTY_LIST,
  getDifficultyConfig,
  isPandemicEligible,
  rollPandemicSchedule,
} from './difficulty';

export {
  addDaysIso,
  diffDaysIso,
  formatDateFr,
  formatShortDateFr,
  getSpeedIntervalMs,
  evaluateAutoPause,
} from './clock';

export {
  registerPhaseModule,
  getRegisteredPhaseModules,
  getPhaseModulesFor,
  clearPhaseModulesForTest,
  clamp,
  isDecisionAction,
  runPhaseDayAdvance,
  dispatchPhaseAction,
  applyMetricDelta,
  advanceDayBase,
  applyBaseAction,
} from './runtime';

export {
  isValidPendingDecision,
  buildInitialParrainages,
  createInitialGameState,
  isValidGameState,
} from './init';

export {
  LocalFrenchPoliticalAnalyzer,
  localFrenchAnalyzer,
  inferPoliticalLabelFr,
} from './nlp/analyzer';

export {
  OptionalLlmAnalyzerAdapter,
  createPoliticalAnalyzer,
} from './nlp/llmAdapter';
