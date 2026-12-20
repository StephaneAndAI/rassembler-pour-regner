import type {
  GameAction,
  GameState,
  LawProposal,
  PendingDecision,
  SimulationPhaseModule,
} from './types';
import {
  ABSOLUTE_MAJORITY,
  DISSOLUTION_COOLDOWN_DAYS,
  QUINQUENNAT_END_DATE,
} from './constants';
import { getDifficultyConfig } from './difficulty';
import { applyMetricDelta, clamp } from './runtime';
import { CABINET_POOL, compassDistance } from '../data/cabinetPool';
import { resolvePerson } from '../data/personRegistry';
import { localFrenchAnalyzer } from './nlp/analyzer';
import { spawnCrisis } from './crises';

export const LAWS_CATALOG: readonly Omit<LawProposal, 'status' | 'submittedDay'>[] = [
  {
    id: 'law_plf_budget',
    title: 'Projet de Loi de Finances (PLF)',
    summaryFr: 'Budget annuel de l’État : trajectoire fiscale et crédits ministériels.',
    domain: 'finances_publiques',
    source: 'catalog',
    compassImpact: { economie: 10 },
    effects: { financesPubliques: 6, credibilite: 4, tensionSociale: 3 },
    isBudgetLaw: true,
    constitutionalRisk: 10,
  },
  {
    id: 'law_pouvoir_achat',
    title: 'Loi Pouvoir d’achat & Salaires',
    summaryFr: 'Prime défiscalisée, indexation partielle et soutien aux classes moyennes.',
    domain: 'pouvoir_achat_travail',
    source: 'catalog',
    compassImpact: { economie: -25 },
    effects: { popularite: 6, tensionSociale: -7, financesPubliques: -5 },
    isBudgetLaw: false,
    constitutionalRisk: 8,
  },
  {
    id: 'law_hopital_urgence',
    title: 'Loi Plan Hôpital & Déserts médicaux',
    summaryFr: 'Ouverture de lits, revalorisation des soignants et régulation territoriale.',
    domain: 'sante_hopital',
    source: 'catalog',
    compassImpact: { economie: -20, social: -15 },
    effects: { santePublique: 9, popularite: 5, financesPubliques: -4 },
    isBudgetLaw: false,
    constitutionalRisk: 12,
  },
  {
    id: 'law_securite_narcotrafic',
    title: 'Loi Sécurité & Lutte anti-narcotrafic',
    summaryFr: 'Parquet spécialisé, renforcement police-justice et fermeté pénale.',
    domain: 'securite_justice',
    source: 'catalog',
    compassImpact: { autorite: 35, social: 20 },
    effects: { securite: 8, popularite: 4, tensionSociale: 2 },
    isBudgetLaw: false,
    constitutionalRisk: 22,
  },
  {
    id: 'law_nucleaire_climat',
    title: 'Loi Programmation Énergie & Climat (EPR2)',
    summaryFr: 'Financement de nouveaux réacteurs nucléaires et adaptation sécheresse/inondations.',
    domain: 'energie_nucleaire',
    source: 'catalog',
    compassImpact: { ecologie: 25, economie: 10 },
    effects: { ecologie: 7, economie: 4, financesPubliques: -4 },
    isBudgetLaw: false,
    constitutionalRisk: 10,
  },
  {
    id: 'law_reforme_retraites',
    title: 'Loi Réforme des Retraites',
    summaryFr: 'Rééquilibrage du système par répartition et pénibilité.',
    domain: 'retraites_social',
    source: 'catalog',
    compassImpact: { economie: 20 },
    effects: { financesPubliques: 7, popularite: -6, tensionSociale: 11 },
    isBudgetLaw: false,
    constitutionalRisk: 15,
  },
];

export function computeMajoritySeats(state: GameState): number {
  return state.presidency.assembleeGroups
    .filter((g) => g.coalitionPact === 'coalition' || g.coalitionPact === 'non_censure')
    .reduce((sum, g) => sum + g.seats, 0);
}

export function computeLawVoteForecast(state: GameState, _law: LawProposal): {
  votesFor: number;
  votesAgainst: number;
} {
  const diff = getDifficultyConfig(state.difficulty);
  let votesFor = 0;
  let votesAgainst = 0;

  for (const g of state.presidency.assembleeGroups) {
    const pactBonus = g.coalitionPact === 'coalition' ? 35 : g.coalitionPact === 'non_censure' ? 15 : -10;
    const score = g.relationWithPlayer + pactBonus - diff.parliamentHostilityBonus + (state.indicators.popularite - 45) * 0.4;
    if (score >= 5) {
      votesFor += g.seats;
    } else {
      votesAgainst += g.seats;
    }
  }
  return { votesFor, votesAgainst };
}

function triggerMotionDeCensure(state: GameState, used493: boolean): GameState {
  const diff = getDifficultyConfig(state.difficulty);
  const pm = state.presidency.cabinet.pm;
  let censureVotes = 0;

  for (const g of state.presidency.assembleeGroups) {
    if (g.coalitionPact === 'coalition') continue;
    const dist = compassDistance(pm.compass, g.compass);
    const hostility =
      dist * 60 +
      (used493 ? 28 : 10) +
      diff.parliamentHostilityBonus -
      (g.coalitionPact === 'non_censure' ? 30 : 0) -
      (state.indicators.popularite - 45) * 0.35;
    if (hostility >= 42) {
      censureVotes += g.seats;
    }
  }

  if (censureVotes >= ABSOLUTE_MAJORITY) {
    const pmName = resolvePerson(pm.personId, 'real').displayName;
    const censureModal: PendingDecision = {
      id: `dec-censure-art50-${state.day}`,
      mode: 'consequence',
      title: `Motion de censure adoptée (${censureVotes}/577 voix) — Art. 50`,
      subtitleFr: 'Réponse en conséquence — Démission obligatoire du Premier ministre',
      bodyFr: `L’Assemblée nationale a renversé le gouvernement de ${pmName} par ${censureVotes} voix contre votre politique. En vertu de l’article 50 de la Constitution, vous devez accepter sa démission et nommer un nouveau Premier ministre.`,
      speakerFr: 'Présidence de l’Assemblée nationale',
      scale: 'paris' as const,
      targetCode: 'assemblee',
      isBlocking: true,
      createdDay: state.day,
      choices: [
        {
          id: 'accept_art50',
          labelFr: 'Accepter la démission du Premier ministre (Art. 50)',
          descriptionFr: 'Obligation constitutionnelle immédiate.',
          deltas: { credibilite: -5, popularite: -4, tensionSociale: 4 },
          specialEffect: 'accept_pm_resignation',
        },
      ],
    };

    return {
      ...state,
      speed: 0,
      pausedReason: `Motion de censure votée (${censureVotes} voix) !`,
      presidency: {
        ...state.presidency,
        censureMotionsLost: state.presidency.censureMotionsLost + 1,
        pmResignationsCount: state.presidency.pmResignationsCount + 1,
      },
      pendingDecisions: [censureModal, ...state.pendingDecisions],
      lastAudioCue: 'censure' as const,
    };
  }

  return {
    ...state,
    presidency: {
      ...state.presidency,
      censureMotionsSurvived: state.presidency.censureMotionsSurvived + 1,
    },
    newsFeed: [
      {
        id: `news-censure-fail-${state.day}`,
        day: state.day,
        date: state.currentDate,
        title: `Motion de censure rejetée (${censureVotes}/289 voix requises)`,
        bodyFr: 'Le gouvernement survit à l’épreuve de force au Palais Bourbon.',
        severity: 'info' as const,
        scale: 'paris' as const,
        targetCode: 'assemblee',
        read: false,
      },
      ...state.newsFeed,
    ].slice(0, 80),
  };
}

function buildQuinquennatReport(state: GameState): GameState['endGame'] {
  const ind = state.indicators;
  const promisesKept = state.player.promises.filter((p) => p.status === 'kept').length;
  const lawsPromulgated = state.presidency.laws.filter((l) => l.status === 'promulgated').length;
  const score = Math.round(
    clamp(
      ind.popularite * 0.25 +
        ind.financesPubliques * 0.18 +
        ind.economie * 0.18 +
        (100 - ind.tensionSociale) * 0.14 +
        ind.credibilite * 0.15 +
        Math.min(10, lawsPromulgated * 2),
      0,
      100,
    ),
  );
  const grade =
    score >= 85 ? 'S' : score >= 72 ? 'A' : score >= 58 ? 'B' : score >= 44 ? 'C' : score >= 30 ? 'D' : 'F';
  return {
    reason: 'quinquennat_completed',
    titleFr: 'Bilan du Quinquennat 2027–2032',
    summaryFr: `Vous achevez votre mandat présidentiel avec ${lawsPromulgated} lois promulguées, ${promisesKept}/${state.player.promises.length} promesses tenues et une note historique ${grade}. Vous pouvez continuer en mode libre !`,
    grade,
    historicalScore: score,
    promisesKept,
    promisesTotal: state.player.promises.length,
    lawsPromulgated,
    canContinueFreeMode: true,
  };
}

export const presidencyPhaseModule: SimulationPhaseModule = {
  id: 'presidency',
  handlesPhases: ['presidency'],

  onDayAdvance(state: GameState): GameState {
    let next = state;

    // Check 2032 Quinquennat completion
    if (!next.presidency.freeModeExtended && next.currentDate >= QUINQUENNAT_END_DATE) {
      return {
        ...next,
        phase: 'ended',
        speed: 0,
        endGame: buildQuinquennatReport(next),
      };
    }

    // Gradual fiscal heat decay
    if (next.presidency.fiscal.taxHikeHeat > 0) {
      next = {
        ...next,
        presidency: {
          ...next.presidency,
          fiscal: {
            ...next.presidency.fiscal,
            taxHikeHeat: Math.max(0, next.presidency.fiscal.taxHikeHeat - 1),
          },
        },
      };
    }

    return next;
  },

  onAction(state: GameState, action: GameAction): GameState | null {
    if (action.type === 'DISSOLVE_ASSEMBLEE') {
      if (
        state.presidency.dissolutionUsedDay !== null &&
        state.day - state.presidency.dissolutionUsedDay < DISSOLUTION_COOLDOWN_DAYS
      ) {
        return state;
      }

      // Redistribute 577 seats favoring groups closest to player + popularity
      const popFactor = (state.indicators.popularite - 40) / 100;
      let total = 0;
      const rawGroups = state.presidency.assembleeGroups.map((g) => {
        const dist = compassDistance(state.player.compass, g.compass);
        const mult = dist < 0.35 ? 1.35 + Math.max(0, popFactor) : 0.85;
        const seats = Math.max(8, Math.round(g.seats * mult));
        total += seats;
        return { ...g, seats };
      });
      // Normalize strictly to 577 seats
      const diffSeats = 577 - total;
      if (rawGroups.length > 0) {
        rawGroups[0] = { ...rawGroups[0], seats: Math.max(1, rawGroups[0].seats + diffSeats) };
      }

      const updatedGroups = rawGroups.map((g) => {
        const dist = compassDistance(state.player.compass, g.compass);
        return {
          ...g,
          coalitionPact:
            dist < 0.28 ? ('coalition' as const) : dist < 0.44 ? ('non_censure' as const) : ('opposition' as const),
        };
      });

      const maj = updatedGroups
        .filter((g) => g.coalitionPact !== 'opposition')
        .reduce((s, g) => s + g.seats, 0);

      return {
        ...state,
        presidency: {
          ...state.presidency,
          dissolutionUsedDay: state.day,
          assembleeGroups: updatedGroups,
        },
        newsFeed: [
          {
            id: `news-dissolution-${state.day}`,
            day: state.day,
            date: state.currentDate,
            title: `Législatives anticipées (Art. 12) : ${maj >= 289 ? 'Majorité absolue obtenue !' : `Majorité relative (${maj}/577)`}`,
            bodyFr: `Le nouveau Palais Bourbon compte ${maj} députés alliés ou de non-censure sur 577.`,
            severity: 'critical' as const,
            scale: 'paris' as const,
            targetCode: 'assemblee',
            read: false,
          },
          ...state.newsFeed,
        ].slice(0, 80),
        lastAudioCue: 'vote_pass' as const,
      };
    }

    if (action.type === 'NEGOTIATE_COALITION') {
      const updatedGroups = state.presidency.assembleeGroups.map((g) => {
        if (g.id !== action.groupId) return g;
        const nextPact =
          g.coalitionPact === 'opposition' ? ('non_censure' as const) : ('coalition' as const);
        return {
          ...g,
          relationWithPlayer: clamp(g.relationWithPlayer + 18, -100, 100),
          coalitionPact: nextPact,
        };
      });
      return {
        ...applyMetricDelta(state, { credibilite: 2, tensionSociale: -2 }),
        presidency: { ...state.presidency, assembleeGroups: updatedGroups },
        lastAudioCue: 'click' as const,
      };
    }

    if (action.type === 'PROPOSE_LAW') {
      let proposal: LawProposal | null = null;
      if (action.lawId) {
        const tpl = LAWS_CATALOG.find((l) => l.id === action.lawId);
        if (tpl) {
          proposal = {
            ...tpl,
            id: `${tpl.id}-${state.day}`,
            status: 'assemblee',
            submittedDay: state.day,
          };
        }
      } else if (action.customText && action.customText.trim().length > 3) {
        const analysis = localFrenchAnalyzer.analyze(action.customText, 'LAW_PROPOSAL', {
          phase: state.phase,
          playerCompass: state.player.compass,
          promises: state.player.promises,
        });
        proposal = {
          id: `law-custom-${state.day}`,
          title: action.customTitle?.trim() || analysis.extractedPillarsFr[0] || 'Projet de loi présidentiel',
          summaryFr: action.customText.trim(),
          domain: analysis.detectedDomains[0]?.domain ?? 'institutions_democratie',
          source: 'free_text',
          compassImpact: analysis.compassDelta,
          effects: analysis.statEffects,
          isBudgetLaw: false,
          constitutionalRisk: analysis.radicalityScore,
          status: 'assemblee',
          submittedDay: state.day,
        };
      }
      if (!proposal) return state;

      return {
        ...state,
        presidency: {
          ...state.presidency,
          laws: [proposal, ...state.presidency.laws],
          activeLawId: proposal.id,
        },
        lastAudioCue: 'click' as const,
      };
    }

    if (action.type === 'VOTE_ACTIVE_LAW') {
      const law = state.presidency.laws.find((l) => l.id === state.presidency.activeLawId);
      if (!law) return state;

      const forecast = computeLawVoteForecast(state, law);
      const passed = action.use493 || forecast.votesFor >= ABSOLUTE_MAJORITY;

      let next: GameState = {
        ...state,
        presidency: {
          ...state.presidency,
          activeLawId: null,
          article493UsedThisSession:
            action.use493 && !law.isBudgetLaw
              ? state.presidency.article493UsedThisSession + 1
              : state.presidency.article493UsedThisSession,
          laws: state.presidency.laws.map((l) =>
            l.id === law.id
              ? {
                  ...l,
                  status: passed ? ('promulgated' as const) : ('rejected' as const),
                  votesFor: forecast.votesFor,
                  votesAgainst: forecast.votesAgainst,
                  used493: action.use493,
                }
              : l,
          ),
        },
      };

      if (passed) {
        next = applyMetricDelta(next, law.effects);
        // Mark matching campaign promise as kept
        next = {
          ...next,
          player: {
            ...next.player,
            promises: next.player.promises.map((p) =>
              p.domain === law.domain && p.status === 'pending'
                ? { ...p, status: 'kept' as const, resolvedDay: next.day }
                : p,
            ),
          },
        };
      }

      if (action.use493) {
        next = applyMetricDelta(next, { tensionSociale: 9, popularite: -5 });
        next = triggerMotionDeCensure(next, true);
      }

      next = {
        ...next,
        chronicle: [
          {
            id: `chr-law-${law.id}`,
            day: next.day,
            date: next.currentDate,
            category: 'parliament' as const,
            title: `${law.title} : ${passed ? (action.use493 ? 'Adoptée via 49.3' : 'Promulguée') : 'Rejetée'}`,
            detailFr: `Vote Assemblée : ${forecast.votesFor} Pour / ${forecast.votesAgainst} Contre.`,
          },
          ...next.chronicle,
        ].slice(0, 250),
        lastAudioCue: passed ? 'vote_pass' : 'vote_fail',
      };
      return next;
    }

    if (action.type === 'UPDATE_FISCAL') {
      const fiscal = { ...state.presidency.fiscal };
      const isTaxHike =
        (action.field === 'irRateLevel' ||
          action.field === 'tvaRatePct' ||
          action.field === 'corporateTaxPct') &&
        action.delta > 0;

      if (action.field === 'tvaRatePct') {
        fiscal.tvaRatePct = clamp(fiscal.tvaRatePct + action.delta, 16, 26);
      } else if (action.field === 'corporateTaxPct') {
        fiscal.corporateTaxPct = clamp(fiscal.corporateTaxPct + action.delta, 18, 35);
      } else if (action.field === 'irRateLevel') {
        fiscal.irRateLevel = clamp(fiscal.irRateLevel + action.delta, -2, 2);
      } else {
        fiscal.publicSpendingLevel = clamp(fiscal.publicSpendingLevel + action.delta, -2, 2);
      }

      if (isTaxHike) {
        fiscal.deficitPctGdp = Number(Math.min(0, fiscal.deficitPctGdp + 0.6).toFixed(1));
        fiscal.taxHikeHeat = clamp(fiscal.taxHikeHeat + 38, 0, 100);
      } else {
        fiscal.deficitPctGdp = Number(Math.max(-9.5, fiscal.deficitPctGdp - 0.5).toFixed(1));
      }

      let next = applyMetricDelta(
        { ...state, presidency: { ...state.presidency, fiscal } },
        isTaxHike
          ? { financesPubliques: 7, popularite: -9, tensionSociale: 15, economie: -2 }
          : { financesPubliques: -5, popularite: 4, tensionSociale: -5, economie: 3 },
      );

      if (isTaxHike) {
        next = spawnCrisis(next, {
          type: 'gilets_jaunes',
          title: 'Manifestations nationales & Retour des Gilets Jaunes',
          descriptionFr:
            'La hausse d’impôts décidée à Bercy déclenche une colère nationale immédiate sur les ronds-points et dans les grandes villes.',
          scale: 'national' as const,
          severity: 72,
          regionCodes: ['32', '76', '75', '84', '11'],
          parisHubId: 'republique_concorde',
          sourceDecisionTitle: 'Hausse fiscale (Bercy)',
        });
      }

      return { ...next, lastAudioCue: isTaxHike ? 'crisis_alert' : 'click' };
    }

    if (action.type === 'APPOINT_MINISTER') {
      const tpl = CABINET_POOL.find((c) => c.personId === action.personId);
      if (!tpl) return state;
      const existing = state.presidency.cabinet[action.poleId];
      const dist = compassDistance(state.player.compass, tpl.compass);
      return {
        ...state,
        presidency: {
          ...state.presidency,
          cabinet: {
            ...state.presidency.cabinet,
            [action.poleId]: {
              ...existing,
              personId: tpl.personId,
              compass: { ...tpl.compass },
              redLineDomains: [...tpl.redLineDomains],
              loyalty: Math.round(clamp(88 - dist * 40, 45, 92)),
              warningStage: 0,
              appointedDay: state.day,
            },
          },
        },
        lastAudioCue: 'click' as const,
      };
    }

    if (action.type === 'ORDER_CABINET') {
      const member = state.presidency.cabinet[action.poleId];
      const diff = getDifficultyConfig(state.difficulty);
      const loyaltyCost = Math.round(8 * diff.pmLoyaltyDecayMultiplier);
      const nextLoyalty = clamp(member.loyalty - loyaltyCost, 0, 100);
      const resigned = nextLoyalty <= 15;

      let next = applyMetricDelta(state, {
        credibilite: action.order === 'defend_law' ? 3 : 1,
        tensionSociale: action.order === 'manage_crisis' ? -5 : action.order === 'repress_unrest' ? 4 : 0,
        relationsUE: action.order === 'negotiate_eu' ? 5 : 0,
      });

      if (action.order === 'suppress_rumor' && next.activeRumors.length > 0) {
        next = {
          ...next,
          activeRumors: next.activeRumors.slice(1),
        };
      }

      if (resigned) {
        const replacement =
          CABINET_POOL.find(
            (c) => c.eligiblePoles.includes(action.poleId) && c.personId !== member.personId,
          ) ?? CABINET_POOL[0];
        next = {
          ...applyMetricDelta(next, { popularite: -5, credibilite: -4 }),
          presidency: {
            ...next.presidency,
            ministerResignationsCount: next.presidency.ministerResignationsCount + 1,
            cabinet: {
              ...next.presidency.cabinet,
              [action.poleId]: {
                ...member,
                personId: replacement.personId,
                loyalty: 75,
                warningStage: 0,
                appointedDay: next.day,
              },
            },
          },
          newsFeed: [
            {
              id: `news-resign-${action.poleId}-${next.day}`,
              day: next.day,
              date: next.currentDate,
              title: `Démission fracassante au gouvernement (${member.poleLabel}) !`,
              bodyFr: `En désaccord avec vos ordres, {{person:${member.personId}}} claque la porte et est remplacé(e) dans l’urgence par {{person:${replacement.personId}}}.`,
              severity: 'critical' as const,
              scale: 'paris' as const,
              targetCode: 'matignon',
              read: false,
            },
            ...next.newsFeed,
          ].slice(0, 80),
          lastAudioCue: 'crisis_alert' as const,
        };
        return next;
      }

      return {
        ...next,
        presidency: {
          ...next.presidency,
          cabinet: {
            ...next.presidency.cabinet,
            [action.poleId]: {
              ...member,
              loyalty: nextLoyalty,
              ordersExecuted: member.ordersExecuted + 1,
              lastOrderDay: next.day,
            },
          },
        },
        lastAudioCue: 'click' as const,
      };
    }

    if (action.type === 'DIPLOMACY_ACTION') {
      const updatedDossiers = state.presidency.dossiers.map((d) => {
        if (d.id !== action.dossierId) return d;
        const deltaTension = action.stance === 'compromise' ? -18 : action.stance === 'firm' ? -6 : 8;
        const nextTension = clamp(d.tension + deltaTension, 5, 100);
        return {
          ...d,
          tension: nextTension,
          status:
            nextTension <= 30
              ? ('resolved' as const)
              : nextTension <= 55
                ? ('stable' as const)
                : ('tense' as const),
          pendingAction: false,
          lastUpdatedDay: state.day,
        };
      });

      const deltas =
        action.stance === 'firm'
          ? { alliancesDefense: 5, influenceMondiale: 4, financesPubliques: -2 }
          : action.stance === 'compromise'
            ? { relationsUE: 6, tensionSociale: -2 }
            : { popularite: 4, relationsUE: -5, influenceMondiale: 2 };

      return {
        ...applyMetricDelta(state, deltas),
        presidency: { ...state.presidency, dossiers: updatedDossiers },
        lastAudioCue: 'vote_pass' as const,
      };
    }

    if (action.type === 'EXECUTIVE_DECREE') {
      const map: Record<typeof action.kind, { title: string; deltas: Record<string, number> }> = {
        emergency_fund: {
          title: 'Fonds d’urgence social & territorial',
          deltas: { tensionSociale: -8, popularite: 4, financesPubliques: -5 },
        },
        tv_address: {
          title: 'Allocution présidentielle solennelle (20h)',
          deltas: { popularite: 3, credibilite: 3, tensionSociale: -3 },
        },
        security_plan: {
          title: 'Décret Plan Ordre Républicain',
          deltas: { securite: 6, tensionSociale: 2, financesPubliques: -2 },
        },
        green_plan: {
          title: 'Plan Adaptation Climatique & Anti-Incendies',
          deltas: { ecologie: 7, financesPubliques: -4, popularite: 2 },
        },
      };
      const cfg = map[action.kind];
      let next = applyMetricDelta(state, cfg.deltas);
      if (action.kind === 'emergency_fund') {
        next = {
          ...next,
          activeCrises: next.activeCrises.filter((c) => c.type !== 'gilets_jaunes'),
        };
      } else if (action.kind === 'green_plan') {
        next = {
          ...next,
          activeCrises: next.activeCrises.filter((c) => c.type !== 'incendies' && c.type !== 'secheresse'),
        };
      }
      return {
        ...next,
        chronicle: [
          {
            id: `chr-decree-${next.day}-${next.chronicle.length}`,
            day: next.day,
            date: next.currentDate,
            category: 'decision' as const,
            title: cfg.title,
            detailFr: 'Décret exécutif signé au Palais de l’Élysée.',
          },
          ...next.chronicle,
        ].slice(0, 250),
        lastAudioCue: 'vote_pass' as const,
      };
    }

    if (action.type === 'CONTINUE_FREE_MODE') {
      return {
        ...state,
        phase: 'presidency',
        endGame: null,
        presidency: { ...state.presidency, freeModeExtended: true },
      };
    }

    if (action.type === 'RESIGN_PRESIDENCY') {
      return {
        ...state,
        phase: 'ended',
        speed: 0,
        endGame: {
          reason: 'resignation',
          titleFr: 'Démission du Président de la République',
          summaryFr: 'Vous avez choisi de remettre votre mandat aux Français.',
          grade: 'D',
          historicalScore: 30,
          promisesKept: state.player.promises.filter((p) => p.status === 'kept').length,
          promisesTotal: state.player.promises.length,
          lawsPromulgated: state.presidency.laws.filter((l) => l.status === 'promulgated').length,
          canContinueFreeMode: false,
        },
      };
    }

    return null;
  },
};

export function resolveCrisisDecisionSpecialEffects(
  state: GameState,
  specialEffect: string | undefined,
): GameState {
  if (!specialEffect) return state;
  if (specialEffect === 'dissolve_assemblee') {
    return presidencyPhaseModule.onAction(state, { type: 'DISSOLVE_ASSEMBLEE' }) ?? state;
  }
  if (specialEffect === 'build_coalition') {
    const firstOpp = state.presidency.assembleeGroups.find((g) => g.coalitionPact === 'opposition');
    if (firstOpp) {
      return (
        presidencyPhaseModule.onAction(state, {
          type: 'NEGOTIATE_COALITION',
          groupId: firstOpp.id,
        }) ?? state
      );
    }
  }
  if (specialEffect === 'launch_orsec') {
    return {
      ...state,
      activeCrises: state.activeCrises.filter((c) => c.type !== 'inondations'),
    };
  }
  if (specialEffect === 'lockdown_pandemic' || specialEffect === 'targeted_pandemic') {
    return {
      ...state,
      activeCrises: state.activeCrises.filter((c) => c.type !== 'pandemie'),
    };
  }
  if (specialEffect === 'accept_pm_resignation') {
    const currentPm = state.presidency.cabinet.pm;
    const replacement =
      CABINET_POOL.find(
        (c) => c.eligiblePoles.includes('pm') && c.personId !== currentPm.personId,
      ) ?? CABINET_POOL[0];
    return (
      presidencyPhaseModule.onAction(state, {
        type: 'APPOINT_MINISTER',
        poleId: 'pm',
        personId: replacement.personId,
      }) ?? state
    );
  }
  return state;
}
