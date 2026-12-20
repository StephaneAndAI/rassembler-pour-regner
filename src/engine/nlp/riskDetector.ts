import type {
  AnalyzerGameContext,
  CabinetWarning,
  IdeologyVector,
  PolicyDomainId,
} from '../types';
import { resolvePerson } from '../../data/personRegistry';
import { compassDistance } from '../../data/cabinetPool';

export interface RiskDetectionInput {
  domains: Array<{ domain: PolicyDomainId; polarity: number; score: number }>;
  compassDelta: IdeologyVector;
  radicalityScore: number;
  hasConstitutionalRisk: boolean;
  hasTaxCut: boolean;
  hasSpendingHike: boolean;
  hasBudgetIncoherenceFlag: boolean;
  giletsJaunesRisk: number;
  context: AnalyzerGameContext;
}

export function detectCabinetWarnings(input: RiskDetectionInput): CabinetWarning[] {
  const warnings: CabinetWarning[] = [];
  const mode = input.context.personNameMode ?? 'real';
  const pmResolved = input.context.pmPersonId
    ? resolvePerson(input.context.pmPersonId, mode)
    : null;
  const pmName = pmResolved ? pmResolved.displayName : 'Votre Directeur de cabinet';

  // 1. RADICALITY
  if (input.radicalityScore >= 65) {
    warnings.push({
      id: 'warn_radicality',
      speakerRole: 'CHEF_CABINET',
      speakerName: pmResolved ? `Cabinet (${pmName})` : 'Chef de cabinet',
      category: 'RADICALITY',
      severity: 'critical',
      messageFr:
        'Êtes-vous bien sûr de cette orientation ? Elle est jugée hautement radicale et risque de déclencher une onde de choc médiatique, financière et sociale immédiate.',
      resignationRiskPct: Math.min(75, Math.round(input.radicalityScore * 0.7)),
      censureRiskDeltaPct: Math.min(60, Math.round(input.radicalityScore * 0.55)),
    });
  }

  // 2. PROMISE_CONTRADICTION (during campaign/presidency if contradicting initial program)
  if (input.context.promises && input.context.promises.length > 0) {
    for (const det of input.domains) {
      const matchingPromise = input.context.promises.find(
        (p) => p.domain === det.domain && p.status !== 'broken',
      );
      if (matchingPromise && matchingPromise.polarity * det.polarity < -0.25) {
        warnings.push({
          id: `warn_promise_${det.domain}`,
          speakerRole: 'CHEF_CABINET',
          speakerName: 'Conseiller stratégique',
          category: 'PROMISE_CONTRADICTION',
          severity: 'critical',
          messageFr: `Attention : cette décision contredit directement votre engagement initial (« ${matchingPromise.summaryFr} »). L’opposition et Le Volatile Déchaîné vont dénoncer une trahison de programme.`,
          resignationRiskPct: 20,
          censureRiskDeltaPct: 18,
        });
        break;
      }
    }
  }

  // 3. BUDGET_INCOHERENCE (tax cut + big spending hike simultaneously OR high deficit)
  if (
    input.hasBudgetIncoherenceFlag ||
    (input.hasTaxCut && input.hasSpendingHike) ||
    (input.context.deficitPctGdp !== undefined &&
      input.context.deficitPctGdp <= -6.2 &&
      (input.hasTaxCut || input.hasSpendingHike))
  ) {
    const bercyMember = input.context.cabinetMembers?.find((m) => m.poleId === 'bercy');
    const bercyName = bercyMember
      ? resolvePerson(bercyMember.personId, mode).displayName
      : 'Conseiller Bercy';
    warnings.push({
      id: 'warn_budget',
      speakerRole: 'BERCY',
      speakerName: `${bercyName} (Bercy)`,
      category: 'BUDGET_INCOHERENCE',
      severity: input.hasBudgetIncoherenceFlag ? 'critical' : 'warning',
      messageFr:
        'Alerte Bercy : baisser les recettes tout en creusant les dépenses va faire flamber le déficit au-delà des règles européennes et tendre les taux d’emprunt OAT.',
      resignationRiskPct: 30,
      censureRiskDeltaPct: 15,
    });
  }

  // 4. CONSTITUTIONAL_RISK
  if (input.hasConstitutionalRisk) {
    warnings.push({
      id: 'warn_constitution',
      speakerRole: 'JUSTICE',
      speakerName: 'Secrétariat général du Gouvernement',
      category: 'CONSTITUTIONAL_RISK',
      severity: 'critical',
      messageFr:
        'Alerte juridique : cette mesure s’expose à une censure quasi certaine du Conseil constitutionnel (Art. 61) ou à une rupture des traités européens.',
      resignationRiskPct: 45,
      censureRiskDeltaPct: 40,
    });
  }

  // 5. CABINET_RED_LINE (active PM or Ministers whose red-line domain or compass clashes)
  if (input.context.cabinetMembers && input.context.cabinetMembers.length > 0) {
    for (const member of input.context.cabinetMembers) {
      const hitRedLine = input.domains.some((d) => member.redLineDomains.includes(d.domain));
      const dist = compassDistance(member.compass, input.compassDelta);
      if (hitRedLine && dist > 0.42) {
        const person = resolvePerson(member.personId, mode);
        warnings.push({
          id: `warn_redline_${member.poleId}`,
          speakerRole: member.poleId === 'pm' ? 'PM' : member.poleId === 'bercy' ? 'BERCY' : member.poleId === 'beauvau' ? 'INTERIEUR' : 'QUAI_DORSAY',
          speakerName: `${person.displayName} (${member.poleId === 'pm' ? 'Matignon' : member.poleId})`,
          category: 'CABINET_RED_LINE',
          severity: member.poleId === 'pm' ? 'critical' : 'warning',
          messageFr: `${person.displayName} franchit sa ligne rouge politique sur ce dossier et menace de démissionner si vous maintenez cet ordre !`,
          resignationRiskPct: member.poleId === 'pm' ? 68 : 52,
          censureRiskDeltaPct: member.poleId === 'pm' ? 35 : 15,
        });
        break;
      }
    }
  }

  // Extra Gilets Jaunes explicit warning if tax hike spikes social unrest
  if (input.giletsJaunesRisk >= 28 && !warnings.some((w) => w.category === 'RADICALITY')) {
    warnings.push({
      id: 'warn_gilets_jaunes',
      speakerRole: 'INTERIEUR',
      speakerName: 'Renseignement territorial (Beauvau)',
      category: 'RADICALITY',
      severity: 'warning',
      messageFr:
        'Alerte Beauvau : cette hausse fiscale va déclencher des manifestations nationales à tous les échelons et fait planer un risque majeur de retour des Gilets Jaunes sur les ronds-points.',
      resignationRiskPct: 15,
      censureRiskDeltaPct: 25,
    });
  }

  return warnings;
}
