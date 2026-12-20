export type DifficultyLevel = 'facile' | 'moyen' | 'difficile' | 'extreme';
export type SimulationSpeed = 0 | 1 | 2 | 3 | 4; // 0=Pause, 1=Lent(5s), 2=Normal(2.5s), 3=Rapide(1.2s), 4=Ultra(0.5s)
export type GamePhase = 'setup' | 'campaign' | 'between_rounds' | 'presidency' | 'ended';
export type MapScale = 'international' | 'national' | 'paris';
export type AutoSaveTrigger = 'end_of_day' | 'post_decision' | 'manual';
export type PersonNameMode = 'real' | 'fictional_safe';

export type OriginProfileId =
  | 'maire_terrain'
  | 'ex_ministre'
  | 'outsider_mediatique'
  | 'entrepreneur_syndicaliste';

export type MinisterialPoleId =
  | 'pm'
  | 'bercy'
  | 'beauvau'
  | 'quai_dorsay'
  | 'sante_social'
  | 'ecologie_energie';

export type AudioCue =
  | 'click'
  | 'breaking_news'
  | 'crisis_alert'
  | 'rumor'
  | 'vote_pass'
  | 'vote_fail'
  | 'censure'
  | 'save_tick';

export type PolicyDomainId =
  | 'fiscalite'
  | 'finances_publiques'
  | 'pouvoir_achat_travail'
  | 'retraites_social'
  | 'sante_hopital'
  | 'education_recherche'
  | 'securite_justice'
  | 'immigration_identite'
  | 'ecologie_climat'
  | 'energie_nucleaire'
  | 'europe_souverainete'
  | 'defense_diplomatie'
  | 'institutions_democratie'
  | 'economie_industrie'
  | 'agriculture_ruralite'
  | 'logement_territoires'
  | 'culture_medias_numerique'
  | 'societe_laicite';

export type AnalysisMode =
  | 'PROGRAM_DECLARATION'
  | 'DECISION'
  | 'SPEECH'
  | 'LAW_PROPOSAL'
  | 'MEDIA_ANSWER'
  | 'DIPLOMATIC_ORDER';

export type DecisionMode = 'free_text' | 'guided' | 'consequence';

export interface IdeologyVector {
  economie: number; // -100 (interventionniste/redistribution) .. +100 (libéral)
  social: number; // -100 (progressiste) .. +100 (conservateur)
  ecologie: number; // -100 (productiviste) .. +100 (écologiste radical)
  europe: number; // -100 (souverainiste) .. +100 (fédéraliste UE)
  autorite: number; // -100 (contre-pouvoirs/VIe Rép) .. +100 (régalien/fermeté)
}

export interface NationalIndicators {
  popularite: number; // 0..100
  financesPubliques: number; // 0..100 (santé budgétaire)
  economie: number; // 0..100 (croissance / emploi / pouvoir d'achat)
  tensionSociale: number; // 0..100 (0=calme, 100=insurrection/Gilets Jaunes)
  santePublique: number; // 0..100
  securite: number; // 0..100
  ecologie: number; // 0..100
  credibilite: number; // 0..100
}

export interface InternationalPillars {
  relationsUE: number; // 0..100
  alliancesDefense: number; // 0..100
  influenceMondiale: number; // 0..100
}

export interface MetricDelta {
  popularite?: number;
  financesPubliques?: number;
  economie?: number;
  tensionSociale?: number;
  santePublique?: number;
  securite?: number;
  ecologie?: number;
  credibilite?: number;
  relationsUE?: number;
  alliancesDefense?: number;
  influenceMondiale?: number;
  notoriete?: number;
  fondsCampagne?: number;
}

export interface DifficultyConfig {
  id: DifficultyLevel;
  label: string;
  subtitle: string;
  pollBaselineBonus: number;
  startingNotoriete: number;
  choiceImpactVisibility: 'exact' | 'qualitative' | 'risk_only' | 'hidden';
  startingParrainages: number;
  startingDepartments: number;
  parrainageEliminatory: boolean;
  parrainageGainMultiplier: number;
  pandemicEligible: boolean;
  pandemicProbability: number;
  crisisFrequencyMultiplier: number;
  crisisSeverityMultiplier: number;
  parliamentHostilityBonus: number;
  pmLoyaltyDecayMultiplier: number;
  rumorTtlMultiplier: number;
}

export interface AutoPauseSettings {
  onBreakingNews: boolean;
  onCrisis: boolean;
  onRumor: boolean;
  onMilestoneDate: boolean;
}

export interface LlmAdapterConfig {
  enabled: boolean;
  endpoint: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
}

export interface UserPreferences {
  personNameMode: PersonNameMode;
  soundMuted: boolean;
  hapticsEnabled: boolean;
  autoPause: AutoPauseSettings;
  showCodexHints: boolean;
  noRollbackMode: boolean; // Optional "Mode sans retour arrière"
  llm: LlmAdapterConfig;
}

export interface CampaignPromise {
  id: string;
  domain: PolicyDomainId;
  summaryFr: string;
  polarity: number; // -1..+1
  status: 'pending' | 'in_progress' | 'kept' | 'broken';
  createdDay: number;
  resolvedDay?: number;
}

export interface PlayerProfile {
  name: string;
  partyName: string;
  slogan: string;
  accentColor: string;
  originProfile: OriginProfileId;
  programText: string;
  compass: IdeologyVector;
  initialCompass: IdeologyVector;
  inferredLabelFr: string;
  promises: CampaignPromise[];
}

export interface RivalCandidateState {
  personId: string;
  active: boolean;
  compass: IdeologyVector;
  basePoll: number;
  currentPoll: number;
  momentum: number;
  strongholdRegions: string[];
  debatingStyle: string;
  keyIssues: string[];
  parrainagesSecured: boolean;
}

export interface ParrainagesState {
  total: number;
  byDepartment: Record<string, number>; // code -> count (max 50)
  departmentsCount: number;
  validated: boolean;
  deadlinePassed: boolean;
}

export interface CampaignVisitRecord {
  id: string;
  day: number;
  date: string;
  regionCode: string;
  regionName: string;
  theme: string;
  summaryFr: string;
}

export interface DebateQuestionState {
  id: string;
  theme: string;
  promptFr: string;
  opponentQuoteFr: string;
  choices: DecisionChoice[];
  answered: boolean;
}

export interface DebateState {
  active: boolean;
  completed: boolean;
  opponentPersonId: string;
  currentRound: number;
  playerScore: number;
  opponentScore: number;
  rounds: DebateQuestionState[];
}

export interface ElectionResultEntry {
  id: string; // 'player' or personId
  displayName: string;
  partyName: string;
  accentColor: string;
  voteShare: number; // 0..100
  qualified?: boolean;
  winner?: boolean;
}

export interface ElectionResultsRecord {
  round: 1 | 2;
  date: string;
  turnoutPct: number;
  entries: ElectionResultEntry[];
  playerQualified: boolean;
  playerWon: boolean;
  regionalWinnerByCode: Record<string, string>;
}

export interface CampaignState {
  notoriete: number; // 0..100
  fondsCampagne: number; // k€
  energie: number; // 0..100
  actionsRemainingToday: number;
  parrainages: ParrainagesState;
  rivals: RivalCandidateState[];
  playerPoll: number;
  pollHistory: Array<{ date: string; playerPoll: number; leaderPoll: number }>;
  visits: CampaignVisitRecord[];
  lastMediaDay: number;
  courCassationResolved: boolean;
  round1Results: ElectionResultsRecord | null;
  round2Results: ElectionResultsRecord | null;
  debate: DebateState | null;
  regionalSupport: Record<string, number>; // regionCode -> 0..100
}

export interface ParliamentaryGroupState {
  id: string;
  name: string;
  shortName: string;
  seats: number;
  color: string;
  compass: IdeologyVector;
  relationWithPlayer: number; // -100..+100
  coalitionPact: 'coalition' | 'non_censure' | 'opposition';
}

export interface CabinetMemberState {
  poleId: MinisterialPoleId;
  poleLabel: string;
  personId: string;
  compass: IdeologyVector;
  loyalty: number; // 0..100
  warningStage: 0 | 1 | 2; // 0=OK, 1=private warning, 2=public leak
  redLineDomains: PolicyDomainId[];
  appointedDay: number;
  ordersExecuted: number;
  lastOrderDay: number;
}

export interface LawProposal {
  id: string;
  title: string;
  summaryFr: string;
  domain: PolicyDomainId;
  source: 'program' | 'catalog' | 'free_text';
  compassImpact: Partial<IdeologyVector>;
  effects: MetricDelta;
  isBudgetLaw: boolean; // PLF / PLFSS -> unlimited 49.3
  constitutionalRisk: number; // 0..100
  status:
    | 'draft'
    | 'assemblee'
    | 'senat'
    | 'cmp'
    | 'conseil_constit'
    | 'promulgated'
    | 'rejected'
    | 'censored';
  submittedDay: number;
  votesFor?: number;
  votesAgainst?: number;
  used493?: boolean;
  promiseId?: string;
}

export interface FiscalState {
  irRateLevel: number; // -2..+2 (0 = baseline)
  tvaRatePct: number; // 16..26 (20 = baseline)
  corporateTaxPct: number; // 18..35 (25 = baseline)
  publicSpendingLevel: number; // -2..+2 (0 = baseline)
  deficitPctGdp: number; // e.g., -5.4
  debtPctGdp: number; // e.g., 113.5
  oatSpreadBps: number; // e.g., 72 bps
  taxHikeHeat: number; // 0..100 -> fuels Gilets Jaunes cascade
}

export interface DiplomacyDossierState {
  id: string;
  title: string;
  zoneLabel: string;
  anchorLonLat: [number, number];
  countryCodes: string[];
  tension: number; // 0..100
  status: 'stable' | 'tense' | 'crisis' | 'war' | 'resolved';
  summaryFr: string;
  pendingAction: boolean;
  lastUpdatedDay: number;
}

export interface PresidencyState {
  investedDate: string | null;
  mandateEndDate: string; // 2032-05-13
  freeModeExtended: boolean;
  assembleeGroups: ParliamentaryGroupState[];
  senatMajoritySupport: number; // 0..100
  dissolutionUsedDay: number | null;
  dissolutionPrompted: boolean;
  article493UsedThisSession: number;
  censureMotionsSurvived: number;
  censureMotionsLost: number;
  cabinet: Record<MinisterialPoleId, CabinetMemberState>;
  laws: LawProposal[];
  activeLawId: string | null;
  fiscal: FiscalState;
  dossiers: DiplomacyDossierState[];
  pmResignationsCount: number;
  ministerResignationsCount: number;
}

export type CrisisType =
  | 'gilets_jaunes'
  | 'manifestations'
  | 'emeutes'
  | 'inondations'
  | 'secheresse'
  | 'incendies'
  | 'pandemie'
  | 'guerre'
  | 'censure'
  | 'scandale';

export interface ActiveCrisis {
  id: string;
  type: CrisisType;
  title: string;
  descriptionFr: string;
  scale: MapScale;
  severity: number; // 1..100
  startedDay: number;
  regionCodes: string[];
  countryCodes?: string[];
  parisHubId?: string;
  sourceDecisionTitle?: string;
  escalatedFromId?: string;
}

export interface ActiveRumor {
  id: string;
  title: string;
  summaryFr: string;
  stage: 1 | 2 | 3; // 1=Rumeur naissante, 2=Polémique, 3=Scandale d'État
  createdDay: number;
  daysUntilEscalation: number;
  severity: number;
  suppressed: boolean;
  targetPole?: MinisterialPoleId;
}

export interface DelayedEffect {
  id: string;
  triggerDay: number;
  sourceTitle: string;
  descriptionFr: string;
  deltas: MetricDelta;
  spawnCrisisType?: CrisisType;
  spawnCrisisRegionCodes?: string[];
  spawnEventId?: string;
}

export interface ChronicleEntry {
  id: string;
  day: number;
  date: string;
  category: 'decision' | 'consequence' | 'crisis' | 'election' | 'parliament' | 'diplomacy' | 'cabinet';
  title: string;
  detailFr: string;
  causeRef?: string;
  deltas?: MetricDelta;
}

export interface NewsItem {
  id: string;
  day: number;
  date: string;
  title: string;
  bodyFr: string;
  severity: 'info' | 'warning' | 'critical';
  scale: MapScale;
  targetCode?: string; // regionCode, countryCode, or parisHubId
  isSatiricalPress?: boolean;
  satiricalSubhead?: string;
  read: boolean;
}

export interface DecisionChoice {
  id: string;
  labelFr: string;
  descriptionFr: string;
  deltas: MetricDelta;
  compassShift?: Partial<IdeologyVector>;
  delayedEffects?: Array<{
    delayDays: number;
    descriptionFr: string;
    deltas: MetricDelta;
    spawnCrisisType?: CrisisType;
    spawnCrisisRegionCodes?: string[];
  }>;
  riskTag?: 'faible' | 'modere' | 'eleve' | 'critique';
  cabinetWarningFr?: string;
  resolveCrisisId?: string;
  resolveDossierId?: string;
  specialEffect?:
    | 'accept_pm_resignation'
    | 'dissolve_assemblee'
    | 'build_coalition'
    | 'launch_orsec'
    | 'lockdown_pandemic'
    | 'targeted_pandemic'
    | 'tax_hike_bercy'
    | 'cancel_tax_hike'
    | 'fire_minister'
    | 'suppress_rumor'
    | 'accept_mercosur_veto';
}

export interface PendingDecision {
  id: string;
  mode: DecisionMode;
  title: string;
  subtitleFr: string;
  bodyFr: string;
  speakerFr?: string;
  scale: MapScale;
  targetCode?: string;
  isBlocking: boolean;
  allowFreeTextHybrid?: boolean;
  analysisMode?: AnalysisMode;
  choices: DecisionChoice[];
  createdDay: number;
  expiresDay?: number;
  crisisId?: string;
  dossierId?: string;
}

export interface CabinetWarning {
  id: string;
  speakerRole: 'PM' | 'BERCY' | 'INTERIEUR' | 'QUAI_DORSAY' | 'JUSTICE' | 'CHEF_CABINET';
  speakerName: string;
  category:
    | 'RADICALITY'
    | 'PROMISE_CONTRADICTION'
    | 'BUDGET_INCOHERENCE'
    | 'CONSTITUTIONAL_RISK'
    | 'CABINET_RED_LINE';
  severity: 'info' | 'warning' | 'critical';
  messageFr: string;
  resignationRiskPct: number;
  censureRiskDeltaPct: number;
}

export interface FreeTextAnalysisResult {
  rawText: string;
  mode: AnalysisMode;
  confidence: number;
  needsClarification: boolean;
  clarificationPromptFr?: string;
  detectedDomains: Array<{
    domain: PolicyDomainId;
    score: number;
    polarity: number;
    matchedPhrases: string[];
  }>;
  inferredLabelFr: string;
  extractedPillarsFr: string[];
  compassDelta: IdeologyVector;
  radicalityScore: number;
  requiresConfirmation: boolean;
  cabinetWarnings: CabinetWarning[];
  statEffects: MetricDelta;
  giletsJaunesRisk: number;
  triggeredEventIds: string[];
  pressHeadlineFr: string;
  latencyMs: number;
  engineUsed: 'local-fr-v1' | 'llm-adapter';
}

export interface AnalyzerGameContext {
  phase: GamePhase;
  playerCompass?: IdeologyVector;
  promises?: CampaignPromise[];
  deficitPctGdp?: number;
  pmPersonId?: string;
  cabinetMembers?: Array<{ poleId: MinisterialPoleId; personId: string; compass: IdeologyVector; redLineDomains: PolicyDomainId[] }>;
  personNameMode?: PersonNameMode;
}

export interface PoliticalTextAnalyzer {
  analyze(
    input: string,
    mode: AnalysisMode,
    context: AnalyzerGameContext,
  ): Promise<FreeTextAnalysisResult> | FreeTextAnalysisResult;
}

export interface EndGameReport {
  reason:
    | 'quinquennat_completed'
    | 'failed_parrainages'
    | 'eliminated_round1'
    | 'defeated_round2'
    | 'destitution'
    | 'resignation';
  titleFr: string;
  summaryFr: string;
  grade: 'S' | 'A' | 'B' | 'C' | 'D' | 'F';
  historicalScore: number; // 0..100
  promisesKept: number;
  promisesTotal: number;
  lawsPromulgated: number;
  canContinueFreeMode: boolean;
}

export interface GameState {
  schemaVersion: number;
  seed: number;
  prngState: number;
  day: number;
  currentDate: string; // YYYY-MM-DD
  phase: GamePhase;
  difficulty: DifficultyLevel;
  speed: SimulationSpeed;
  activeScale: MapScale;
  selectedMapTarget: string | null;
  pausedReason: string | null;
  pandemicScheduledDay: number | null; // Strictly null for facile/moyen; set with 20% prob in difficile/extreme
  pandemicTriggered: boolean;
  player: PlayerProfile;
  indicators: NationalIndicators;
  international: InternationalPillars;
  indicatorHistory: Array<{
    date: string;
    popularite: number;
    financesPubliques: number;
    tensionSociale: number;
    economie: number;
  }>;
  campaign: CampaignState;
  presidency: PresidencyState;
  activeCrises: ActiveCrisis[];
  activeRumors: ActiveRumor[];
  delayedEffects: DelayedEffect[];
  pendingDecisions: PendingDecision[];
  newsFeed: NewsItem[];
  chronicle: ChronicleEntry[];
  lastSatiricalIssue: {
    issueNumber: number;
    headline: string;
    subhead: string;
    date: string;
  } | null;
  endGame: EndGameReport | null;
  metricsDeltaTick: MetricDelta;
  lastAudioCue: AudioCue | null;
}

export interface SaveSlotMetadata {
  slotId: string;
  label: string;
  trigger: AutoSaveTrigger;
  savedAt: string;
  playerName: string;
  partyName: string;
  currentDate: string;
  day: number;
  phase: GamePhase;
  difficulty: DifficultyLevel;
  popularite: number;
  isAutoSave?: boolean;
  schemaVersion?: number;
  decisionLabel?: string;
}

export type GameAction =
  | { type: 'ADVANCE_DAY' }
  | { type: 'SET_SPEED'; speed: SimulationSpeed }
  | { type: 'SET_SCALE'; scale: MapScale; targetCode?: string | null }
  | { type: 'RESOLVE_DECISION'; decisionId: string; choiceId: string }
  | { type: 'SUBMIT_FREE_TEXT'; text: string; analysisMode: AnalysisMode; decisionId?: string }
  | { type: 'CAMPAIGN_VISIT'; regionCode: string; theme: 'usine' | 'hopital' | 'ferme' | 'commissariat' | 'campus' | 'mairie' }
  | { type: 'CAMPAIGN_MEET_MAYORS'; departmentCode: string }
  | { type: 'CAMPAIGN_MEET_GROUP'; group: 'syndicats' | 'patrons' | 'agriculteurs' | 'soignants' | 'associations' }
  | { type: 'CAMPAIGN_MEDIA'; channel: 'tv' | 'radio' }
  | { type: 'CAMPAIGN_RALLY'; regionCode: string }
  | { type: 'ANSWER_DEBATE_ROUND'; choiceId?: string; freeText?: string }
  | { type: 'SUPPRESS_RUMOR'; rumorId: string; strategy: 'counter_fire' | 'transparency' | 'cabinet_denial' }
  | { type: 'DISSOLVE_ASSEMBLEE' }
  | { type: 'NEGOTIATE_COALITION'; groupId: string }
  | { type: 'PROPOSE_LAW'; lawId?: string; customTitle?: string; customText?: string }
  | { type: 'VOTE_ACTIVE_LAW'; use493: boolean }
  | { type: 'APPOINT_MINISTER'; poleId: MinisterialPoleId; personId: string }
  | { type: 'ORDER_CABINET'; poleId: MinisterialPoleId; order: 'defend_law' | 'suppress_rumor' | 'manage_crisis' | 'negotiate_eu' | 'repress_unrest' }
  | { type: 'UPDATE_FISCAL'; field: 'irRateLevel' | 'tvaRatePct' | 'corporateTaxPct' | 'publicSpendingLevel'; delta: number }
  | { type: 'EXECUTIVE_DECREE'; kind: 'emergency_fund' | 'tv_address' | 'security_plan' | 'green_plan' }
  | { type: 'DIPLOMACY_ACTION'; dossierId: string; stance: 'firm' | 'compromise' | 'sovereign' }
  | { type: 'CONTINUE_FREE_MODE' }
  | { type: 'RESIGN_PRESIDENCY' }
  | { type: 'MARK_NEWS_READ' };

export interface SimulationPhaseModule {
  id: 'campaign' | 'presidency';
  handlesPhases: GamePhase[];
  onDayAdvance(state: GameState): GameState;
  onAction(state: GameState, action: GameAction): GameState | null;
}

export interface NewGameConfig {
  playerName?: string;
  partyName?: string;
  slogan?: string;
  accentColor?: string;
  originProfile?: OriginProfileId;
  programText?: string;
  difficulty: DifficultyLevel;
  seed?: number | string;
  compass?: IdeologyVector;
  inferredLabelFr?: string;
  promises?: CampaignPromise[];
  initialPhase?: GamePhase;
}

export interface SaveExportEnvelope {
  app: 'rassembler-pour-regner';
  schemaVersion: number;
  exportedAt: string;
  meta: SaveSlotMetadata;
  state: GameState;
}

export interface StorageService {
  saveAuto(
    state: GameState,
    trigger: 'end_of_day' | 'post_decision',
    decisionLabel?: string,
  ): Promise<void>;
  loadAuto(): Promise<{ state: GameState; meta: SaveSlotMetadata } | null>;
  clearAuto(): Promise<void>;
  saveSlot(slotId: string, state: GameState, label?: string): Promise<void>;
  loadSlot(slotId: string): Promise<GameState | null>;
  listSlots(): Promise<SaveSlotMetadata[]>;
  deleteSlot(slotId: string): Promise<void>;
  exportJson(state: GameState): string;
  importJson(rawJson: string): GameState;
  savePreferences(prefs: UserPreferences): Promise<void>;
  loadPreferences(): Promise<UserPreferences>;
}
