import type { IdeologyVector, MetricDelta, PolicyDomainId } from '../types';
import type { NormalizedClause } from './normalize';

const INCREASE_VERBS = new Set([
  'augmenter',
  'hausse',
  'hausser',
  'creer',
  'instaurer',
  'retablir',
  'renforcer',
  'developper',
  'relancer',
  'financer',
  'investir',
  'construire',
  'soutenir',
  'defendre',
  'ouvrir',
  'taxer',
  'imposer',
  'recruter',
  'revaloriser',
  'maintenir',
  'proteger',
]);

const DECREASE_VERBS = new Set([
  'baisser',
  'diminuer',
  'reduire',
  'alleger',
  'couper',
  'supprimer',
  'abolir',
  'abroger',
  'interdire',
  'fermer',
  'quitter',
  'stopper',
  'arreter',
  'geler',
  'refuser',
  'rejeter',
  'contre',
  'privatiser',
  'detruire',
]);

const NEGATION_MARKERS = new Set(['pas', 'plus', 'jamais', 'aucun', 'aucune', 'rien', 'ni', 'sans', 'non']);

const ABSOLUTIST_MODIFIERS = [
  'immediatement',
  'totalement',
  'de force',
  'tous les',
  'toutes les',
  'demain',
  'integralement',
  'absolument',
  'par decret',
];

export function hasNegationBeforeIndex(tokens: string[], targetIndex: number): boolean {
  const start = Math.max(0, targetIndex - 5);
  const windowTokens = tokens.slice(start, Math.min(tokens.length, targetIndex + 2));
  const joined = windowTokens.join(' ');
  if (
    joined.includes('hors de question') ||
    joined.includes('pas de') ||
    joined.includes('plus de') ||
    joined.includes('refuse de') ||
    joined.includes('refuser de') ||
    joined.includes('sans ')
  ) {
    return true;
  }
  const hasNe = windowTokens.some((t) => t === 'ne' || t === 'n');
  const hasNegWord = windowTokens.some((t) => NEGATION_MARKERS.has(t));
  return hasNegWord || (hasNe && windowTokens.length > 1);
}

export function detectActionOperator(tokens: string[], targetIndex: number): -1 | 0 | 1 {
  const start = Math.max(0, targetIndex - 4);
  for (let i = targetIndex; i >= start; i--) {
    const tok = tokens[i];
    if (DECREASE_VERBS.has(tok)) return -1;
    if (INCREASE_VERBS.has(tok)) return 1;
  }
  return 0;
}

export function detectAbsolutistBoost(clauseNormalized: string): number {
  let boost = 0;
  for (const mod of ABSOLUTIST_MODIFIERS) {
    if (clauseNormalized.includes(mod)) {
      boost += 18;
    }
  }
  return Math.min(35, boost);
}

export interface QuantifierAdjustment {
  domain: PolicyDomainId;
  summaryFr: string;
  compass: Partial<IdeologyVector>;
  effects: MetricDelta;
  giletsJaunesDelta: number;
  radicalityBoost: number;
  budgetIncoherence?: boolean;
  constitutionalRisk?: boolean;
}

export function extractQuantifiers(clause: NormalizedClause): QuantifierAdjustment[] {
  const adjustments: QuantifierAdjustment[] = [];
  const text = clause.normalized;

  // 1. Retraite à XX ans
  const retraiteMatch = text.match(/retraite[^0-9]{0,20}(\d{2})\s*ans/);
  if (retraiteMatch) {
    const age = Number(retraiteMatch[1]);
    if (age <= 60) {
      adjustments.push({
        domain: 'retraites_social',
        summaryFr: `Retraite à ${age} ans`,
        compass: { economie: -75, social: -35 },
        effects: { popularite: 8, tensionSociale: -8, financesPubliques: -9 },
        giletsJaunesDelta: -10,
        radicalityBoost: age < 58 ? 35 : 10,
      });
    } else if (age <= 63) {
      adjustments.push({
        domain: 'retraites_social',
        summaryFr: `Retraite à ${age} ans`,
        compass: { economie: -30 },
        effects: { popularite: 4, tensionSociale: -4, financesPubliques: -4 },
        giletsJaunesDelta: -4,
        radicalityBoost: 0,
      });
    } else if (age >= 65) {
      adjustments.push({
        domain: 'retraites_social',
        summaryFr: `Report de la retraite à ${age} ans`,
        compass: { economie: 65, europe: 20 },
        effects: { financesPubliques: 9, popularite: -10, tensionSociale: 16 },
        giletsJaunesDelta: 22,
        radicalityBoost: age >= 67 ? 35 : 15,
      });
    }
  }

  // 2. SMIC à XXXX euros
  const smicMatch = text.match(/smic[^0-9]{0,20}(\d{4})/);
  if (smicMatch) {
    const amount = Number(smicMatch[1]);
    if (amount >= 2200) {
      adjustments.push({
        domain: 'pouvoir_achat_travail',
        summaryFr: `SMIC choc à ${amount} €`,
        compass: { economie: -95, social: -40 },
        effects: { popularite: 7, economie: -10, financesPubliques: -12, credibilite: -10 },
        giletsJaunesDelta: -8,
        radicalityBoost: 60,
        budgetIncoherence: true,
      });
    } else if (amount >= 1550) {
      adjustments.push({
        domain: 'pouvoir_achat_travail',
        summaryFr: `SMIC porté à ${amount} €`,
        compass: { economie: -65, social: -30 },
        effects: { popularite: 7, tensionSociale: -6, financesPubliques: -5, economie: -1 },
        giletsJaunesDelta: -10,
        radicalityBoost: 10,
      });
    }
  }

  // 3. TVA à XX %
  const tvaMatch = text.match(/tva[^0-9]{0,20}(\d{1,2})\s*%/);
  if (tvaMatch) {
    const rate = Number(tvaMatch[1]);
    if (rate >= 24) {
      adjustments.push({
        domain: 'fiscalite',
        summaryFr: `Hausse choc de la TVA à ${rate} %`,
        compass: { economie: 20 },
        effects: { financesPubliques: 12, popularite: -16, tensionSociale: 24, economie: -6 },
        giletsJaunesDelta: 48,
        radicalityBoost: 60,
      });
    } else if (rate <= 15) {
      adjustments.push({
        domain: 'fiscalite',
        summaryFr: `Baisse forte de la TVA à ${rate} %`,
        compass: { economie: 25 },
        effects: { financesPubliques: -12, popularite: 9, tensionSociale: -8, economie: 4 },
        giletsJaunesDelta: -14,
        radicalityBoost: 25,
        budgetIncoherence: rate <= 10,
      });
    }
  }

  // 4. Impôt confiscatoire >= 80%
  const taxMatch = text.match(/impot[s]?[^0-9]{0,20}(\d{2,3})\s*%/);
  if (taxMatch) {
    const rate = Number(taxMatch[1]);
    if (rate >= 80) {
      adjustments.push({
        domain: 'fiscalite',
        summaryFr: `Taxation marginale extrême (${rate} %)`,
        compass: { economie: -95 },
        effects: { financesPubliques: 5, economie: -12, credibilite: -10 },
        giletsJaunesDelta: 10,
        radicalityBoost: 70,
        constitutionalRisk: true,
      });
    }
  }

  return adjustments;
}

/**
 * Prevents exploit strings like "baisser les impôts de 999%" from generating infinite stat deltas.
 */
export function clampEffectDelta(value: number, limit = 24): number {
  if (value === 0) return 0;
  return Math.round(Math.tanh(value / limit) * limit);
}
