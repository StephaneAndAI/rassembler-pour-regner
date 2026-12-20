import type { IdeologyVector, RivalCandidateState } from '../engine/types';

export interface CandidateTemplate {
  personId: string;
  basePoll: number; // Sums to 100.0
  compass: IdeologyVector;
  strongholdRegions: string[];
  debatingStyle: string;
  keyIssues: string[];
}

/**
 * 13 candidats présidentielle 2027 couvrant tout l'échiquier politique (LO -> Reconquête!).
 * Tous les noms sont résolus dynamiquement depuis src/data/personRegistry.ts.
 */
export const CANDIDATES_2027_TEMPLATES: readonly CandidateTemplate[] = [
  {
    personId: 'le_pen',
    basePoll: 32.5,
    compass: { economie: -15, social: 85, ecologie: -55, europe: -75, autorite: 85 },
    strongholdRegions: ['32', '93', '44', '76', '94'],
    debatingStyle: 'Populaire & offensive — attaque le pouvoir d’achat et la sécurité, vulnérable sur l’Europe et le chiffrage.',
    keyIssues: ['Contrôle migratoire', 'Baisse TVA carburants/énergie', 'Fermeté pénale', 'Renégociation UE'],
  },
  {
    personId: 'melenchon',
    basePoll: 18.5,
    compass: { economie: -85, social: -80, ecologie: 75, europe: -35, autorite: -70 },
    strongholdRegions: ['11', '01', '02', '03', '04'],
    debatingStyle: 'Tribuniste & rhétorique — redoutable en duel télévisé, clivant au second tour.',
    keyIssues: ['Retraite à 60 ans', 'SMIC à 1 600 € net', 'Blocage des prix', 'VIe République'],
  },
  {
    personId: 'lisnard',
    basePoll: 16.5,
    compass: { economie: 85, social: 55, ecologie: -25, europe: 20, autorite: 65 },
    strongholdRegions: ['93', '84', '52'],
    debatingStyle: 'Gestionnaire & doctrinal — ancrage de maire, anti-bureaucratie, attaquable sur les coupes sociales.',
    keyIssues: ['Baisse massive dépense publique', 'Liberté d’entreprendre', 'Autorité scolaire', 'Décentralisation'],
  },
  {
    personId: 'glucksmann',
    basePoll: 11.5,
    compass: { economie: -45, social: -65, ecologie: 60, europe: 85, autorite: -20 },
    strongholdRegions: ['53', '75', '76', '11'],
    debatingStyle: 'Didactique & européen — crédible sur l’Ukraine et la défense UE, fragile dans les zones rurales.',
    keyIssues: ['Défense européenne', 'Taxe superprofits/patrimoine', 'Réindustrialisation verte', 'Soutien Ukraine'],
  },
  {
    personId: 'philippe',
    basePoll: 8.5,
    compass: { economie: 45, social: 10, ecologie: 10, europe: 70, autorite: 35 },
    strongholdRegions: ['28', '52', '53', '11'],
    debatingStyle: 'Gravitas & institutionnel — posture d’ancien Premier ministre, fragilisé par le bilan retraites.',
    keyIssues: ['Redressement des comptes', 'Capitalisation retraite partielle', 'Régalien', 'Europe stratégique'],
  },
  {
    personId: 'zemmour',
    basePoll: 3.5,
    compass: { economie: 65, social: 95, ecologie: -75, europe: -80, autorite: 90 },
    strongholdRegions: ['93', '94'],
    debatingStyle: 'Polémiste & historique — offensif sur l’identité, plafond électoral bas au 2nd tour.',
    keyIssues: ['Immigration zéro', 'Dérégulation fiscale', 'École traditionnelle', 'Souveraineté'],
  },
  {
    personId: 'retailleau',
    basePoll: 3.5,
    compass: { economie: 55, social: 75, ecologie: -35, europe: 15, autorite: 85 },
    strongholdRegions: ['52', '84', '44'],
    debatingStyle: 'Ferme & classique — rigueur régalienne, serré entre droite libérale et droite nationale.',
    keyIssues: ['Lutte narcotrafic', 'Référendum immigration', 'Baisse charges', 'Nucléaire'],
  },
  {
    personId: 'attal',
    basePoll: 3.5,
    compass: { economie: 35, social: -15, ecologie: 20, europe: 85, autorite: 25 },
    strongholdRegions: ['11', '84'],
    debatingStyle: 'Vif & médiatique — répartie rapide en plateau, freiné par l’usure du bloc central.',
    keyIssues: ['Valeur travail', 'Autorité à l’école', 'Europe puissance', 'Transition nucléaire'],
  },
  {
    personId: 'villepin',
    basePoll: 2.0,
    compass: { economie: -15, social: -10, ecologie: 25, europe: 20, autorite: 10 },
    strongholdRegions: ['11', '01', '02'],
    debatingStyle: 'Lyrique & diplomatique — stature internationale gaulliste, faible maillage local.',
    keyIssues: ['Indépendance diplomatique', 'Réconciliation nationale', 'Justice sociale', 'Outre-mer'],
  },
  {
    personId: 'roussel',
    basePoll: 2.0,
    compass: { economie: -75, social: -20, ecologie: 15, europe: -45, autorite: -10 },
    strongholdRegions: ['32', '24'],
    debatingStyle: 'Chaleureux & populaire — parler vrai, défense de l’industrie et du nucléaire public.',
    keyIssues: ['Nucléaire public EDF', 'Hausse salaires', 'Souveraineté industrielle', 'Laïcité'],
  },
  {
    personId: 'dupont_aignan',
    basePoll: 1.8,
    compass: { economie: 10, social: 60, ecologie: -30, europe: -90, autorite: 65 },
    strongholdRegions: ['11', '27'],
    debatingStyle: 'Gaulliste souverainiste — attaque frontale de Bruxelles et défense des maires ruraux.',
    keyIssues: ['Primauté droit national', 'Protectionnisme', 'Services publics ruraux', 'Souveraineté énergie'],
  },
  {
    personId: 'poutou',
    basePoll: 1.0,
    compass: { economie: -95, social: -90, ecologie: 65, europe: -60, autorite: -95 },
    strongholdRegions: ['75', '32'],
    debatingStyle: 'Anti-système & direct — répliques cash contre les milliardaires et l’establishment.',
    keyIssues: ['Interdiction licenciements', 'Semaine 32h', 'Régularisation', 'Rupture anticapitaliste'],
  },
  {
    personId: 'arthaud',
    basePoll: 0.7,
    compass: { economie: -100, social: -70, ecologie: 20, europe: -65, autorite: -80 },
    strongholdRegions: ['32', '44'],
    debatingStyle: 'Doctrinale & ouvrière — indexation des salaires et contrôle ouvrier.',
    keyIssues: ['Indexation salaires/prix', 'Contrôle ouvrier', 'Anti-guerres'],
  },
];

export function createInitialRivals(): RivalCandidateState[] {
  // Normalize baseline polls cleanly to 100%
  const rawTotal = CANDIDATES_2027_TEMPLATES.reduce((s, c) => s + c.basePoll, 0);
  return CANDIDATES_2027_TEMPLATES.map((tpl) => {
    const normalized = Number(((tpl.basePoll / rawTotal) * 100).toFixed(1));
    return {
      personId: tpl.personId,
      active: true,
      compass: { ...tpl.compass },
      basePoll: normalized,
      currentPoll: normalized,
      momentum: 0,
      strongholdRegions: [...tpl.strongholdRegions],
      debatingStyle: tpl.debatingStyle,
      keyIssues: [...tpl.keyIssues],
      parrainagesSecured: normalized >= 2.0,
    };
  });
}
