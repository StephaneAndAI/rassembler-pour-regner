import type {
  DebateState,
  ElectionResultEntry,
  ElectionResultsRecord,
  GameAction,
  GameState,
  SimulationPhaseModule,
} from './types';
import {
  COUR_CASSATION_DATE,
  DEBATE_DATE,
  FRENCH_REGIONS,
  INVESTITURE_DATE,
  PARRAINAGES_DEADLINE_DATE,
  PARRAINAGES_MAX_PER_DEPT,
  PARRAINAGES_MIN_DEPTS,
  PARRAINAGES_REQUIRED,
  ROUND1_DATE,
  ROUND2_DATE,
} from './constants';
import { getDifficultyConfig } from './difficulty';
import { nextInt, pickOne } from './prng';
import { applyMetricDelta, clamp } from './runtime';
import { compassDistance } from '../data/cabinetPool';
import { resolvePerson } from '../data/personRegistry';
import { localFrenchAnalyzer } from './nlp/analyzer';

function recomputePolls(state: GameState): GameState {
  const diff = getDifficultyConfig(state.difficulty);
  const playerAttractiveness = Math.max(
    1.5,
    state.campaign.notoriete * 0.28 +
      state.indicators.popularite * 0.25 +
      state.indicators.credibilite * 0.14 +
      diff.pollBaselineBonus,
  );

  // Spatial cannibalization: rivals closer to player compass lose more share
  const rivalWeights = state.campaign.rivals.map((r) => {
    if (!r.active) return 0;
    const dist = compassDistance(state.player.compass, r.compass);
    const cannibalFactor = 0.72 + dist * 0.38;
    return Math.max(0.4, r.basePoll * cannibalFactor + r.momentum);
  });

  const totalRivals = rivalWeights.reduce((a, b) => a + b, 0);
  const rawPlayerShare = clamp(playerAttractiveness, 2, 48);
  const remainingShare = 100 - rawPlayerShare;

  const updatedRivals = state.campaign.rivals.map((r, i) => ({
    ...r,
    currentPoll:
      totalRivals > 0 && r.active
        ? Number(((rivalWeights[i] / totalRivals) * remainingShare).toFixed(1))
        : 0,
  }));

  const leaderPoll = Math.max(rawPlayerShare, ...updatedRivals.map((r) => r.currentPoll));
  const pollHistory =
    state.day % 5 === 0
      ? [
          ...state.campaign.pollHistory,
          {
            date: state.currentDate,
            playerPoll: Number(rawPlayerShare.toFixed(1)),
            leaderPoll: Number(leaderPoll.toFixed(1)),
          },
        ].slice(-30)
      : state.campaign.pollHistory;

  return {
    ...state,
    campaign: {
      ...state.campaign,
      playerPoll: Number(rawPlayerShare.toFixed(1)),
      rivals: updatedRivals,
      pollHistory,
    },
  };
}

function buildRound1Results(state: GameState): ElectionResultsRecord {
  const entries: ElectionResultEntry[] = [
    {
      id: 'player',
      displayName: state.player.name,
      partyName: state.player.partyName,
      accentColor: state.player.accentColor,
      voteShare: state.campaign.playerPoll,
    },
    ...state.campaign.rivals
      .filter((r) => r.active)
      .map((r) => {
        const p = resolvePerson(r.personId, 'real');
        return {
          id: r.personId,
          displayName: p.displayName,
          partyName: p.partyName,
          accentColor: p.accentColor,
          voteShare: r.currentPoll,
        };
      }),
  ].sort((a, b) => b.voteShare - a.voteShare);

  const topTwoIds = new Set(entries.slice(0, 2).map((e) => e.id));
  const marked = entries.map((e) => ({
    ...e,
    qualified: topTwoIds.has(e.id),
    winner: e.voteShare > 50,
  }));

  const playerQualified = topTwoIds.has('player');
  const regionalWinnerByCode: Record<string, string> = {};
  for (const reg of FRENCH_REGIONS) {
    const playerSupport = state.campaign.regionalSupport[reg.code] ?? state.campaign.playerPoll;
    regionalWinnerByCode[reg.code] =
      playerSupport >= marked[0].voteShare ? 'player' : marked[0].id;
  }

  return {
    round: 1,
    date: ROUND1_DATE,
    turnoutPct: 74.8,
    entries: marked,
    playerQualified,
    playerWon: marked[0]?.id === 'player' && marked[0].voteShare > 50,
    regionalWinnerByCode,
  };
}

function buildDebateState(opponentPersonId: string): DebateState {
  return {
    active: true,
    completed: false,
    opponentPersonId,
    currentRound: 0,
    playerScore: 50,
    opponentScore: 50,
    rounds: [
      {
        id: 'debate-r1',
        theme: 'Pouvoir d’achat & Impôts',
        promptFr:
          'Votre adversaire vous accuse de préparer un choc fiscal qui va étrangler les classes moyennes. Quelle est votre réplique en direct devant 16 millions de téléspectateurs ?',
        opponentQuoteFr:
          '« Vos promesses ne sont pas financées : dès juin, vous augmenterez les impôts des Français qui travaillent ! »',
        answered: false,
        choices: [
          {
            id: 'd1_chiffrage',
            labelFr: 'Sortir le chiffrage détaillé ligne par ligne',
            descriptionFr: 'Rassure sur la crédibilité et désamorce l’attaque.',
            deltas: { credibilite: 4, popularite: 3 },
          },
          {
            id: 'd1_contre_attaque',
            labelFr: 'Contre-attaquer sur le bilan et les contradictions de votre rival',
            descriptionFr: 'Dynamique et offensif, fort gain en popularité mais risqué.',
            deltas: { popularite: 5, tensionSociale: 2 },
          },
          {
            id: 'd1_bouclier',
            labelFr: 'Promettre un bouclier fiscal garanti sur l’énergie et les ménages',
            descriptionFr: 'Très populaire à court terme, coûteux pour Bercy.',
            deltas: { popularite: 4, financesPubliques: -3 },
          },
        ],
      },
      {
        id: 'debate-r2',
        theme: 'Europe, Guerres & Souveraineté',
        promptFr:
          'Sur l’Ukraine, la défense européenne et les règles budgétaires de Bruxelles, quelle France voulez-vous incarner ?',
        opponentQuoteFr:
          '« Soit vous vous couchez devant Bruxelles, soit vous isolez la France face aux crises mondiales ! »',
        answered: false,
        choices: [
          {
            id: 'd2_europe_puissance',
            labelFr: 'Défendre une Europe puissance autonome et solidaire',
            descriptionFr: 'Renforce les relations UE et les alliances.',
            deltas: { relationsUE: 5, alliancesDefense: 4, credibilite: 3 },
          },
          {
            id: 'd2_fermete_interets',
            labelFr: 'Exiger un rapport de force ferme pour protéger nos intérêts nationaux',
            descriptionFr: 'Séduit l’électorat souverainiste et rural.',
            deltas: { popularite: 4, relationsUE: -2 },
          },
          {
            id: 'd2_paix_gaulliste',
            labelFr: 'Incarner une voix d’équilibre et d’indépendance diplomatique',
            descriptionFr: 'Rassemble au-delà de votre camp initial.',
            deltas: { influenceMondiale: 5, popularite: 3 },
          },
        ],
      },
      {
        id: 'debate-r3',
        theme: 'Institutions, Majorité & Crises',
        promptFr:
          'Dernière question : comment gouvernerez-vous une Assemblée nationale sans majorité absolue ?',
        opponentQuoteFr:
          '« Sans majorité, vous serez bloqué dès le premier mois ou contraint d’enchaîner les 49.3 ! »',
        answered: false,
        choices: [
          {
            id: 'd3_coalition',
            labelFr: 'Prôner la culture du compromis et une coalition de projet',
            descriptionFr: 'Rassure les électeurs modérés du second tour.',
            deltas: { popularite: 4, credibilite: 4, tensionSociale: -3 },
          },
          {
            id: 'd3_dissolution',
            labelFr: 'Assumer de redonner la parole aux Français dès juin (Art. 12)',
            descriptionFr: 'Posture de chef déterminé, galvanise votre base.',
            deltas: { popularite: 3, credibilite: 2 },
          },
        ],
      },
    ],
  };
}

function buildRound2Results(state: GameState): ElectionResultsRecord {
  const oppId = state.campaign.debate?.opponentPersonId ?? state.campaign.rivals[0]?.personId ?? 'le_pen';
  const opp = resolvePerson(oppId, 'real');
  const debateBonus = state.campaign.debate
    ? (state.campaign.debate.playerScore - state.campaign.debate.opponentScore) * 0.18
    : 0;
  const diff = getDifficultyConfig(state.difficulty);

  const playerShare = Number(
    clamp(
      44 +
        (state.indicators.popularite - 45) * 0.25 +
        (state.indicators.credibilite - 45) * 0.16 +
        (state.campaign.playerPoll - 20) * 0.35 +
        debateBonus +
        diff.pollBaselineBonus * 0.5,
      36,
      64,
    ).toFixed(1),
  );
  const oppShare = Number((100 - playerShare).toFixed(1));
  const playerWon = playerShare >= 50;

  const entries: ElectionResultEntry[] = [
    {
      id: 'player',
      displayName: state.player.name,
      partyName: state.player.partyName,
      accentColor: state.player.accentColor,
      voteShare: playerShare,
      winner: playerWon,
    },
    {
      id: oppId,
      displayName: opp.displayName,
      partyName: opp.partyName,
      accentColor: opp.accentColor,
      voteShare: oppShare,
      winner: !playerWon,
    },
  ].sort((a, b) => b.voteShare - a.voteShare);

  const regionalWinnerByCode: Record<string, string> = {};
  for (const reg of FRENCH_REGIONS) {
    regionalWinnerByCode[reg.code] = playerWon ? 'player' : oppId;
  }

  return {
    round: 2,
    date: ROUND2_DATE,
    turnoutPct: 72.4,
    entries,
    playerQualified: true,
    playerWon,
    regionalWinnerByCode,
  };
}

export const campaignPhaseModule: SimulationPhaseModule = {
  id: 'campaign',
  handlesPhases: ['campaign', 'between_rounds'],

  onDayAdvance(state: GameState): GameState {
    let next: GameState = {
      ...state,
      campaign: {
        ...state.campaign,
        actionsRemainingToday: 2,
        energie: clamp(state.campaign.energie + 8, 0, 100),
      },
    };

    // Organic slight parrainages trickle if player is active
    if (next.phase === 'campaign' && !next.campaign.parrainages.deadlinePassed && next.day % 3 === 0) {
      const diff = getDifficultyConfig(next.difficulty);
      const gain = Math.max(1, Math.round(4 * diff.parrainageGainMultiplier));
      const deptPick = pickOne(next.prngState, FRENCH_REGIONS.flatMap((r) => r.sampleDeptCodes));
      next = { ...next, prngState: deptPick.nextState };
      const byDept = { ...next.campaign.parrainages.byDepartment };
      const cur = byDept[deptPick.value] ?? 0;
      const added = Math.min(PARRAINAGES_MAX_PER_DEPT - cur, gain);
      if (added > 0) {
        byDept[deptPick.value] = cur + added;
        const total = Object.values(byDept).reduce((a, b) => a + b, 0);
        const deptsCount = Object.values(byDept).filter((v) => v > 0).length;
        next = {
          ...next,
          campaign: {
            ...next.campaign,
            parrainages: {
              ...next.campaign.parrainages,
              byDepartment: byDept,
              total,
              departmentsCount: deptsCount,
              validated: total >= PARRAINAGES_REQUIRED && deptsCount >= PARRAINAGES_MIN_DEPTS,
            },
          },
        };
      }
    }

    // March 4, 2027: Cour de cassation dynamic event (Le Pen -> Bardella)
    if (next.currentDate === COUR_CASSATION_DATE && !next.campaign.courCassationResolved) {
      const updatedRivals = next.campaign.rivals.map((r) =>
        r.personId === 'le_pen' ? { ...r, personId: 'bardella', momentum: 1.2 } : r,
      );
      next = {
        ...next,
        campaign: {
          ...next.campaign,
          rivals: updatedRivals,
          courCassationResolved: true,
        },
        newsFeed: [
          {
            id: `news-cassation-${next.day}`,
            day: next.day,
            date: next.currentDate,
            title: 'Cour de cassation : relève officielle au Rassemblement National',
            bodyFr:
              'Suite à la décision judiciaire du 4 mars, {{person:bardella}} reprend officiellement le flambeau de {{person:le_pen}} pour la présidentielle.',
            severity: 'critical' as const,
            scale: 'paris' as const,
            targetCode: 'conseil_constit',
            read: false,
          },
          ...next.newsFeed,
        ].slice(0, 80),
        lastAudioCue: 'breaking_news' as const,
      };
    }

    // March 12, 2027: 500 Parrainages deadline
    if (next.currentDate === PARRAINAGES_DEADLINE_DATE && !next.campaign.parrainages.deadlinePassed) {
      const diff = getDifficultyConfig(next.difficulty);
      const valid =
        next.campaign.parrainages.total >= PARRAINAGES_REQUIRED &&
        next.campaign.parrainages.departmentsCount >= PARRAINAGES_MIN_DEPTS;

      if (!valid && diff.parrainageEliminatory) {
        return {
          ...next,
          phase: 'ended',
          speed: 0,
          campaign: {
            ...next.campaign,
            parrainages: { ...next.campaign.parrainages, deadlinePassed: true, validated: false },
          },
          endGame: {
            reason: 'failed_parrainages',
            titleFr: 'Candidature invalidée — Parrainages insuffisants',
            summaryFr: `Le Conseil constitutionnel n’a enregistré que ${next.campaign.parrainages.total}/500 parrainages sur ${next.campaign.parrainages.departmentsCount}/30 départements avant la clôture du 12 mars 2027.`,
            grade: 'F',
            historicalScore: 15,
            promisesKept: 0,
            promisesTotal: next.player.promises.length,
            lawsPromulgated: 0,
            canContinueFreeMode: false,
          },
        };
      }

      next = {
        ...next,
        campaign: {
          ...next.campaign,
          parrainages: {
            ...next.campaign.parrainages,
            deadlinePassed: true,
            validated: true,
            total: Math.max(PARRAINAGES_REQUIRED, next.campaign.parrainages.total),
            departmentsCount: Math.max(PARRAINAGES_MIN_DEPTS, next.campaign.parrainages.departmentsCount),
          },
        },
        newsFeed: [
          {
            id: `news-parrainages-ok-${next.day}`,
            day: next.day,
            date: next.currentDate,
            title: 'Conseil constitutionnel : votre candidature est officiellement validée !',
            bodyFr: 'Vos 500 parrainages sur plus de 30 départements sont homologués. Cap sur le 1er tour !',
            severity: 'info' as const,
            scale: 'paris' as const,
            targetCode: 'conseil_constit',
            read: false,
          },
          ...next.newsFeed,
        ].slice(0, 80),
        lastAudioCue: 'vote_pass' as const,
      };
    }

    // April 18, 2027: Round 1 Election
    if (next.currentDate === ROUND1_DATE && !next.campaign.round1Results) {
      next = recomputePolls(next);
      const r1 = buildRound1Results(next);
      if (!r1.playerQualified) {
        return {
          ...next,
          phase: 'ended',
          speed: 0,
          campaign: { ...next.campaign, round1Results: r1 },
          endGame: {
            reason: 'eliminated_round1',
            titleFr: 'Éliminé au 1er tour de la Présidentielle 2027',
            summaryFr: `Avec ${next.campaign.playerPoll.toFixed(1)} % des suffrages exprimés, vous n’accédez pas au second tour.`,
            grade: next.campaign.playerPoll >= 15 ? 'C' : 'D',
            historicalScore: Math.round(25 + next.campaign.playerPoll),
            promisesKept: 0,
            promisesTotal: next.player.promises.length,
            lawsPromulgated: 0,
            canContinueFreeMode: false,
          },
        };
      }
      const opponent = r1.entries.find((e) => e.qualified && e.id !== 'player')?.id ?? 'le_pen';
      return {
        ...next,
        phase: 'between_rounds',
        speed: 0,
        pausedReason: 'Résultats du 1er tour : vous êtes qualifié pour le second tour !',
        campaign: {
          ...next.campaign,
          round1Results: r1,
          debate: {
            ...buildDebateState(opponent),
            active: false,
          },
        },
        newsFeed: [
          {
            id: `news-r1-${next.day}`,
            day: next.day,
            date: next.currentDate,
            title: `20h00 — 1er tour : ${next.player.name} qualifié(e) pour le second tour !`,
            bodyFr: `Vous réunissez ${next.campaign.playerPoll.toFixed(1)} % des voix. Rendez-vous le 28 avril pour le débat télévisé !`,
            severity: 'critical' as const,
            scale: 'national' as const,
            read: false,
          },
          ...next.newsFeed,
        ].slice(0, 80),
        lastAudioCue: 'vote_pass' as const,
      };
    }

    // April 28, 2027: Between-rounds Debate
    if (
      next.currentDate === DEBATE_DATE &&
      next.phase === 'between_rounds' &&
      next.campaign.debate &&
      !next.campaign.debate.completed
    ) {
      return {
        ...next,
        speed: 0,
        pausedReason: "Débat télévisé d'entre-deux-tours en direct !",
        activeScale: 'paris',
        selectedMapTarget: 'studios_tv',
        campaign: {
          ...next.campaign,
          debate: { ...next.campaign.debate, active: true },
        },
        lastAudioCue: 'breaking_news' as const,
      };
    }

    // May 2, 2027: Round 2 Election
    if (next.currentDate === ROUND2_DATE && !next.campaign.round2Results) {
      const r2 = buildRound2Results(next);
      if (!r2.playerWon) {
        const score = r2.entries.find((e) => e.id === 'player')?.voteShare ?? 47;
        return {
          ...next,
          phase: 'ended',
          speed: 0,
          campaign: { ...next.campaign, round2Results: r2 },
          endGame: {
            reason: 'defeated_round2',
            titleFr: 'Battu au 2nd tour de la Présidentielle 2027',
            summaryFr: `Vous recueillez ${score.toFixed(1)} % des voix au second tour. Une campagne remarquée, mais les portes de l’Élysée restent fermées.`,
            grade: 'B',
            historicalScore: Math.round(40 + score * 0.5),
            promisesKept: 0,
            promisesTotal: next.player.promises.length,
            lawsPromulgated: 0,
            canContinueFreeMode: false,
          },
        };
      }
      return {
        ...next,
        speed: 0,
        pausedReason: '20h00 — Vous êtes élu(e) Président(e) de la République !',
        campaign: { ...next.campaign, round2Results: r2 },
        newsFeed: [
          {
            id: `news-r2-win-${next.day}`,
            day: next.day,
            date: next.currentDate,
            title: `VICTOIRE ! ${next.player.name} élu(e) Président(e) de la République !`,
            bodyFr: 'La passation des pouvoirs à l’Élysée aura lieu le 13 mai 2027.',
            severity: 'critical' as const,
            scale: 'paris' as const,
            targetCode: 'elysee',
            read: false,
          },
          ...next.newsFeed,
        ].slice(0, 80),
        lastAudioCue: 'vote_pass' as const,
      };
    }

    // May 13, 2027: Investiture -> Presidency phase!
    if (next.currentDate === INVESTITURE_DATE && next.campaign.round2Results?.playerWon) {
      return {
        ...next,
        phase: 'presidency',
        speed: 0,
        activeScale: 'paris',
        selectedMapTarget: 'elysee',
        pausedReason: 'Investiture à l’Élysée — Choisissez votre stratégie face à l’Assemblée fragmentée !',
        presidency: {
          ...next.presidency,
          investedDate: INVESTITURE_DATE,
          dissolutionPrompted: true,
        },
        pendingDecisions: [
          {
            id: `dec-investiture-assemblee-${next.day}`,
            mode: 'guided',
            title: 'Investiture à l’Élysée : la bataille de la majorité (577 députés)',
            subtitleFr: 'XVIIe législature fragmentée — 0 majorité absolue',
            bodyFr:
              'Vous venez de recevoir les codes nucléaires et les clés de l’Élysée. L’Assemblée nationale actuelle ne dispose d’aucune majorité absolue (289 sièges). Comment comptez-vous gouverner ?',
            speakerFr: 'Secrétaire général de l’Élysée',
            scale: 'paris' as const,
            targetCode: 'assemblee',
            isBlocking: true,
            createdDay: next.day,
            choices: [
              {
                id: 'dissolve_now',
                labelFr: 'Dissoudre l’Assemblée nationale (Article 12)',
                descriptionFr:
                  'Provoque des législatives anticipées pour tenter d’obtenir une majorité présidentielle (interdit toute nouvelle dissolution pendant 1 an).',
                deltas: { popularite: 2, credibilite: 3 },
                specialEffect: 'dissolve_assemblee',
              },
              {
                id: 'build_coalition_now',
                labelFr: 'Négocier une coalition / pacte de non-censure',
                descriptionFr:
                  'Évite le risque électoral immédiat et ouvre des négociations avec les groupes parlementaires proches.',
                deltas: { credibilite: 4, tensionSociale: -3 },
                specialEffect: 'build_coalition',
              },
            ],
          },
          ...next.pendingDecisions,
        ],
        lastAudioCue: 'vote_pass' as const,
      };
    }

    return recomputePolls(next);
  },

  onAction(state: GameState, action: GameAction): GameState | null {
    const diff = getDifficultyConfig(state.difficulty);

    if (action.type === 'CAMPAIGN_VISIT') {
      const region = FRENCH_REGIONS.find((r) => r.code === action.regionCode) ?? FRENCH_REGIONS[0];
      const themeLabels: Record<typeof action.theme, string> = {
        usine: 'Visite d’usine industrielle',
        hopital: 'Rencontre aux urgences hospitalières',
        ferme: 'Échange avec les agriculteurs',
        commissariat: 'Visite d’un commissariat',
        campus: 'Débat sur un campus universitaire',
        mairie: 'Réunion avec les élus locaux',
      };
      let next = applyMetricDelta(state, {
        popularite: 2,
        notoriete: 3,
        fondsCampagne: -35,
      });
      const currentReg = next.campaign.regionalSupport[region.code] ?? next.campaign.playerPoll;
      next = {
        ...next,
        campaign: {
          ...next.campaign,
          actionsRemainingToday: Math.max(0, next.campaign.actionsRemainingToday - 1),
          regionalSupport: {
            ...next.campaign.regionalSupport,
            [region.code]: clamp(currentReg + 4, 0, 100),
          },
          visits: [
            {
              id: `visit-${next.day}-${next.campaign.visits.length}`,
              day: next.day,
              date: next.currentDate,
              regionCode: region.code,
              regionName: region.name,
              theme: themeLabels[action.theme],
              summaryFr: `${themeLabels[action.theme]} en ${region.name} : accueil chaleureux sur le terrain.`,
            },
            ...next.campaign.visits,
          ].slice(0, 40),
        },
        chronicle: [
          {
            id: `chr-visit-${next.day}-${next.chronicle.length}`,
            day: next.day,
            date: next.currentDate,
            category: 'decision' as const,
            title: `Déplacement : ${region.name}`,
            detailFr: `${themeLabels[action.theme]} (${region.capital}). Notoriété +3, Popularité +2.`,
          },
          ...next.chronicle,
        ].slice(0, 250),
        lastAudioCue: 'click' as const,
      };
      return recomputePolls(next);
    }

    if (action.type === 'CAMPAIGN_MEET_MAYORS') {
      const byDept = { ...state.campaign.parrainages.byDepartment };
      const dept = action.departmentCode || '75';
      const cur = byDept[dept] ?? 0;
      const roll = nextInt(state.prngState, 12, 24);
      const gain = Math.round(roll.value * diff.parrainageGainMultiplier);
      const added = Math.min(PARRAINAGES_MAX_PER_DEPT - cur, gain);
      byDept[dept] = cur + added;
      const total = Object.values(byDept).reduce((a, b) => a + b, 0);
      const departmentsCount = Object.values(byDept).filter((v) => v > 0).length;

      let next = applyMetricDelta(
        { ...state, prngState: roll.nextState },
        { credibilite: 1, fondsCampagne: -20 },
      );
      next = {
        ...next,
        campaign: {
          ...next.campaign,
          actionsRemainingToday: Math.max(0, next.campaign.actionsRemainingToday - 1),
          parrainages: {
            ...next.campaign.parrainages,
            byDepartment: byDept,
            total,
            departmentsCount,
            validated: total >= PARRAINAGES_REQUIRED && departmentsCount >= PARRAINAGES_MIN_DEPTS,
          },
        },
        chronicle: [
          {
            id: `chr-mayors-${next.day}-${next.chronicle.length}`,
            day: next.day,
            date: next.currentDate,
            category: 'decision' as const,
            title: `Rencontre des maires (Dép. ${dept})`,
            detailFr: `+${added} parrainages obtenus (${total}/500 sur ${departmentsCount}/30 départements).`,
          },
          ...next.chronicle,
        ].slice(0, 250),
        lastAudioCue: 'vote_pass' as const,
      };
      return next;
    }

    if (action.type === 'CAMPAIGN_MEDIA') {
      const isTv = action.channel === 'tv';
      let next = applyMetricDelta(state, {
        notoriete: isTv ? 6 : 3,
        popularite: isTv ? 2 : 1,
        credibilite: isTv ? 2 : 1,
        fondsCampagne: isTv ? -40 : -15,
      });
      next = {
        ...next,
        campaign: {
          ...next.campaign,
          lastMediaDay: next.day,
          actionsRemainingToday: Math.max(0, next.campaign.actionsRemainingToday - 1),
        },
        newsFeed: [
          {
            id: `news-media-${next.day}-${next.newsFeed.length}`,
            day: next.day,
            date: next.currentDate,
            title: isTv
              ? `JT de 20h : ${next.player.name} marque des points en direct`
              : `Matinale Radio : ${next.player.name} impose son tempo`,
            bodyFr: isTv
              ? 'Votre passage sur les studios TV propulse votre notoriété nationale (+6 pts).'
              : 'Interview rythmée à la Maison de la Radio (+3 notoriété).',
            severity: 'info' as const,
            scale: 'paris' as const,
            targetCode: isTv ? 'studios_tv' : 'maison_radio',
            read: false,
          },
          ...next.newsFeed,
        ].slice(0, 80),
        lastAudioCue: 'breaking_news' as const,
      };
      return recomputePolls(next);
    }

    if (action.type === 'CAMPAIGN_MEET_GROUP') {
      const labels: Record<typeof action.group, string> = {
        syndicats: 'Confédérations syndicales',
        patrons: 'Organisations patronales & PME',
        agriculteurs: 'Syndicats agricoles',
        soignants: 'Collectifs de soignants',
        associations: 'Associations citoyennes',
      };
      let next = applyMetricDelta(state, {
        popularite: 2,
        tensionSociale: -3,
        credibilite: 2,
        fondsCampagne: -15,
      });
      next = {
        ...next,
        chronicle: [
          {
            id: `chr-group-${next.day}-${next.chronicle.length}`,
            day: next.day,
            date: next.currentDate,
            category: 'decision' as const,
            title: `Rencontre : ${labels[action.group]}`,
            detailFr: 'Dialogue constructif avec les corps intermédiaires (Tension -3, Crédibilité +2).',
          },
          ...next.chronicle,
        ].slice(0, 250),
        lastAudioCue: 'click' as const,
      };
      return recomputePolls(next);
    }

    if (action.type === 'CAMPAIGN_RALLY') {
      const region = FRENCH_REGIONS.find((r) => r.code === action.regionCode) ?? FRENCH_REGIONS[0];
      let next = applyMetricDelta(state, {
        notoriete: 5,
        popularite: 3,
        fondsCampagne: -80,
      });
      next = {
        ...next,
        chronicle: [
          {
            id: `chr-rally-${next.day}-${next.chronicle.length}`,
            day: next.day,
            date: next.currentDate,
            category: 'decision' as const,
            title: `Grand meeting à ${region.capital}`,
            detailFr: `Salle comble en ${region.name} ! Notoriété +5, Popularité +3.`,
          },
          ...next.chronicle,
        ].slice(0, 250),
        lastAudioCue: 'vote_pass' as const,
      };
      return recomputePolls(next);
    }

    if (action.type === 'ANSWER_DEBATE_ROUND' && state.campaign.debate?.active) {
      const debate = state.campaign.debate;
      const round = debate.rounds[debate.currentRound];
      if (!round) return state;

      let next = state;
      let scoreGain = 4;

      if (action.freeText && action.freeText.trim().length > 0) {
        const res = localFrenchAnalyzer.analyze(action.freeText, 'MEDIA_ANSWER', {
          phase: state.phase,
          playerCompass: state.player.compass,
          promises: state.player.promises,
        });
        next = applyMetricDelta(next, res.statEffects);
        scoreGain = res.needsClarification ? -4 : res.radicalityScore >= 70 ? 2 : 7;
      } else if (action.choiceId) {
        const choice = round.choices.find((c) => c.id === action.choiceId);
        if (choice) {
          next = applyMetricDelta(next, choice.deltas);
          scoreGain = 6;
        }
      }

      const updatedRounds = debate.rounds.map((r, i) =>
        i === debate.currentRound ? { ...r, answered: true } : r,
      );
      const isLast = debate.currentRound + 1 >= debate.rounds.length;

      return {
        ...next,
        campaign: {
          ...next.campaign,
          debate: {
            ...debate,
            rounds: updatedRounds,
            currentRound: isLast ? debate.currentRound : debate.currentRound + 1,
            playerScore: clamp(debate.playerScore + scoreGain, 0, 100),
            active: !isLast,
            completed: isLast,
          },
        },
        lastAudioCue: 'vote_pass' as const,
      };
    }

    return null;
  },
};
