import type {
  AnalysisMode,
  AnalyzerGameContext,
  FreeTextAnalysisResult,
  IdeologyVector,
  MetricDelta,
  PolicyDomainId,
  PoliticalTextAnalyzer,
} from '../types';
import { SORTED_LEXICON_FRAMES } from './lexicon';
import { isWithinEditDistanceOne, segmentFrenchClauses } from './normalize';
import {
  clampEffectDelta,
  detectAbsolutistBoost,
  detectActionOperator,
  extractQuantifiers,
  hasNegationBeforeIndex,
} from './polarity';
import { detectCabinetWarnings } from './riskDetector';

function nowMs(): number {
  if (typeof globalThis.performance !== 'undefined' && typeof globalThis.performance.now === 'function') {
    return globalThis.performance.now();
  }
  return 0;
}

function clampCompass(n: number): number {
  return Math.max(-100, Math.min(100, Math.round(n)));
}

export function inferPoliticalLabelFr(compass: IdeologyVector): string {
  const { economie, social, ecologie, europe, autorite } = compass;
  if (economie <= -55 && ecologie >= 40) return 'Gauche sociale-écologiste';
  if (economie <= -55) return 'Gauche populaire et redistributive';
  if (economie <= -20 && europe >= 30) return 'Social-démocratie européenne';
  if (social >= 55 && europe <= -35) return 'Droite nationale souverainiste';
  if (economie >= 45 && social >= 35) return 'Droite libérale-conservatrice';
  if (economie >= 45 && autorite >= 40) return 'Droite régalienne et libérale';
  if (ecologie >= 50) return 'Écologisme républicain';
  if (europe <= -45) return 'Souverainisme transpartisan';
  if (Math.abs(economie) <= 30 && Math.abs(social) <= 30) return 'Centre réformateur';
  if (economie > 0) return 'Centre-droit pragmatique';
  return 'Centre-gauche humaniste';
}

function addDelta(target: MetricDelta, delta: MetricDelta, scale: number): void {
  const keys = Object.keys(delta) as Array<keyof MetricDelta>;
  for (const key of keys) {
    const val = delta[key];
    if (typeof val === 'number') {
      target[key] = (target[key] ?? 0) + val * scale;
    }
  }
}

export class LocalFrenchPoliticalAnalyzer implements PoliticalTextAnalyzer {
  analyze(
    rawText: string,
    mode: AnalysisMode,
    context: AnalyzerGameContext,
  ): FreeTextAnalysisResult {
    const start = nowMs();
    const trimmed = rawText.trim();
    const clauses = segmentFrenchClauses(trimmed);

    const domainAgg = new Map<
      PolicyDomainId,
      { score: number; polaritySum: number; count: number; matchedPhrases: Set<string> }
    >();
    const compassAcc: IdeologyVector = {
      economie: 0,
      social: 0,
      ecologie: 0,
      europe: 0,
      autorite: 0,
    };
    const statAcc: MetricDelta = {};
    const pillarsSet = new Set<string>();

    let radicalityScore = 0;
    let giletsJaunesRisk = 0;
    let hasConstitutionalRisk = false;
    let hasTaxCut = false;
    let hasSpendingHike = false;
    let hasBudgetIncoherenceFlag = false;
    let totalMatches = 0;

    for (const clause of clauses) {
      const clauseText = ` ${clause.tokens.join(' ')} `;
      const matchedRanges: Array<[number, number]> = [];
      const absBoost = detectAbsolutistBoost(clause.normalized);

      for (const frame of SORTED_LEXICON_FRAMES) {
        const needle = ` ${frame.phrase} `;
        let idx = clauseText.indexOf(needle);

        // Bounded typo recovery for single-word frames >= 6 chars if exact match absent
        if (idx === -1 && !frame.phrase.includes(' ') && frame.phrase.length >= 6) {
          const typoTokIdx = clause.tokens.findIndex((t) => isWithinEditDistanceOne(t, frame.phrase));
          if (typoTokIdx !== -1) {
            idx = clauseText.indexOf(` ${clause.tokens[typoTokIdx]} `);
          }
        }

        if (idx === -1) continue;

        const endIdx = idx + needle.length;
        const overlaps = matchedRanges.some(([s, e]) => idx < e - 1 && endIdx > s + 1);
        if (overlaps) continue;
        matchedRanges.push([idx, endIdx]);

        // Determine token index of match start for local negation/action window
        const prefix = clauseText.slice(0, idx).trim();
        const tokenIndex = prefix ? prefix.split(/\s+/).length : 0;

        const negated = hasNegationBeforeIndex(clause.tokens, tokenIndex);
        const actionOp = frame.includesAction ? 0 : detectActionOperator(clause.tokens, tokenIndex);

        let effectiveSign = frame.inherentPolarity as number;
        if (!frame.includesAction && actionOp !== 0) {
          effectiveSign = actionOp;
        }
        if (negated) {
          // Double negation ("ne pas supprimer l'ISF") flips back positively (0.75)
          effectiveSign = effectiveSign < 0 ? 0.75 : -0.85;
        }

        const scale = effectiveSign * clause.salienceMultiplier;
        totalMatches++;

        // Aggregate domain
        const existing = domainAgg.get(frame.domain) ?? {
          score: 0,
          polaritySum: 0,
          count: 0,
          matchedPhrases: new Set<string>(),
        };
        existing.score = Math.min(1, existing.score + 0.45 * clause.salienceMultiplier);
        existing.polaritySum += effectiveSign;
        existing.count += 1;
        existing.matchedPhrases.add(negated ? `non : ${frame.phrase}` : frame.phrase);
        domainAgg.set(frame.domain, existing);

        // Apply compass & effects
        const compassScale = frame.includesAction
          ? (negated ? -0.85 : 1) * clause.salienceMultiplier
          : scale;

        if (frame.compass.economie) compassAcc.economie += frame.compass.economie * compassScale;
        if (frame.compass.social) compassAcc.social += frame.compass.social * compassScale;
        if (frame.compass.ecologie) compassAcc.ecologie += frame.compass.ecologie * compassScale;
        if (frame.compass.europe) compassAcc.europe += frame.compass.europe * compassScale;
        if (frame.compass.autorite) compassAcc.autorite += frame.compass.autorite * compassScale;

        addDelta(statAcc, frame.effects, compassScale);

        if (frame.giletsJaunesDelta) {
          giletsJaunesRisk += frame.giletsJaunesDelta * compassScale;
        }
        if (!negated && frame.radicalityWeight) {
          radicalityScore = Math.max(radicalityScore, frame.radicalityWeight + absBoost);
        }
        if (!negated && frame.constitutionalRisk) {
          hasConstitutionalRisk = true;
        }
        if (!negated) {
          if (frame.budgetCost === 'tax_cut') hasTaxCut = true;
          if (frame.budgetCost === 'spending') hasSpendingHike = true;
        } else if (frame.budgetCost === 'revenue') {
          hasTaxCut = true;
        }

        const pillarLabel = negated ? `Opposition : ${frame.summaryFr}` : frame.summaryFr;
        pillarsSet.add(pillarLabel);
      }

      // Stage 3 Quantifiers
      const quantifiers = extractQuantifiers(clause);
      for (const q of quantifiers) {
        totalMatches++;
        const existing = domainAgg.get(q.domain) ?? {
          score: 0,
          polaritySum: 0,
          count: 0,
          matchedPhrases: new Set<string>(),
        };
        existing.score = Math.min(1, existing.score + 0.6);
        existing.polaritySum += 1;
        existing.count += 1;
        existing.matchedPhrases.add(q.summaryFr);
        domainAgg.set(q.domain, existing);

        if (q.compass.economie) compassAcc.economie += q.compass.economie;
        if (q.compass.social) compassAcc.social += q.compass.social;
        if (q.compass.ecologie) compassAcc.ecologie += q.compass.ecologie;
        if (q.compass.europe) compassAcc.europe += q.compass.europe;
        if (q.compass.autorite) compassAcc.autorite += q.compass.autorite;
        addDelta(statAcc, q.effects, 1);
        giletsJaunesRisk += q.giletsJaunesDelta;
        radicalityScore = Math.max(radicalityScore, q.radicalityBoost + absBoost);
        if (q.budgetIncoherence) hasBudgetIncoherenceFlag = true;
        if (q.constitutionalRisk) hasConstitutionalRisk = true;
        pillarsSet.add(q.summaryFr);
      }
    }

    const latencyMs = Number(Math.max(0.05, nowMs() - start).toFixed(2));

    // Stage 5: Gibberish / empty / off-topic protection -> ZERO state mutation
    if (trimmed.length < 4 || totalMatches === 0) {
      return {
        rawText,
        mode,
        confidence: 0,
        needsClarification: true,
        clarificationPromptFr:
          'Votre cabinet n’a pas identifié d’axe politique clair dans cette formulation. Précisez par exemple une mesure sur les impôts, le SMIC, les retraites, l’hôpital, la sécurité, le nucléaire, l’écologie ou l’Europe.',
        detectedDomains: [],
        inferredLabelFr: 'Orientation indéterminée',
        extractedPillarsFr: [],
        compassDelta: { economie: 0, social: 0, ecologie: 0, europe: 0, autorite: 0 },
        radicalityScore: 0,
        requiresConfirmation: false,
        cabinetWarnings: [],
        statEffects: {},
        giletsJaunesRisk: 0,
        triggeredEventIds: [],
        pressHeadlineFr: 'Flou artistique au sommet : la presse attend des propositions concrètes.',
        latencyMs,
        engineUsed: 'local-fr-v1',
      };
    }

    const detectedDomains = Array.from(domainAgg.entries())
      .map(([domain, data]) => ({
        domain,
        score: Number(Math.min(1, data.score).toFixed(2)),
        polarity: Number(Math.max(-1, Math.min(1, data.polaritySum / Math.max(1, data.count))).toFixed(2)),
        matchedPhrases: Array.from(data.matchedPhrases),
      }))
      .sort((a, b) => b.score - a.score);

    const compassDelta: IdeologyVector = {
      economie: clampCompass(compassAcc.economie),
      social: clampCompass(compassAcc.social),
      ecologie: clampCompass(compassAcc.ecologie),
      europe: clampCompass(compassAcc.europe),
      autorite: clampCompass(compassAcc.autorite),
    };

    const clampedEffects: MetricDelta = {};
    for (const key of Object.keys(statAcc) as Array<keyof MetricDelta>) {
      const v = statAcc[key];
      if (typeof v === 'number' && Math.abs(v) >= 0.5) {
        clampedEffects[key] = clampEffectDelta(v, 22);
      }
    }

    const clampedGilets = Math.max(0, Math.min(100, Math.round(giletsJaunesRisk)));
    const clampedRadicality = Math.max(0, Math.min(100, Math.round(radicalityScore)));

    const cabinetWarnings = detectCabinetWarnings({
      domains: detectedDomains,
      compassDelta,
      radicalityScore: clampedRadicality,
      hasConstitutionalRisk,
      hasTaxCut,
      hasSpendingHike,
      hasBudgetIncoherenceFlag,
      giletsJaunesRisk: clampedGilets,
      context,
    });

    const requiresConfirmation =
      clampedRadicality >= 65 ||
      cabinetWarnings.some((w) => w.severity === 'critical') ||
      clampedGilets >= 30;

    const triggeredEventIds: string[] = [];
    if (clampedGilets >= 28) triggeredEventIds.push('gilets_jaunes_alert');
    if (hasConstitutionalRisk) triggeredEventIds.push('conseil_constit_warning');
    if (hasTaxCut && hasSpendingHike) triggeredEventIds.push('eu_excessive_deficit_warning');

    const extractedPillarsFr = Array.from(pillarsSet).slice(0, 6);
    const inferredLabelFr = inferPoliticalLabelFr(compassDelta);
    const leadPillar = extractedPillarsFr[0] ?? inferredLabelFr;
    const pressHeadlineFr =
      clampedRadicality >= 65
        ? `Coup de tonnerre politique : « ${leadPillar} » enflamme Paris et affole les cabinets !`
        : clampedGilets >= 28
          ? `Colère fiscale : « ${leadPillar} » réveille déjà les ronds-points !`
          : `Cap assumé sur « ${leadPillar} » : ${inferredLabelFr} à l’offensive.`;

    const confidence = Number(Math.min(0.98, 0.45 + totalMatches * 0.14).toFixed(2));

    return {
      rawText,
      mode,
      confidence,
      needsClarification: false,
      detectedDomains,
      inferredLabelFr,
      extractedPillarsFr,
      compassDelta,
      radicalityScore: clampedRadicality,
      requiresConfirmation,
      cabinetWarnings,
      statEffects: clampedEffects,
      giletsJaunesRisk: clampedGilets,
      triggeredEventIds,
      pressHeadlineFr,
      latencyMs,
      engineUsed: 'local-fr-v1',
    };
  }
}

export const localFrenchAnalyzer = new LocalFrenchPoliticalAnalyzer();
