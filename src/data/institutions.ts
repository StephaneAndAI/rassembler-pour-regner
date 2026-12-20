import type { ParliamentaryGroupState } from '../engine/types';

/**
 * Distribution exacte de la XVIIe législature (577 députés, aucune majorité absolue — seuil = 289).
 * Les 3 sièges vacants à fin 2026 sont intégrés aux Non-inscrits pour respecter le total légal de 577 sièges.
 */
export const XVII_ASSEMBLEE_GROUPS: readonly Omit<
  ParliamentaryGroupState,
  'relationWithPlayer' | 'coalitionPact'
>[] = [
  { id: 'lfi', name: 'La France insoumise – NFP', shortName: 'LFI', seats: 70, color: '#DC2626', compass: { economie: -85, social: -80, ecologie: 75, europe: -35, autorite: -70 } },
  { id: 'gdr', name: 'Gauche Démocrate et Républicaine', shortName: 'GDR', seats: 17, color: '#B91C1C', compass: { economie: -75, social: -30, ecologie: 20, europe: -45, autorite: -15 } },
  { id: 'eco', name: 'Écologiste et Social', shortName: 'ÉCO', seats: 39, color: '#10B981', compass: { economie: -55, social: -80, ecologie: 95, europe: 65, autorite: -45 } },
  { id: 'soc', name: 'Socialistes et apparentés', shortName: 'SOC', seats: 67, color: '#EC4899', compass: { economie: -45, social: -60, ecologie: 55, europe: 75, autorite: -15 } },
  { id: 'liot', name: 'Libertés, Indépendants, Outre-mer & Territoires', shortName: 'LIOT', seats: 24, color: '#14B8A6', compass: { economie: 5, social: 0, ecologie: 15, europe: 35, autorite: 5 } },
  { id: 'modem', name: 'Les Démocrates (MoDem)', shortName: 'MoDem', seats: 37, color: '#F97316', compass: { economie: 20, social: 5, ecologie: 20, europe: 85, autorite: 25 } },
  { id: 'epr', name: 'Ensemble pour la République', shortName: 'EPR', seats: 89, color: '#F59E0B', compass: { economie: 35, social: -10, ecologie: 20, europe: 85, autorite: 30 } },
  { id: 'hor', name: 'Horizons & Indépendants', shortName: 'HOR', seats: 35, color: '#0EA5E9', compass: { economie: 48, social: 15, ecologie: 10, europe: 70, autorite: 40 } },
  { id: 'dr', name: 'Droite Républicaine (LR)', shortName: 'DR', seats: 47, color: '#2563EB', compass: { economie: 60, social: 65, ecologie: -30, europe: 20, autorite: 75 } },
  { id: 'udr', name: 'Union des droites pour la République', shortName: 'UDR', seats: 17, color: '#1D4ED8', compass: { economie: 60, social: 85, ecologie: -50, europe: -45, autorite: 90 } },
  { id: 'rn', name: 'Rassemblement National', shortName: 'RN', seats: 120, color: '#1E3A8A', compass: { economie: -10, social: 85, ecologie: -55, europe: -75, autorite: 85 } },
  { id: 'ni', name: 'Non inscrits', shortName: 'NI', seats: 15, color: '#64748B', compass: { economie: 0, social: 10, ecologie: -10, europe: -20, autorite: 15 } },
];

export const SENAT_COMPOSITION = {
  totalSeats: 348,
  rightCenterMajoritySeats: 187, // LR 124 + UC 63
  leftSeats: 95, // SER 62 + CRCE-K 18 + GEST 15
  otherSeats: 66,
} as const;
