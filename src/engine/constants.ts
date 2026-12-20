import type {
  AutoPauseSettings,
  DiplomacyDossierState,
  GameAction,
  SimulationSpeed,
  UserPreferences,
} from './types';

export const SCHEMA_VERSION = 1;
export const SATIRICAL_PRESS_NAME = 'Le Volatile Déchaîné';

// Official 2027 Fifth Republic Presidential Calendar
export const CAMPAIGN_START_DATE = '2027-01-04';
export const COUR_CASSATION_DATE = '2027-03-04';
export const PARRAINAGES_DEADLINE_DATE = '2027-03-12';
export const OFFICIAL_LIST_DATE = '2027-03-19';
export const OFFICIAL_CAMPAIGN_DATE = '2027-04-05';
export const ROUND1_DATE = '2027-04-18';
export const DEBATE_DATE = '2027-04-28';
export const ROUND2_DATE = '2027-05-02';
export const INVESTITURE_DATE = '2027-05-13';
export const QUINQUENNAT_END_DATE = '2032-05-13';

export const MILESTONE_DATES: Readonly<Record<string, string>> = {
  [COUR_CASSATION_DATE]: 'Audience Cour de cassation (éligibilité présidentielle)',
  [PARRAINAGES_DEADLINE_DATE]: 'Clôture des 500 parrainages (18h00)',
  [OFFICIAL_LIST_DATE]: 'Liste officielle du Conseil constitutionnel',
  [OFFICIAL_CAMPAIGN_DATE]: 'Ouverture de la campagne officielle',
  [ROUND1_DATE]: '1er tour de l’élection présidentielle',
  [DEBATE_DATE]: 'Débat télévisé d’entre-deux-tours',
  [ROUND2_DATE]: '2nd tour de l’élection présidentielle',
  [INVESTITURE_DATE]: 'Investiture présidentielle à l’Élysée',
  [QUINQUENNAT_END_DATE]: 'Fin du Quinquennat — Bilan 2032',
};

// Constitutional constants (Ve République)
export const PARRAINAGES_REQUIRED = 500;
export const PARRAINAGES_MIN_DEPTS = 30;
export const PARRAINAGES_MAX_PER_DEPT = 50;
export const PARRAINAGES_MAX_PER_DEPT_RATIO = 0.1;
export const ASSEMBLEE_SEATS = 577;
export const ABSOLUTE_MAJORITY = 289;
export const CENSURE_SIGNATURES_MIN = 58;
export const SENAT_SEATS = 348;
export const DISSOLUTION_COOLDOWN_DAYS = 365;

// Simulation speed intervals (ms per simulated day)
export const SPEED_INTERVAL_MS: Record<SimulationSpeed, number | null> = {
  0: null, // Pause
  1: 5000, // Lent (5s/j)
  2: 2500, // Normal (2.5s/j)
  3: 1200, // Rapide (1.2s/j)
  4: 500, // Ultra (0.5s/j)
};

export const SPEED_LABELS: Record<SimulationSpeed, string> = {
  0: 'Pause',
  1: 'Lent (5s/j)',
  2: 'Normal (2,5s/j)',
  3: 'Rapide (1,2s/j)',
  4: 'Ultra (0,5s/j)',
};

export const DEFAULT_AUTO_PAUSE: AutoPauseSettings = {
  onBreakingNews: true,
  onCrisis: true,
  onRumor: true,
  onMilestoneDate: true,
};

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  personNameMode: 'real',
  soundMuted: false,
  hapticsEnabled: true,
  autoPause: { ...DEFAULT_AUTO_PAUSE },
  showCodexHints: true,
  noRollbackMode: false,
  llm: {
    enabled: false,
    endpoint: '',
    apiKey: '',
    model: 'gpt-4o-mini',
    timeoutMs: 3000,
  },
};

/**
 * Every player-engaged action type that MUST trigger a post-decision auto-save (F-58).
 * Excludes passive/navigation/tick actions (ADVANCE_DAY, SET_SPEED, SET_SCALE, MARK_NEWS_READ).
 */
export const DECISION_ACTION_TYPES: ReadonlySet<GameAction['type']> = new Set<GameAction['type']>([
  'RESOLVE_DECISION',
  'SUBMIT_FREE_TEXT',
  'CAMPAIGN_VISIT',
  'CAMPAIGN_MEET_MAYORS',
  'CAMPAIGN_MEET_GROUP',
  'CAMPAIGN_MEDIA',
  'CAMPAIGN_RALLY',
  'ANSWER_DEBATE_ROUND',
  'SUPPRESS_RUMOR',
  'DISSOLVE_ASSEMBLEE',
  'NEGOTIATE_COALITION',
  'PROPOSE_LAW',
  'VOTE_ACTIVE_LAW',
  'APPOINT_MINISTER',
  'ORDER_CABINET',
  'UPDATE_FISCAL',
  'EXECUTIVE_DECREE',
  'DIPLOMACY_ACTION',
  'CONTINUE_FREE_MODE',
  'RESIGN_PRESIDENCY',
]);

export interface FrenchRegionMeta {
  code: string;
  name: string;
  capital: string;
  isDrom: boolean;
  sampleDeptCodes: string[];
  populationWeight: number;
}

export const FRENCH_REGIONS: readonly FrenchRegionMeta[] = [
  { code: '11', name: 'Île-de-France', capital: 'Paris', isDrom: false, sampleDeptCodes: ['75', '77', '78', '91', '92', '93', '94', '95'], populationWeight: 0.175 },
  { code: '24', name: 'Centre-Val de Loire', capital: 'Orléans', isDrom: false, sampleDeptCodes: ['18', '28', '36', '37', '41', '45'], populationWeight: 0.04 },
  { code: '27', name: 'Bourgogne-Franche-Comté', capital: 'Dijon', isDrom: false, sampleDeptCodes: ['21', '25', '39', '58', '70', '71', '89', '90'], populationWeight: 0.04 },
  { code: '28', name: 'Normandie', capital: 'Rouen', isDrom: false, sampleDeptCodes: ['14', '27', '50', '61', '76'], populationWeight: 0.05 },
  { code: '32', name: 'Hauts-de-France', capital: 'Lille', isDrom: false, sampleDeptCodes: ['02', '59', '60', '62', '80'], populationWeight: 0.09 },
  { code: '44', name: 'Grand Est', capital: 'Strasbourg', isDrom: false, sampleDeptCodes: ['08', '10', '51', '52', '54', '55', '57', '67', '68', '88'], populationWeight: 0.08 },
  { code: '52', name: 'Pays de la Loire', capital: 'Nantes', isDrom: false, sampleDeptCodes: ['44', '49', '53', '72', '85'], populationWeight: 0.06 },
  { code: '53', name: 'Bretagne', capital: 'Rennes', isDrom: false, sampleDeptCodes: ['22', '29', '35', '56'], populationWeight: 0.05 },
  { code: '75', name: 'Nouvelle-Aquitaine', capital: 'Bordeaux', isDrom: false, sampleDeptCodes: ['16', '17', '19', '23', '24', '33', '40', '47', '64', '79', '86', '87'], populationWeight: 0.09 },
  { code: '76', name: 'Occitanie', capital: 'Toulouse', isDrom: false, sampleDeptCodes: ['09', '11', '12', '30', '31', '32', '34', '46', '48', '65', '66', '81', '82'], populationWeight: 0.09 },
  { code: '84', name: 'Auvergne-Rhône-Alpes', capital: 'Lyon', isDrom: false, sampleDeptCodes: ['01', '03', '07', '15', '26', '38', '42', '43', '63', '69', '73', '74'], populationWeight: 0.12 },
  { code: '93', name: "Provence-Alpes-Côte d'Azur", capital: 'Marseille', isDrom: false, sampleDeptCodes: ['04', '05', '06', '13', '83', '84'], populationWeight: 0.075 },
  { code: '94', name: 'Corse', capital: 'Ajaccio', isDrom: false, sampleDeptCodes: ['2A', '2B'], populationWeight: 0.005 },
  { code: '01', name: 'Guadeloupe', capital: 'Basse-Terre', isDrom: true, sampleDeptCodes: ['971'], populationWeight: 0.006 },
  { code: '02', name: 'Martinique', capital: 'Fort-de-France', isDrom: true, sampleDeptCodes: ['972'], populationWeight: 0.006 },
  { code: '03', name: 'Guyane', capital: 'Cayenne', isDrom: true, sampleDeptCodes: ['973'], populationWeight: 0.005 },
  { code: '04', name: 'La Réunion', capital: 'Saint-Denis', isDrom: true, sampleDeptCodes: ['974'], populationWeight: 0.013 },
  { code: '06', name: 'Mayotte', capital: 'Mamoudzou', isDrom: true, sampleDeptCodes: ['976'], populationWeight: 0.005 },
];

export interface ParisHubMeta {
  id: string;
  name: string;
  shortName: string;
  arrondissement: string;
  lonLat: [number, number];
  roleFr: string;
  category: 'executive' | 'parliament' | 'ministry' | 'media' | 'street';
}

export const PARIS_POWER_HUBS: readonly ParisHubMeta[] = [
  { id: 'elysee', name: "Palais de l'Élysée", shortName: 'Élysée', arrondissement: '8e', lonLat: [2.3166, 48.8704], roleFr: 'Présidence, Conseil des ministres, décrets et allocutions solennelles.', category: 'executive' },
  { id: 'matignon', name: 'Hôtel de Matignon', shortName: 'Matignon', arrondissement: '7e', lonLat: [2.3208, 48.8547], roleFr: 'Premier ministre, ordres au Cabinet, gestion des crises et démissions.', category: 'executive' },
  { id: 'assemblee', name: 'Assemblée nationale', shortName: 'Palais Bourbon', arrondissement: '7e', lonLat: [2.3186, 48.8618], roleFr: '577 députés, vote des lois, 49.3 et motions de censure (289 voix).', category: 'parliament' },
  { id: 'senat', name: 'Sénat (Luxembourg)', shortName: 'Sénat', arrondissement: '6e', lonLat: [2.3372, 48.8484], roleFr: '348 sénateurs, navette parlementaire et contre-pouvoir territorial.', category: 'parliament' },
  { id: 'bercy', name: 'Ministère de Bercy', shortName: 'Bercy', arrondissement: '12e', lonLat: [2.3761, 48.8396], roleFr: 'Budget, impôts, dette publique, spread OAT et règle des 3 % UE.', category: 'ministry' },
  { id: 'beauvau', name: 'Place Beauvau (Intérieur)', shortName: 'Beauvau', arrondissement: '8e', lonLat: [2.3167, 48.8722], roleFr: 'Sécurité, maintien de l’ordre, préfets et organisation électorale.', category: 'ministry' },
  { id: 'quai_dorsay', name: "Quai d'Orsay", shortName: "Quai d'Orsay", arrondissement: '7e', lonLat: [2.316, 48.8628], roleFr: 'Diplomatie, sommets UE/ONU et gestion des crises mondiales.', category: 'ministry' },
  { id: 'balard_brienne', name: 'Hôtel de Brienne / Armées', shortName: 'Armées', arrondissement: '7e', lonLat: [2.3188, 48.8594], roleFr: 'Défense nationale, dissuasion, Ukraine/OTAN et opérations extérieures.', category: 'ministry' },
  { id: 'conseil_constit', name: 'Conseil constitutionnel', shortName: 'Palais-Royal', arrondissement: '1er', lonLat: [2.337, 48.8634], roleFr: 'Validation des 500 parrainages, proclamation des élections et Art. 61.', category: 'parliament' },
  { id: 'maison_radio', name: 'Maison de la Radio', shortName: 'Radio', arrondissement: '16e', lonLat: [2.278, 48.8524], roleFr: 'Matinales radio pour imposer le tempo ou riposter aux rumeurs.', category: 'media' },
  { id: 'studios_tv', name: 'Studios TV / France TV', shortName: 'Studios TV', arrondissement: '15e', lonLat: [2.2718, 48.839], roleFr: 'JT de 20h, plateaux politiques et Débat d’entre-deux-tours.', category: 'media' },
  { id: 'republique_concorde', name: 'Place de la République', shortName: 'République', arrondissement: '3e/11e', lonLat: [2.3638, 48.8675], roleFr: 'Épicentre des manifestations nationales, grèves et Gilets Jaunes.', category: 'street' },
];

export const INITIAL_DIPLOMACY_DOSSIERS: readonly DiplomacyDossierState[] = [
  {
    id: 'ue_budget_mercosur',
    title: 'UE : Déficit 3 % & Accord Mercosur',
    zoneLabel: 'Union européenne (Bruxelles)',
    anchorLonLat: [4.3517, 50.8503],
    countryCodes: ['BEL', 'DEU', 'ITA', 'ESP', 'BRA'],
    tension: 62,
    status: 'tense',
    summaryFr:
      'Procédure de déficit excessif ouverte par Bruxelles et bras de fer agricole autour de la ratification du Mercosur.',
    pendingAction: true,
    lastUpdatedDay: 0,
  },
  {
    id: 'ukraine_defense_ue',
    title: 'Ukraine & Défense européenne',
    zoneLabel: 'Europe de l’Est / OTAN',
    anchorLonLat: [30.5234, 50.4501],
    countryCodes: ['UKR', 'POL', 'RUS', 'DEU'],
    tension: 82,
    status: 'war',
    summaryFr:
      'Soutien militaire, financement européen de la défense et crédibilité de la dissuasion nucléaire française.',
    pendingAction: true,
    lastUpdatedDay: 0,
  },
  {
    id: 'moyen_orient',
    title: 'Crise au Moyen-Orient & Sécurité maritime',
    zoneLabel: 'Levant & Mer Rouge',
    anchorLonLat: [35.2137, 31.7683],
    countryCodes: ['ISR', 'LBN', 'IRN', 'SAU', 'EGY'],
    tension: 78,
    status: 'crisis',
    summaryFr:
      'Tensions régionales, sécurité des routes maritimes et initiatives diplomatiques françaises au Conseil de sécurité.',
    pendingAction: true,
    lastUpdatedDay: 0,
  },
  {
    id: 'commerce_us_chine',
    title: 'Guerre commerciale États-Unis / Chine',
    zoneLabel: 'Atlantique & Pacifique',
    anchorLonLat: [-77.0369, 38.9072],
    countryCodes: ['USA', 'CHN'],
    tension: 58,
    status: 'tense',
    summaryFr:
      'Droits de douane américains, surcapacités industrielles chinoises et protection de l’industrie européenne.',
    pendingAction: false,
    lastUpdatedDay: 0,
  },
  {
    id: 'climat_cop',
    title: 'Diplomatie Climat & Sommets COP',
    zoneLabel: 'Nations unies / Climat',
    anchorLonLat: [6.1432, 46.2044],
    countryCodes: ['CHE', 'IND', 'BRA', 'CHN'],
    tension: 44,
    status: 'tense',
    summaryFr:
      'Financement de l’adaptation climatique, taxe carbone aux frontières et cohérence des engagements de Paris.',
    pendingAction: false,
    lastUpdatedDay: 0,
  },
  {
    id: 'energie_nucleaire',
    title: 'Souveraineté Énergétique & Nucléaire UE',
    zoneLabel: 'Marché européen de l’énergie',
    anchorLonLat: [13.405, 52.52],
    countryCodes: ['DEU', 'NOR', 'QAT', 'SWE'],
    tension: 48,
    status: 'tense',
    summaryFr:
      'Réforme du marché électrique européen, alliance du nucléaire civil et sécurisation des approvisionnements.',
    pendingAction: false,
    lastUpdatedDay: 0,
  },
  {
    id: 'afrique_sahel_maghreb',
    title: 'Afrique, Sahel & Partenariat Maghreb',
    zoneLabel: 'Sahel & Méditerranée',
    anchorLonLat: [3.0588, 36.7538],
    countryCodes: ['DZA', 'MAR', 'MLI', 'NER', 'SEN'],
    tension: 64,
    status: 'tense',
    summaryFr:
      'Refondation des relations bilatérales, gestion migratoire, coopération économique et sécurité régionale.',
    pendingAction: true,
    lastUpdatedDay: 0,
  },
  {
    id: 'indopacifique_outremer',
    title: 'Indo-Pacifique & Outre-mer stratégiques',
    zoneLabel: 'Océan Indien & Pacifique',
    anchorLonLat: [166.4416, -22.2758],
    countryCodes: ['AUS', 'JPN', 'IND', 'CHN'],
    tension: 46,
    status: 'stable',
    summaryFr:
      'Souveraineté maritime sur la 2e ZEE mondiale, stabilité en Nouvelle-Calédonie et partenariats indo-pacifiques.',
    pendingAction: false,
    lastUpdatedDay: 0,
  },
];
