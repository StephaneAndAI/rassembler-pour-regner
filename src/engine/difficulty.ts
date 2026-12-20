import type { DifficultyConfig, DifficultyLevel } from './types';
import { nextChance, nextInt, type PrngResult } from './prng';

export const DIFFICULTY_CONFIGS: Record<DifficultyLevel, DifficultyConfig> = {
  facile: {
    id: 'facile',
    label: 'Facile',
    subtitle: 'Notoriété aidée, aperçu chiffré exact des effets, réseau de maires généreux, 0 % pandémie.',
    pollBaselineBonus: 6,
    startingNotoriete: 38,
    choiceImpactVisibility: 'exact',
    startingParrainages: 240,
    startingDepartments: 18,
    parrainageEliminatory: false,
    parrainageGainMultiplier: 1.5,
    pandemicEligible: false,
    pandemicProbability: 0,
    crisisFrequencyMultiplier: 0.75,
    crisisSeverityMultiplier: 0.75,
    parliamentHostilityBonus: -12,
    pmLoyaltyDecayMultiplier: 0.7,
    rumorTtlMultiplier: 1.4,
  },
  moyen: {
    id: 'moyen',
    label: 'Moyen',
    subtitle: 'Équilibre réaliste, tendances +/- affichées, 500 parrainages requis, 0 % pandémie.',
    pollBaselineBonus: 2,
    startingNotoriete: 22,
    choiceImpactVisibility: 'qualitative',
    startingParrainages: 110,
    startingDepartments: 10,
    parrainageEliminatory: true,
    parrainageGainMultiplier: 1.1,
    pandemicEligible: false,
    pandemicProbability: 0,
    crisisFrequencyMultiplier: 1.0,
    crisisSeverityMultiplier: 1.0,
    parliamentHostilityBonus: 0,
    pmLoyaltyDecayMultiplier: 1.0,
    rumorTtlMultiplier: 1.0,
  },
  difficile: {
    id: 'difficile',
    label: 'Difficile',
    subtitle: 'Indices qualitatifs du Cabinet, Parlement coriace, pandémie extrême possible (~1 chance sur 5).',
    pollBaselineBonus: -1,
    startingNotoriete: 12,
    choiceImpactVisibility: 'risk_only',
    startingParrainages: 45,
    startingDepartments: 5,
    parrainageEliminatory: true,
    parrainageGainMultiplier: 0.9,
    pandemicEligible: true,
    pandemicProbability: 0.2,
    crisisFrequencyMultiplier: 1.25,
    crisisSeverityMultiplier: 1.25,
    parliamentHostilityBonus: 12,
    pmLoyaltyDecayMultiplier: 1.25,
    rumorTtlMultiplier: 0.85,
  },
  extreme: {
    id: 'extreme',
    label: 'Extrême',
    subtitle: 'Effets masqués, outsider à 2 %, Assemblée hostile, crises amplifiées & pandémie (~1/5).',
    pollBaselineBonus: -4,
    startingNotoriete: 6,
    choiceImpactVisibility: 'hidden',
    startingParrainages: 15,
    startingDepartments: 2,
    parrainageEliminatory: true,
    parrainageGainMultiplier: 0.75,
    pandemicEligible: true,
    pandemicProbability: 0.2,
    crisisFrequencyMultiplier: 1.55,
    crisisSeverityMultiplier: 1.5,
    parliamentHostilityBonus: 24,
    pmLoyaltyDecayMultiplier: 1.5,
    rumorTtlMultiplier: 0.7,
  },
};

export const DIFFICULTY_LIST: readonly DifficultyConfig[] = [
  DIFFICULTY_CONFIGS.facile,
  DIFFICULTY_CONFIGS.moyen,
  DIFFICULTY_CONFIGS.difficile,
  DIFFICULTY_CONFIGS.extreme,
];

export function getDifficultyConfig(level: DifficultyLevel): DifficultyConfig {
  return DIFFICULTY_CONFIGS[level];
}

/**
 * Hard F-07 gate: strictly false in 'facile' and 'moyen', strictly true in 'difficile' and 'extreme'.
 */
export function isPandemicEligible(level: DifficultyLevel): boolean {
  const cfg = DIFFICULTY_CONFIGS[level];
  return cfg.pandemicEligible && cfg.pandemicProbability > 0;
}

/**
 * Rolls once at game initialization whether a severe pandemic is scheduled during the run.
 * HARD INVARIANT (F-07):
 * - 'facile' & 'moyen': ALWAYS returns null (0/1000).
 * - 'difficile' & 'extreme': ~20% (1/5) chance, scheduled deterministically in [220, 1550].
 */
export function rollPandemicSchedule(
  level: DifficultyLevel,
  prngState: number,
): PrngResult<number | null> {
  const cfg = DIFFICULTY_CONFIGS[level];
  if (!cfg.pandemicEligible || cfg.pandemicProbability <= 0) {
    return { value: null, nextState: prngState };
  }
  const roll = nextChance(prngState, cfg.pandemicProbability);
  if (!roll.value) {
    return { value: null, nextState: roll.nextState };
  }
  const dayPick = nextInt(roll.nextState, 220, 1550);
  return { value: dayPick.value, nextState: dayPick.nextState };
}
