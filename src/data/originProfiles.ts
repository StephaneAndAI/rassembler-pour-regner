import type { OriginProfileId } from '../engine/types';

export interface OriginProfileMeta {
  id: OriginProfileId;
  label: string;
  tagline: string;
  bonusFr: string;
  malusFr: string;
  parrainagesBonus: number;
  departmentsBonus: number;
  notorieteDelta: number;
  fondsDelta: number;
  credibiliteDelta: number;
  populariteDelta: number;
}

export const ORIGIN_PROFILES: readonly OriginProfileMeta[] = [
  {
    id: 'maire_terrain',
    label: 'Maire de terrain',
    tagline: 'Élu local enraciné, respecté par l’Association des Maires de France.',
    bonusFr: '+95 parrainages initiaux, +8 départements, +4 popularité',
    malusFr: '-4 notoriété médiatique nationale, -120 k€ de trésorerie',
    parrainagesBonus: 95,
    departmentsBonus: 8,
    notorieteDelta: -4,
    fondsDelta: -120,
    credibiliteDelta: 5,
    populariteDelta: 4,
  },
  {
    id: 'ex_ministre',
    label: 'Ex-ministre',
    tagline: 'Connaît les couloirs de Bercy, Matignon et Bruxelles par cœur.',
    bonusFr: '+10 crédibilité institutionnelle, +180 k€ fonds, +40 parrainages',
    malusFr: '-5 popularité initiale (étiquette « système »)',
    parrainagesBonus: 40,
    departmentsBonus: 4,
    notorieteDelta: 6,
    fondsDelta: 180,
    credibiliteDelta: 10,
    populariteDelta: -5,
  },
  {
    id: 'outsider_mediatique',
    label: 'Outsider médiatique',
    tagline: 'Visage omniprésent sur les plateaux TV et les réseaux sociaux.',
    bonusFr: '+14 notoriété initiale, +6 popularité',
    malusFr: '-35 parrainages initiaux (maires méfiants), -5 crédibilité',
    parrainagesBonus: -35,
    departmentsBonus: -2,
    notorieteDelta: 14,
    fondsDelta: 60,
    credibiliteDelta: -5,
    populariteDelta: 6,
  },
  {
    id: 'entrepreneur_syndicaliste',
    label: 'Chef d’entreprise / Syndicaliste',
    tagline: 'Issu de la société civile, fort ancrage économique ou social.',
    bonusFr: '+260 k€ fonds de campagne, +5 crédibilité économique/sociale',
    malusFr: '-20 parrainages initiaux, -2 notoriété nationale',
    parrainagesBonus: -20,
    departmentsBonus: 0,
    notorieteDelta: -2,
    fondsDelta: 260,
    credibiliteDelta: 5,
    populariteDelta: 2,
  },
];

export interface QuickStartPreset {
  id: string;
  label: string;
  candidateName: string;
  partyName: string;
  slogan: string;
  accentColor: string;
  originProfile: OriginProfileId;
  programText: string;
}

export const QUICK_START_PRESETS: readonly QuickStartPreset[] = [
  {
    id: 'social_ecolo',
    label: 'Gauche Sociale & Écologique',
    candidateName: 'Camille Laurent',
    partyName: 'Front Républicain du Vivant',
    slogan: 'Protéger le travail, réparer le climat',
    accentColor: '#10B981',
    originProfile: 'maire_terrain',
    programText:
      "Je veux rétablir l'ISF, taxer les superprofits, augmenter le SMIC à 1600 euros et ramener la retraite à 60 ans, tout en finançant l'hôpital public et une planification écologique ambitieuse sans augmenter la TVA des ménages.",
  },
  {
    id: 'centre_reformateur',
    label: 'Centre Réformateur & Européen',
    candidateName: 'Alexandre Mercier',
    partyName: 'Cap République 2027',
    slogan: 'Réformer sans fracturer',
    accentColor: '#38BDF8',
    originProfile: 'ex_ministre',
    programText:
      "Je veux réduire la dette et maîtriser la dépense publique, baisser les charges des entreprises, relancer le nucléaire avec de nouveaux EPR, renforcer la défense européenne et soutenir l'Ukraine tout en modernisant l'école et l'hôpital public.",
  },
  {
    id: 'droite_liberale',
    label: 'Droite Libérale & Régalienne',
    candidateName: 'Henriette Valois',
    partyName: 'Ordre & Liberté',
    slogan: 'Libérer le pays, restaurer l’autorité',
    accentColor: '#3B82F6',
    originProfile: 'entrepreneur_syndicaliste',
    programText:
      "Je veux baisser massivement les impôts et simplifier les normes pour les PME, couper la dépense publique, instaurer des peines planchers contre le narcotrafic, recruter des policiers, fermer les frontières aux flux irréguliers et relancer le nucléaire.",
  },
  {
    id: 'souverainiste_populaire',
    label: 'Souverainisme Populaire',
    candidateName: 'Maxime Delacroix',
    partyName: 'Sursaut National',
    slogan: 'La France maîtresse de son destin',
    accentColor: '#F59E0B',
    originProfile: 'outsider_mediatique',
    programText:
      "Je veux défendre la primauté du droit national, refuser le Mercosur, protéger nos agriculteurs, baisser la TVA sur les carburants et l'énergie, restaurer l'autorité régalienne et rendre du pouvoir aux maires sans augmenter les impôts.",
  },
];
