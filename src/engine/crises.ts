import type {
  ActiveCrisis,
  ActiveRumor,
  CrisisType,
  GameState,
  MapScale,
  PendingDecision,
} from './types';
import { nextChance, nextFloat, pickOne } from './prng';
import { getDifficultyConfig } from './difficulty';
import { applyMetricDelta, clamp } from './runtime';
import { FRENCH_REGIONS } from './constants';

const SATIRICAL_TEMPLATES = [
  {
    condition: (s: GameState) => s.activeCrises.some((c) => c.type === 'gilets_jaunes'),
    headline: 'Gilets fluo sur tous les ronds-points : Bercy découvre que les impôts piquent !',
    subhead: '« On avait pourtant mis de la pédagogie », plaide un conseiller anonyme entre deux barrages.',
  },
  {
    condition: (s: GameState) => s.presidency.article493UsedThisSession > 0,
    headline: '49.3 en rafale : l’Assemblée nationale transformée en salle d’attente !',
    subhead: 'Le règlement intérieur remplacé par un tampon encreur automatique à Matignon.',
  },
  {
    condition: (s: GameState) => s.activeCrises.some((c) => c.type === 'pandemie'),
    headline: 'Alerte sanitaire : le Conseil de défense commande 40 millions de PowerPoint !',
    subhead: 'Les Français redécouvrent les joies de l’attestation dérogatoire en version numérique.',
  },
  {
    condition: (s: GameState) => s.indicators.tensionSociale >= 65,
    headline: 'Thermomètre social dans le rouge : Paris sent la merguez syndicale !',
    subhead: 'Place de la République, la préfecture et la CGT s’écharpent déjà sur la décimale.',
  },
  {
    condition: (s: GameState) => s.indicators.financesPubliques <= 35,
    headline: 'Déficit abyssal : Bruxelles sort la règle en fer et les agences de notation s’échauffent !',
    subhead: 'Bercy cherche 12 milliards sous les coussins du canapé ministériel.',
  },
  {
    condition: (s: GameState) => s.phase === 'campaign',
    headline: 'Campagne 2027 : chaque candidat promet plus de pouvoir d’achat et moins de gravité !',
    subhead: 'Entre {{nick:le_pen}}, {{nick:melenchon}} et {{nick:lisnard}}, les plateaux TV chauffent à blanc.',
  },
];

export function generateSatiricalPressIssue(state: GameState): GameState['lastSatiricalIssue'] {
  const issueNumber = (state.lastSatiricalIssue?.issueNumber ?? 5400) + 1;
  const matched =
    SATIRICAL_TEMPLATES.find((t) => t.condition(state)) ??
    SATIRICAL_TEMPLATES[SATIRICAL_TEMPLATES.length - 1];
  return {
    issueNumber,
    headline: matched.headline,
    subhead: matched.subhead,
    date: state.currentDate,
  };
}

export function spawnCrisis(
  state: GameState,
  params: {
    type: CrisisType;
    title: string;
    descriptionFr: string;
    scale: MapScale;
    severity: number;
    regionCodes: string[];
    countryCodes?: string[];
    parisHubId?: string;
    sourceDecisionTitle?: string;
  },
): GameState {
  if (state.activeCrises.some((c) => c.type === params.type)) {
    return state;
  }
  const crisis: ActiveCrisis = {
    id: `crisis-${params.type}-${state.day}`,
    type: params.type,
    title: params.title,
    descriptionFr: params.descriptionFr,
    scale: params.scale,
    severity: clamp(Math.round(params.severity), 10, 100),
    startedDay: state.day,
    regionCodes: params.regionCodes,
    countryCodes: params.countryCodes,
    parisHubId: params.parisHubId,
    sourceDecisionTitle: params.sourceDecisionTitle,
  };

  return {
    ...state,
    activeCrises: [crisis, ...state.activeCrises],
    newsFeed: [
      {
        id: `news-crisis-${crisis.id}`,
        day: state.day,
        date: state.currentDate,
        title: `ALERTE CRISE : ${crisis.title}`,
        bodyFr: crisis.descriptionFr,
        severity: 'critical' as const,
        scale: crisis.scale,
        targetCode: crisis.regionCodes[0] ?? crisis.parisHubId ?? crisis.countryCodes?.[0],
        read: false,
      },
      ...state.newsFeed,
    ].slice(0, 80),
    chronicle: [
      {
        id: `chr-crisis-${crisis.id}`,
        day: state.day,
        date: state.currentDate,
        category: 'crisis' as const,
        title: crisis.title,
        detailFr: crisis.descriptionFr,
        causeRef: crisis.sourceDecisionTitle,
      },
      ...state.chronicle,
    ].slice(0, 250),
    lastSatiricalIssue: generateSatiricalPressIssue({
      ...state,
      activeCrises: [crisis, ...state.activeCrises],
    }),
    lastAudioCue: 'crisis_alert' as const,
  };
}

/**
 * Evaluates daily systemic cascades, delayed consequences, rumors, and stochastic disasters.
 */
export function processDailyCrisesAndEvents(state: GameState): GameState {
  let next = state;
  const diff = getDifficultyConfig(next.difficulty);

  // 1. Trigger due delayed effects
  const due = next.delayedEffects.filter((e) => e.triggerDay <= next.day);
  const remaining = next.delayedEffects.filter((e) => e.triggerDay > next.day);
  if (due.length > 0) {
    next = { ...next, delayedEffects: remaining };
    for (const eff of due) {
      next = applyMetricDelta(next, eff.deltas);
      next = {
        ...next,
        chronicle: [
          {
            id: `chr-delayed-${eff.id}-${next.day}`,
            day: next.day,
            date: next.currentDate,
            category: 'consequence' as const,
            title: `Conséquence : ${eff.sourceTitle}`,
            detailFr: eff.descriptionFr,
            causeRef: eff.sourceTitle,
            deltas: eff.deltas,
          },
          ...next.chronicle,
        ].slice(0, 250),
      };
      if (eff.spawnCrisisType) {
        next = spawnCrisis(next, {
          type: eff.spawnCrisisType,
          title:
            eff.spawnCrisisType === 'gilets_jaunes'
              ? 'Retour des Gilets Jaunes'
              : eff.spawnCrisisType === 'incendies'
                ? 'Méga-incendies multi-régions'
                : 'Crise nationale',
          descriptionFr: eff.descriptionFr,
          scale: 'national' as const,
          severity: Math.round(62 * diff.crisisSeverityMultiplier),
          regionCodes: eff.spawnCrisisRegionCodes ?? ['76', '93', '75'],
          sourceDecisionTitle: eff.sourceTitle,
        });
      }
    }
  }

  // 2. Hard-gated Pandemic check (ONLY Difficile & Extrême, scheduled ~20% at init)
  if (
    diff.pandemicEligible &&
    next.pandemicScheduledDay !== null &&
    !next.pandemicTriggered &&
    next.day >= next.pandemicScheduledDay
  ) {
    const decision: PendingDecision = {
      id: `dec-pandemic-${next.day}`,
      mode: 'guided',
      title: 'Alerte OMS : Nouvelle pandémie respiratoire',
      subtitleFr: 'Crise sanitaire majeure — Arbitrage immédiat requis',
      bodyFr:
        'Un nouveau pathogène hautement transmissible sature déjà plusieurs CHU. Votre ministre de la Santé demande une stratégie immédiate.',
      speakerFr: 'Conseil scientifique & Santé publique',
      scale: 'national' as const,
      targetCode: '11',
      isBlocking: true,
      allowFreeTextHybrid: true,
      analysisMode: 'DECISION',
      createdDay: next.day,
      choices: [
        {
          id: 'lockdown',
          labelFr: 'Confinement national & plan blanc hôpitaux',
          descriptionFr: 'Freine vite la contagion mais frappe l’économie et la tension sociale.',
          deltas: { santePublique: 12, economie: -11, financesPubliques: -8, tensionSociale: 10 },
          riskTag: 'eleve',
          specialEffect: 'lockdown_pandemic',
        },
        {
          id: 'targeted',
          labelFr: 'Mesures ciblées, tests massifs & vaccination volontaire',
          descriptionFr: 'Préserve l’activité économique mais laisse la pression hospitalière élevée.',
          deltas: { santePublique: 4, economie: -3, financesPubliques: -5, popularite: 2 },
          riskTag: 'modere',
          specialEffect: 'targeted_pandemic',
        },
        {
          id: 'laissez_faire',
          labelFr: 'Éviter toute restriction pour sauver la croissance',
          descriptionFr: 'Risque sanitaire critique sur l’hôpital public et la popularité.',
          deltas: { santePublique: -14, economie: 2, popularite: -9, tensionSociale: 8 },
          riskTag: 'critique',
        },
      ],
    };
    next = spawnCrisis(
      {
        ...next,
        pandemicTriggered: true,
        pendingDecisions: [decision, ...next.pendingDecisions],
      },
      {
        type: 'pandemie',
        title: 'Pandémie nationale (Alerte rouge)',
        descriptionFr:
          'Une crise sanitaire exceptionnelle frappe le pays. Les hôpitaux activent le Plan Blanc.',
        scale: 'national' as const,
        severity: 85,
        regionCodes: ['11', '84', '93', '32'],
      },
    );
  }

  // 3. Systemic cascade: Tax Hike Heat / High Social Tension -> Gilets Jaunes
  if (
    (next.presidency.fiscal.taxHikeHeat >= 35 || next.indicators.tensionSociale >= 72) &&
    !next.activeCrises.some((c) => c.type === 'gilets_jaunes')
  ) {
    next = spawnCrisis(next, {
      type: 'gilets_jaunes',
      title: 'Retour des Gilets Jaunes & blocages nationaux',
      descriptionFr:
        'La colère fiscale et sociale embrase les ronds-points dans tout le pays. Les cortèges convergent vers Paris.',
      scale: 'national' as const,
      severity: Math.round(68 * diff.crisisSeverityMultiplier),
      regionCodes: ['32', '76', '75', '84', '11'],
      parisHubId: 'republique_concorde',
      sourceDecisionTitle: 'Pression fiscale et tension sociale',
    });
  }

  // 4. Systemic cascade: Severe Drought -> Wildfires
  const activeDrought = next.activeCrises.find((c) => c.type === 'secheresse');
  if (
    activeDrought &&
    next.day - activeDrought.startedDay >= 6 &&
    !next.activeCrises.some((c) => c.type === 'incendies')
  ) {
    next = spawnCrisis(next, {
      type: 'incendies',
      title: 'Méga-incendies en chaîne (Sud & Ouest)',
      descriptionFr:
        'La sécheresse extrême déclenche de violents feux de forêt en Nouvelle-Aquitaine, Occitanie et PACA.',
      scale: 'national' as const,
      severity: Math.round(74 * diff.crisisSeverityMultiplier),
      regionCodes: ['75', '76', '93', '94'],
      sourceDecisionTitle: activeDrought.title,
    });
  }

  // 5. Rumor lifecycle (3 stages tied to simulation speed: faster speed = faster escalation!)
  const speedPenalty = next.speed >= 3 ? 2 : 1;
  const updatedRumors: ActiveRumor[] = [];
  for (const rumor of next.activeRumors) {
    if (rumor.suppressed) continue;
    const daysLeft = rumor.daysUntilEscalation - speedPenalty;
    if (daysLeft <= 0 && rumor.stage < 3) {
      const nextStage = (rumor.stage + 1) as 2 | 3;
      const stageLabel = nextStage === 2 ? 'Polémique médiatique' : 'Scandale d’État';
      next = applyMetricDelta(next, {
        popularite: nextStage === 3 ? -6 : -2,
        credibilite: nextStage === 3 ? -7 : -3,
      });
      next = {
        ...next,
        newsFeed: [
          {
            id: `news-rumor-${rumor.id}-s${nextStage}-${next.day}`,
            day: next.day,
            date: next.currentDate,
            title: `${stageLabel} : ${rumor.title}`,
            bodyFr:
              nextStage === 3
                ? 'Faute d’avoir été étouffée à temps, la rumeur explose en Une de toute la presse !'
                : 'Les chaînes d’info en continu reprennent la rumeur en boucle.',
            severity: (nextStage === 3 ? 'critical' : 'warning') as 'critical' | 'warning',
            scale: 'paris' as const,
            targetCode: 'studios_tv',
            isSatiricalPress: nextStage === 3,
            read: false,
          },
          ...next.newsFeed,
        ].slice(0, 80),
        lastAudioCue: 'rumor' as const,
      };
      updatedRumors.push({
        ...rumor,
        stage: nextStage,
        daysUntilEscalation: Math.max(2, Math.round(4 * diff.rumorTtlMultiplier)),
      });
    } else {
      updatedRumors.push({
        ...rumor,
        daysUntilEscalation: Math.max(1, daysLeft),
      });
    }
  }
  next = { ...next, activeRumors: updatedRumors };

  // 6. Stochastic natural disasters & rumors (deterministic via PRNG)
  if (next.day > 5 && next.day % 7 === 0) {
    const rollRumor = nextChance(next.prngState, 0.22 * diff.crisisFrequencyMultiplier);
    next = { ...next, prngState: rollRumor.nextState };
    if (rollRumor.value && next.activeRumors.length < 2) {
      const rumorTemplates = [
        {
          title: 'Note interne fuitée sur la fiscalité',
          summaryFr: 'Un document de travail évoquant une hausse cachée d’impôts circule dans les rédactions.',
        },
        {
          title: 'Dîner secret d’un conseiller dans un palace',
          summaryFr: 'Le Volatile Déchaîné prépare un papier acide sur les frais de représentation.',
        },
        {
          title: 'Tensions en coulisses au sommet',
          summaryFr: 'Des confidences anonymes évoquent un désaccord stratégique majeur dans votre équipe.',
        },
      ];
      const pick = pickOne(next.prngState, rumorTemplates);
      next = { ...next, prngState: pick.nextState };
      const newRumor: ActiveRumor = {
        id: `rumor-${next.day}`,
        title: pick.value.title,
        summaryFr: pick.value.summaryFr,
        stage: 1,
        createdDay: next.day,
        daysUntilEscalation: Math.max(2, Math.round(5 * diff.rumorTtlMultiplier)),
        severity: 40,
        suppressed: false,
      };
      next = {
        ...next,
        activeRumors: [newRumor, ...next.activeRumors],
        lastAudioCue: 'rumor' as const,
      };
    }
  }

  // Stochastic climate disasters (Floods or Severe Drought -> Wildfires)
  if (next.day > 12 && next.day % 19 === 0 && next.activeCrises.length < 2) {
    const rollDisaster = nextFloat(next.prngState);
    next = { ...next, prngState: rollDisaster.nextState };
    if (rollDisaster.value < 0.28 * diff.crisisFrequencyMultiplier) {
      const isFlood = rollDisaster.value < 0.14 * diff.crisisFrequencyMultiplier;
      if (isFlood) {
        const regPick = pickOne(next.prngState, FRENCH_REGIONS.slice(0, 12));
        next = { ...next, prngState: regPick.nextState };
        const orsecDecision: PendingDecision = {
          id: `dec-orsec-${next.day}`,
          mode: 'consequence',
          title: `Inondations majeures en ${regPick.value.name}`,
          subtitleFr: 'Réponse en conséquence — Déclenchement obligatoire du Plan ORSEC',
          bodyFr:
            'Des crues historiques submergent plusieurs communes. La sécurité civile exige la signature immédiate du décret ORSEC et du fonds de catastrophe naturelle.',
          speakerFr: 'Préfet & Sécurité civile (Beauvau)',
          scale: 'national' as const,
          targetCode: regPick.value.code,
          isBlocking: true,
          createdDay: next.day,
          choices: [
            {
              id: 'orsec_sign',
              labelFr: 'Activer le Plan ORSEC et débloquer le fonds d’urgence',
              descriptionFr: 'Action constitutionnelle et logistique indispensable.',
              deltas: { financesPubliques: -3, popularite: 3, securite: 2, ecologie: -2 },
              specialEffect: 'launch_orsec',
            },
          ],
        };
        next = spawnCrisis(
          { ...next, pendingDecisions: [orsecDecision, ...next.pendingDecisions] },
          {
            type: 'inondations',
            title: `Inondations majeures (${regPick.value.name})`,
            descriptionFr: `Des crues exceptionnelles frappent ${regPick.value.name}. Plan ORSEC requis.`,
            scale: 'national' as const,
            severity: Math.round(62 * diff.crisisSeverityMultiplier),
            regionCodes: [regPick.value.code],
          },
        );
      } else {
        next = spawnCrisis(next, {
          type: 'secheresse',
          title: 'Sécheresse extrême & alerte canicule',
          descriptionFr:
            'Un dôme de chaleur persistant assèche les nappes phréatiques. Risque critique de méga-incendies.',
          scale: 'national' as const,
          severity: Math.round(58 * diff.crisisSeverityMultiplier),
          regionCodes: ['76', '93', '75'],
        });
      }
    }
  }

  // 7. Weekly satirical press refresh
  if (next.day % 7 === 0) {
    next = {
      ...next,
      lastSatiricalIssue: generateSatiricalPressIssue(next),
    };
  }

  // 8. Ongoing crisis wear on indicators
  if (next.activeCrises.length > 0) {
    let popWear = 0;
    let tensionWear = 0;
    for (const c of next.activeCrises) {
      if (c.type === 'gilets_jaunes' || c.type === 'emeutes') {
        popWear -= 0.4;
        tensionWear += 0.5;
      } else if (c.type === 'pandemie') {
        popWear -= 0.3;
      }
    }
    if (popWear !== 0 || tensionWear !== 0) {
      next = applyMetricDelta(next, {
        popularite: popWear,
        tensionSociale: tensionWear,
      });
    }
  }

  return next;
}
