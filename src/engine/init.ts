import type {
  CampaignPromise,
  DifficultyLevel,
  GamePhase,
  GameState,
  IdeologyVector,
  InternationalPillars,
  MapScale,
  MinisterialPoleId,
  NationalIndicators,
  NewGameConfig,
  OriginProfileId,
  ParliamentaryGroupState,
  ParrainagesState,
  PendingDecision,
  SimulationSpeed,
} from './types';
import {
  CAMPAIGN_START_DATE,
  FRENCH_REGIONS,
  INITIAL_DIPLOMACY_DOSSIERS,
  PARRAINAGES_MAX_PER_DEPT,
  PARRAINAGES_MIN_DEPTS,
  PARRAINAGES_REQUIRED,
  QUINQUENNAT_END_DATE,
  SCHEMA_VERSION,
} from './constants';
import { getDifficultyConfig, rollPandemicSchedule } from './difficulty';
import { parseSeed } from './prng';
import { addDaysIso } from './clock';
import { clamp } from './runtime';
import { inferPoliticalLabelFr, localFrenchAnalyzer } from './nlp/analyzer';
import { ORIGIN_PROFILES } from '../data/originProfiles';
import { createInitialRivals } from '../data/candidates2027';
import { buildDefaultCabinetForCompass, compassDistance } from '../data/cabinetPool';
import { XVII_ASSEMBLEE_GROUPS } from '../data/institutions';

const VALID_DIFFICULTIES: ReadonlySet<DifficultyLevel> = new Set([
  'facile',
  'moyen',
  'difficile',
  'extreme',
]);

const VALID_PHASES: ReadonlySet<GamePhase> = new Set([
  'setup',
  'campaign',
  'between_rounds',
  'presidency',
  'ended',
]);

const VALID_SCALES: ReadonlySet<MapScale> = new Set(['international', 'national', 'paris']);

const VALID_SPEEDS: ReadonlySet<SimulationSpeed> = new Set([0, 1, 2, 3, 4]);

const INDICATOR_KEYS: ReadonlyArray<keyof NationalIndicators> = [
  'popularite',
  'financesPubliques',
  'economie',
  'tensionSociale',
  'santePublique',
  'securite',
  'ecologie',
  'credibilite',
];

const INTERNATIONAL_KEYS: ReadonlyArray<keyof InternationalPillars> = [
  'relationsUE',
  'alliancesDefense',
  'influenceMondiale',
];

const COMPASS_KEYS: ReadonlyArray<keyof IdeologyVector> = [
  'economie',
  'social',
  'ecologie',
  'europe',
  'autorite',
];

const CABINET_POLE_IDS: ReadonlyArray<MinisterialPoleId> = [
  'pm',
  'bercy',
  'beauvau',
  'quai_dorsay',
  'sante_social',
  'ecologie_energie',
];

const ALL_DEPARTMENT_CODES: readonly string[] = Array.from(
  new Set(FRENCH_REGIONS.flatMap((r) => r.sampleDeptCodes)),
);

const FORBIDDEN_PROTO_KEYS = ['__proto__', 'constructor', 'prototype'] as const;

const FISCAL_NUMERIC_KEYS = [
  'irRateLevel',
  'tvaRatePct',
  'corporateTaxPct',
  'publicSpendingLevel',
  'deficitPctGdp',
  'debtPctGdp',
  'oatSpreadBps',
  'taxHikeHeat',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function hasForbiddenPrototypeKey(value: unknown, seen = new Set<object>()): boolean {
  if (value === null || typeof value !== 'object') return false;
  if (seen.has(value)) return false;
  seen.add(value);

  for (const forbidden of FORBIDDEN_PROTO_KEYS) {
    if (Object.prototype.hasOwnProperty.call(value, forbidden)) {
      return true;
    }
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      if (hasForbiddenPrototypeKey(item, seen)) return true;
    }
    return false;
  }

  for (const key of Object.keys(value)) {
    if (hasForbiddenPrototypeKey((value as Record<string, unknown>)[key], seen)) {
      return true;
    }
  }
  return false;
}

function clampCompassVector(v: Partial<IdeologyVector> | undefined): IdeologyVector {
  return {
    economie: Math.round(clamp(v?.economie ?? 0, -100, 100)),
    social: Math.round(clamp(v?.social ?? 0, -100, 100)),
    ecologie: Math.round(clamp(v?.ecologie ?? 0, -100, 100)),
    europe: Math.round(clamp(v?.europe ?? 0, -100, 100)),
    autorite: Math.round(clamp(v?.autorite ?? 0, -100, 100)),
  };
}

/**
 * Enforces the 3-mode interaction invariants defined in PROJECT.md:
 * - 'guided': 2 <= choices.length <= 4, unique non-empty IDs and labels
 * - 'consequence': choices.length === 1, isBlocking === true, !allowFreeTextHybrid
 * - 'free_text': choices.length === 0
 */
export function isValidPendingDecision(decision: PendingDecision): boolean {
  if (!isRecord(decision)) return false;
  if (typeof decision.id !== 'string' || decision.id.trim().length === 0) return false;
  if (typeof decision.title !== 'string' || decision.title.trim().length === 0) return false;
  if (!Array.isArray(decision.choices)) return false;

  const validateChoices = (): boolean => {
    const seenIds = new Set<string>();
    for (const ch of decision.choices) {
      if (!isRecord(ch)) return false;
      if (typeof ch.id !== 'string' || ch.id.trim().length === 0) return false;
      if (typeof ch.labelFr !== 'string' || ch.labelFr.trim().length === 0) return false;
      if (seenIds.has(ch.id)) return false;
      seenIds.add(ch.id);
    }
    return true;
  };

  if (decision.mode === 'guided') {
    if (decision.choices.length < 2 || decision.choices.length > 4) return false;
    return validateChoices();
  }

  if (decision.mode === 'consequence') {
    if (decision.choices.length !== 1) return false;
    if (decision.isBlocking !== true) return false;
    if (decision.allowFreeTextHybrid === true) return false;
    return validateChoices();
  }

  if (decision.mode === 'free_text') {
    return decision.choices.length === 0;
  }

  return false;
}

/**
 * Deterministically distributes initial mayor signatures (parrainages) across French departments
 * while strictly honoring the Ve République cap (max 50 signatures per department).
 */
export function buildInitialParrainages(
  targetTotal: number,
  targetDepts: number,
): ParrainagesState {
  const safeTarget = Math.max(0, Math.round(targetTotal));
  if (safeTarget <= 0) {
    return {
      total: 0,
      byDepartment: {},
      departmentsCount: 0,
      validated: false,
      deadlinePassed: false,
    };
  }

  const minDeptsForCap = Math.ceil(safeTarget / PARRAINAGES_MAX_PER_DEPT);
  const effectiveDepts = Math.round(
    clamp(Math.max(targetDepts, minDeptsForCap), 1, ALL_DEPARTMENT_CODES.length),
  );
  const cappedTotal = Math.min(safeTarget, effectiveDepts * PARRAINAGES_MAX_PER_DEPT);
  const base = Math.floor(cappedTotal / effectiveDepts);
  const remainder = cappedTotal % effectiveDepts;

  const byDepartment: Record<string, number> = {};
  for (let i = 0; i < effectiveDepts; i += 1) {
    const code = ALL_DEPARTMENT_CODES[i];
    const count = base + (i < remainder ? 1 : 0);
    if (count > 0) {
      byDepartment[code] = count;
    }
  }

  const departmentsCount = Object.keys(byDepartment).length;
  return {
    total: cappedTotal,
    byDepartment,
    departmentsCount,
    validated:
      cappedTotal >= PARRAINAGES_REQUIRED && departmentsCount >= PARRAINAGES_MIN_DEPTS,
    deadlinePassed: false,
  };
}

/**
 * Pure deterministic GameState factory for a new 2027 campaign run.
 * Contains ZERO hardcoded real politician names — all real/fictional figures are referenced
 * exclusively via personId tokens resolved through src/data/personRegistry.ts.
 */
export function createInitialGameState(config?: Partial<NewGameConfig>): GameState {
  const difficulty: DifficultyLevel = config?.difficulty ?? 'moyen';
  const diffCfg = getDifficultyConfig(difficulty);
  const seed = parseSeed(config?.seed, 2027);

  // Hard F-07 invariant rolled once at run start
  const pandemicRoll = rollPandemicSchedule(difficulty, seed);
  const pandemicScheduledDay = pandemicRoll.value;
  const prngState = pandemicRoll.nextState;

  const originId: OriginProfileId = config?.originProfile ?? 'maire_terrain';
  const originMeta = ORIGIN_PROFILES.find((o) => o.id === originId) ?? ORIGIN_PROFILES[0];

  const playerName = (config?.playerName ?? 'Candidat Citoyen').trim() || 'Candidat Citoyen';
  const partyName = (config?.partyName ?? 'Mouvement Républicain 2027').trim() || 'Mouvement Républicain 2027';
  const slogan =
    (config?.slogan ?? 'Rassembler le pays, gouverner dans la clarté').trim() ||
    'Rassembler le pays, gouverner dans la clarté';
  const accentColor = config?.accentColor?.trim() || '#38BDF8';
  const programText = (config?.programText ?? '').trim();

  const shouldAnalyzeProgram =
    programText.length >= 4 && (!config?.compass || !config?.promises);
  const programAnalysis = shouldAnalyzeProgram
    ? localFrenchAnalyzer.analyze(programText, 'PROGRAM_DECLARATION', { phase: 'setup' })
    : null;

  const compass: IdeologyVector = clampCompassVector(
    config?.compass ?? programAnalysis?.compassDelta,
  );
  const inferredLabelFr =
    config?.inferredLabelFr ??
    (programAnalysis && !programAnalysis.needsClarification
      ? programAnalysis.inferredLabelFr
      : inferPoliticalLabelFr(compass));

  const promises: CampaignPromise[] =
    config?.promises && config.promises.length > 0
      ? config.promises.map((p) => ({ ...p }))
      : (programAnalysis?.detectedDomains ?? []).slice(0, 6).map((dom, idx) => ({
          id: `promise-${idx + 1}-${dom.domain}`,
          domain: dom.domain,
          summaryFr:
            programAnalysis?.extractedPillarsFr[idx] ??
            `Engagement prioritaire : ${dom.matchedPhrases[0] ?? dom.domain}`,
          polarity: clamp(dom.polarity, -1, 1),
          status: 'pending' as const,
          createdDay: 0,
        }));

  const indicators: NationalIndicators = {
    popularite: Math.round(clamp(46 + originMeta.populariteDelta, 0, 100)),
    financesPubliques: 38,
    economie: 48,
    tensionSociale: 42,
    santePublique: 54,
    securite: 52,
    ecologie: 47,
    credibilite: Math.round(clamp(50 + originMeta.credibiliteDelta, 0, 100)),
  };

  const international: InternationalPillars = {
    relationsUE: Math.round(clamp(55 + compass.europe * 0.12, 20, 85)),
    alliancesDefense: 62,
    influenceMondiale: 58,
  };

  const notoriete = Math.round(
    clamp(diffCfg.startingNotoriete + originMeta.notorieteDelta, 2, 95),
  );
  const fondsCampagne = Math.max(150, 900 + originMeta.fondsDelta);

  const parrainages = buildInitialParrainages(
    diffCfg.startingParrainages + originMeta.parrainagesBonus,
    diffCfg.startingDepartments + originMeta.departmentsBonus,
  );

  // Compute initial player poll and rescale rivals so total sums cleanly to 100.0
  const rawRivals = createInitialRivals();
  const initialPlayerPoll = Number(
    clamp(5.5 + diffCfg.pollBaselineBonus + (notoriete - 20) * 0.12, 1.5, 24.0).toFixed(1),
  );
  const remainingShare = Number((100 - initialPlayerPoll).toFixed(1));
  const rivalRawSum = rawRivals.reduce((acc, r) => acc + r.currentPoll, 0) || 100;
  let runningTotal = initialPlayerPoll;
  const rivals = rawRivals.map((rival, idx) => {
    const isLast = idx === rawRivals.length - 1;
    const scaled = isLast
      ? Number(Math.max(0.1, 100 - runningTotal).toFixed(1))
      : Number(((rival.currentPoll / rivalRawSum) * remainingShare).toFixed(1));
    runningTotal = Number((runningTotal + scaled).toFixed(1));
    return {
      ...rival,
      currentPoll: scaled,
    };
  });

  const leaderPoll = Math.max(initialPlayerPoll, ...rivals.map((r) => r.currentPoll));

  const regionalSupport: Record<string, number> = {};
  for (const region of FRENCH_REGIONS) {
    const baseRegion = 18 + diffCfg.pollBaselineBonus + (notoriete - 20) * 0.18;
    const dromOffset = region.isDrom ? (compass.economie < 0 ? 4 : -2) : 0;
    regionalSupport[region.code] = Math.round(clamp(baseRegion + dromOffset, 8, 65));
  }

  const assembleeGroups: ParliamentaryGroupState[] = XVII_ASSEMBLEE_GROUPS.map((group) => {
    const dist = compassDistance(compass, group.compass);
    const relation = Math.round(
      clamp(65 - dist * 135 - diffCfg.parliamentHostilityBonus, -100, 100),
    );
    return {
      ...group,
      compass: { ...group.compass },
      relationWithPlayer: relation,
      coalitionPact: 'opposition',
    };
  });

  const senatMajoritySupport = Math.round(
    clamp(42 + compass.economie * 0.18 + compass.autorite * 0.12 - diffCfg.parliamentHostilityBonus * 0.5, 10, 85),
  );

  const cabinet = buildDefaultCabinetForCompass(compass, 0);

  const dossiers = INITIAL_DIPLOMACY_DOSSIERS.map((d) => ({
    ...d,
    anchorLonLat: [d.anchorLonLat[0], d.anchorLonLat[1]] as [number, number],
    countryCodes: [...d.countryCodes],
  }));

  const phase: GamePhase = config?.initialPhase ?? 'campaign';

  return {
    schemaVersion: SCHEMA_VERSION,
    seed,
    prngState,
    day: 0,
    currentDate: CAMPAIGN_START_DATE,
    phase,
    difficulty,
    speed: 0,
    activeScale: 'national',
    selectedMapTarget: null,
    pausedReason: null,
    pandemicScheduledDay,
    pandemicTriggered: false,
    player: {
      name: playerName,
      partyName,
      slogan,
      accentColor,
      originProfile: originId,
      programText,
      compass,
      initialCompass: { ...compass },
      inferredLabelFr,
      promises,
    },
    indicators,
    international,
    indicatorHistory: [
      {
        date: CAMPAIGN_START_DATE,
        popularite: indicators.popularite,
        financesPubliques: indicators.financesPubliques,
        tensionSociale: indicators.tensionSociale,
        economie: indicators.economie,
      },
    ],
    campaign: {
      notoriete,
      fondsCampagne,
      energie: 100,
      actionsRemainingToday: 2,
      parrainages,
      rivals,
      playerPoll: initialPlayerPoll,
      pollHistory: [
        {
          date: CAMPAIGN_START_DATE,
          playerPoll: initialPlayerPoll,
          leaderPoll,
        },
      ],
      visits: [],
      lastMediaDay: -5,
      courCassationResolved: false,
      round1Results: null,
      round2Results: null,
      debate: null,
      regionalSupport,
    },
    presidency: {
      investedDate: null,
      mandateEndDate: QUINQUENNAT_END_DATE,
      freeModeExtended: false,
      assembleeGroups,
      senatMajoritySupport,
      dissolutionUsedDay: null,
      dissolutionPrompted: false,
      article493UsedThisSession: 0,
      censureMotionsSurvived: 0,
      censureMotionsLost: 0,
      cabinet,
      laws: [],
      activeLawId: null,
      fiscal: {
        irRateLevel: 0,
        tvaRatePct: 20,
        corporateTaxPct: 25,
        publicSpendingLevel: 0,
        deficitPctGdp: -5.4,
        debtPctGdp: 113.5,
        oatSpreadBps: 72,
        taxHikeHeat: 0,
      },
      dossiers,
      pmResignationsCount: 0,
      ministerResignationsCount: 0,
    },
    activeCrises: [],
    activeRumors: [],
    delayedEffects: [],
    pendingDecisions: [],
    newsFeed: [
      {
        id: 'news-launch-0',
        day: 0,
        date: CAMPAIGN_START_DATE,
        title: `Ouverture de la campagne 2027 : ${playerName} entre en lice`,
        bodyFr: `Sous l’étiquette « ${partyName} », votre QG de campagne ouvre ce 4 janvier 2027. Cap sur les 500 parrainages avant le 12 mars et le 1er tour du 18 avril.`,
        severity: 'info',
        scale: 'national',
        read: false,
      },
    ],
    chronicle: [
      {
        id: 'chr-launch-0',
        day: 0,
        date: CAMPAIGN_START_DATE,
        category: 'election',
        title: 'Déclaration de candidature à la présidentielle 2027',
        detailFr: `Lancement officiel du mouvement « ${partyName} » (${inferredLabelFr}) en mode ${diffCfg.label}.`,
      },
    ],
    lastSatiricalIssue: null,
    endGame: null,
    metricsDeltaTick: {},
    lastAudioCue: null,
  };
}

/**
 * Strict runtime structural & invariant validator for deserialized GameState payloads
 * (auto-saves, manual slots, JSON imports).
 * Hard-enforces F-07: rejects any facile/moyen save with a non-null pandemicScheduledDay or pandemicTriggered.
 */
export function isValidGameState(raw: unknown): raw is GameState {
  if (!isRecord(raw)) return false;
  if (hasForbiddenPrototypeKey(raw)) return false;

  if (!isFiniteInRange(raw.schemaVersion, 1, SCHEMA_VERSION)) return false;
  if (typeof raw.seed !== 'number' || !Number.isFinite(raw.seed)) return false;
  if (typeof raw.prngState !== 'number' || !Number.isFinite(raw.prngState)) return false;
  if (typeof raw.day !== 'number' || !Number.isInteger(raw.day) || raw.day < 0) return false;

  if (typeof raw.currentDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.currentDate)) {
    return false;
  }
  if (addDaysIso(raw.currentDate, 0) !== raw.currentDate) return false;

  if (typeof raw.difficulty !== 'string' || !VALID_DIFFICULTIES.has(raw.difficulty as DifficultyLevel)) {
    return false;
  }
  if (typeof raw.phase !== 'string' || !VALID_PHASES.has(raw.phase as GamePhase)) {
    return false;
  }
  if (typeof raw.speed !== 'number' || !VALID_SPEEDS.has(raw.speed as SimulationSpeed)) {
    return false;
  }
  if (typeof raw.activeScale !== 'string' || !VALID_SCALES.has(raw.activeScale as MapScale)) {
    return false;
  }

  // Hard F-07 pandemic invariant enforcement on deserialized saves
  if (
    raw.pandemicScheduledDay !== null &&
    (!isFiniteInRange(raw.pandemicScheduledDay, 0, 10000) ||
      !Number.isInteger(raw.pandemicScheduledDay))
  ) {
    return false;
  }
  if (typeof raw.pandemicTriggered !== 'boolean') return false;
  if (
    (raw.difficulty === 'facile' || raw.difficulty === 'moyen') &&
    (raw.pandemicScheduledDay !== null || raw.pandemicTriggered)
  ) {
    return false;
  }

  // Player validation
  if (!isRecord(raw.player)) return false;
  if (typeof raw.player.name !== 'string' || raw.player.name.trim().length === 0) return false;
  if (typeof raw.player.partyName !== 'string') return false;
  if (!isRecord(raw.player.compass)) return false;
  for (const axis of COMPASS_KEYS) {
    if (!isFiniteInRange(raw.player.compass[axis], -100, 100)) return false;
  }
  if (!Array.isArray(raw.player.promises)) return false;

  // Indicators (8) & International (3)
  if (!isRecord(raw.indicators)) return false;
  for (const key of INDICATOR_KEYS) {
    if (!isFiniteInRange(raw.indicators[key], 0, 100)) return false;
  }
  if (!isRecord(raw.international)) return false;
  for (const key of INTERNATIONAL_KEYS) {
    if (!isFiniteInRange(raw.international[key], 0, 100)) return false;
  }

  // Campaign structure & bounded numeric integrity
  if (!isRecord(raw.campaign)) return false;
  if (!isFiniteInRange(raw.campaign.notoriete, 0, 100)) return false;
  if (!isFiniteInRange(raw.campaign.energie, 0, 100)) return false;
  if (!isFiniteInRange(raw.campaign.playerPoll, 0, 100)) return false;
  if (
    typeof raw.campaign.fondsCampagne !== 'number' ||
    !Number.isFinite(raw.campaign.fondsCampagne) ||
    raw.campaign.fondsCampagne < 0
  ) {
    return false;
  }
  if (!isRecord(raw.campaign.parrainages)) return false;
  if (!isNonNegativeInteger(raw.campaign.parrainages.total)) return false;
  if (!isNonNegativeInteger(raw.campaign.parrainages.departmentsCount)) return false;
  if (!Array.isArray(raw.campaign.rivals)) return false;
  if (!isRecord(raw.campaign.regionalSupport)) return false;

  // Presidency structure, cabinet loyalty & fiscal integrity
  if (!isRecord(raw.presidency)) return false;
  if (!Array.isArray(raw.presidency.assembleeGroups)) return false;
  if (!isRecord(raw.presidency.cabinet)) return false;
  for (const pole of CABINET_POLE_IDS) {
    const minister = raw.presidency.cabinet[pole];
    if (!isRecord(minister)) return false;
    if (!isFiniteInRange(minister.loyalty, 0, 100)) return false;
  }
  if (!isRecord(raw.presidency.fiscal)) return false;
  for (const key of FISCAL_NUMERIC_KEYS) {
    const val = raw.presidency.fiscal[key];
    if (typeof val !== 'number' || !Number.isFinite(val)) return false;
  }
  if (!Array.isArray(raw.presidency.dossiers)) return false;

  // Collections
  if (!Array.isArray(raw.activeCrises)) return false;
  if (!Array.isArray(raw.activeRumors)) return false;
  if (!Array.isArray(raw.delayedEffects)) return false;
  if (!Array.isArray(raw.pendingDecisions)) return false;
  if (!Array.isArray(raw.newsFeed)) return false;
  if (!Array.isArray(raw.chronicle)) return false;
  if (!Array.isArray(raw.indicatorHistory)) return false;

  for (const dec of raw.pendingDecisions) {
    if (!isValidPendingDecision(dec as PendingDecision)) return false;
  }

  return true;
}
