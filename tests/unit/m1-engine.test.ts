import { describe, it, expect, beforeEach } from 'vitest';
import {
  addDaysIso,
  advanceDayBase,
  applyBaseAction,
  applyMetricDelta,
  buildInitialParrainages,
  clearPhaseModulesForTest,
  COUR_CASSATION_DATE,
  createInitialGameState,
  diffDaysIso,
  evaluateAutoPause,
  formatDateFr,
  formatShortDateFr,
  FRENCH_REGIONS,
  getDifficultyConfig,
  getRegisteredPhaseModules,
  INITIAL_DIPLOMACY_DOSSIERS,
  isDecisionAction,
  isPandemicEligible,
  isValidGameState,
  isValidPendingDecision,
  MILESTONE_DATES,
  nextChance,
  nextFloat,
  nextInt,
  normalizeSeed,
  PARIS_POWER_HUBS,
  PARRAINAGES_MAX_PER_DEPT,
  parseSeed,
  pickOne,
  registerPhaseModule,
  rollPandemicSchedule,
  runPhaseDayAdvance,
  DEFAULT_AUTO_PAUSE,
} from '../../src/engine';
import type { GameAction, PendingDecision } from '../../src/engine/types';
import { getAllRealNamesForAudit } from '../../src/data/personRegistry';

describe('M1 Core Pure Engine', () => {
  beforeEach(() => {
    clearPhaseModulesForTest();
  });

  describe('PRNG & Seed Determinism', () => {
    it('normalizes edge seeds and parses numeric/string seeds deterministically', () => {
      expect(normalizeSeed(0)).not.toBe(0);
      expect(normalizeSeed(Number.NaN)).not.toBe(0);
      expect(normalizeSeed(Number.POSITIVE_INFINITY)).not.toBe(0);

      expect(parseSeed(2027)).toBe(parseSeed('2027'));
      expect(parseSeed('campagne-2027')).toBe(parseSeed('campagne-2027'));
      expect(parseSeed('campagne-2027')).not.toBe(parseSeed('autre-seed'));
      expect(parseSeed('', 2027)).toBe(normalizeSeed(2027));
      expect(parseSeed(null, 2027)).toBe(normalizeSeed(2027));
    });

    it('reproduces identical sequences from serialized state and handles nextInt/nextChance/pickOne bounds', () => {
      const s0 = parseSeed(2027);
      const a1 = nextFloat(s0);
      const a2 = nextFloat(a1.nextState);

      const b1 = nextFloat(s0);
      const b2 = nextFloat(b1.nextState);
      expect(a1).toEqual(b1);
      expect(a2).toEqual(b2);

      // Reversed bounds in nextInt stay safely inside [3, 7]
      let cur = s0;
      for (let i = 0; i < 50; i += 1) {
        const res = nextInt(cur, 7, 3);
        expect(res.value).toBeGreaterThanOrEqual(3);
        expect(res.value).toBeLessThanOrEqual(7);
        cur = res.nextState;
      }

      // Edge probabilities
      for (let i = 1; i <= 30; i += 1) {
        expect(nextChance(normalizeSeed(i), 0).value).toBe(false);
        expect(nextChance(normalizeSeed(i), 1).value).toBe(true);
      }

      expect(() => pickOne(s0, [])).toThrow();
      expect(['a', 'b', 'c']).toContain(pickOne(s0, ['a', 'b', 'c']).value);

      // Non-finite bounds in nextInt throw RangeError instead of silently returning NaN
      expect(() => nextInt(s0, Number.NaN, 10)).toThrow(RangeError);
      expect(() => nextInt(s0, 0, Number.POSITIVE_INFINITY)).toThrow(RangeError);
      expect(() => nextInt(s0, Number.NEGATIVE_INFINITY, 5)).toThrow(RangeError);
    });
  });

  describe('Difficulties & Hard Invariant F-07 (Pandemic Gate)', () => {
    it('verifies eligibility flags on all 4 difficulty modes', () => {
      expect(isPandemicEligible('facile')).toBe(false);
      expect(isPandemicEligible('moyen')).toBe(false);
      expect(isPandemicEligible('difficile')).toBe(true);
      expect(isPandemicEligible('extreme')).toBe(true);

      expect(getDifficultyConfig('facile').pandemicProbability).toBe(0);
      expect(getDifficultyConfig('moyen').pandemicProbability).toBe(0);
      expect(getDifficultyConfig('difficile').pandemicProbability).toBe(0.2);
      expect(getDifficultyConfig('extreme').pandemicProbability).toBe(0.2);
    });

    it('enforces F-07 across 1,000 seeds per difficulty: 0/1000 facile & moyen, 150-250/1000 difficile & extreme', () => {
      let facileHits = 0;
      let moyenHits = 0;
      let difficileHits = 0;
      let extremeHits = 0;

      for (let seed = 1; seed <= 1000; seed += 1) {
        const norm = normalizeSeed(seed);
        const f = rollPandemicSchedule('facile', norm);
        const m = rollPandemicSchedule('moyen', norm);
        const d = rollPandemicSchedule('difficile', norm);
        const e = rollPandemicSchedule('extreme', norm);

        if (f.value !== null) facileHits += 1;
        if (m.value !== null) moyenHits += 1;
        if (d.value !== null) {
          difficileHits += 1;
          expect(d.value).toBeGreaterThanOrEqual(220);
          expect(d.value).toBeLessThanOrEqual(1550);
        }
        if (e.value !== null) {
          extremeHits += 1;
          expect(e.value).toBeGreaterThanOrEqual(220);
          expect(e.value).toBeLessThanOrEqual(1550);
        }
      }

      expect(facileHits).toBe(0);
      expect(moyenHits).toBe(0);
      expect(difficileHits).toBeGreaterThanOrEqual(150);
      expect(difficileHits).toBeLessThanOrEqual(250);
      expect(extremeHits).toBeGreaterThanOrEqual(150);
      expect(extremeHits).toBeLessThanOrEqual(250);
    });
  });

  describe('Decision Mode Invariants (isValidPendingDecision)', () => {
    const baseDecision = {
      id: 'dec-1',
      title: 'Arbitrage budgétaire',
      subtitleFr: 'Bercy',
      bodyFr: 'Choisissez votre cap.',
      scale: 'national' as const,
      isBlocking: false,
      createdDay: 5,
    };

    const makeChoice = (id: string) => ({
      id,
      labelFr: `Choix ${id}`,
      descriptionFr: 'Description',
      deltas: {},
    });

    it('enforces guided (2..4 unique choices), consequence (1 blocking non-hybrid), and free_text (0 choices)', () => {
      expect(
        isValidPendingDecision({
          ...baseDecision,
          mode: 'guided',
          choices: [makeChoice('a'), makeChoice('b')],
        }),
      ).toBe(true);
      expect(
        isValidPendingDecision({
          ...baseDecision,
          mode: 'guided',
          choices: [makeChoice('a'), makeChoice('b'), makeChoice('c'), makeChoice('d')],
        }),
      ).toBe(true);
      // Invalid guided counts & duplicate IDs
      expect(
        isValidPendingDecision({
          ...baseDecision,
          mode: 'guided',
          choices: [makeChoice('a')],
        }),
      ).toBe(false);
      expect(
        isValidPendingDecision({
          ...baseDecision,
          mode: 'guided',
          choices: [makeChoice('a'), makeChoice('b'), makeChoice('c'), makeChoice('d'), makeChoice('e')],
        }),
      ).toBe(false);
      expect(
        isValidPendingDecision({
          ...baseDecision,
          mode: 'guided',
          choices: [makeChoice('dup'), makeChoice('dup')],
        }),
      ).toBe(false);

      // Consequence mode
      expect(
        isValidPendingDecision({
          ...baseDecision,
          mode: 'consequence',
          isBlocking: true,
          allowFreeTextHybrid: false,
          choices: [makeChoice('only')],
        }),
      ).toBe(true);
      expect(
        isValidPendingDecision({
          ...baseDecision,
          mode: 'consequence',
          isBlocking: false,
          choices: [makeChoice('only')],
        }),
      ).toBe(false);
      expect(
        isValidPendingDecision({
          ...baseDecision,
          mode: 'consequence',
          isBlocking: true,
          allowFreeTextHybrid: true,
          choices: [makeChoice('only')],
        }),
      ).toBe(false);
      expect(
        isValidPendingDecision({
          ...baseDecision,
          mode: 'consequence',
          isBlocking: true,
          choices: [makeChoice('a'), makeChoice('b')],
        }),
      ).toBe(false);

      // Free text mode
      expect(
        isValidPendingDecision({
          ...baseDecision,
          mode: 'free_text',
          choices: [],
        }),
      ).toBe(true);
      expect(
        isValidPendingDecision({
          ...baseDecision,
          mode: 'free_text',
          choices: [makeChoice('a')],
        }),
      ).toBe(false);
    });
  });

  describe('Calendar, Formatting & Auto-Pause Rules (clock.ts)', () => {
    it('handles UTC calendar arithmetic including leap years and clean French dates', () => {
      expect(addDaysIso('2027-02-28', 1)).toBe('2027-03-01');
      expect(addDaysIso('2028-02-28', 1)).toBe('2028-02-29');
      expect(addDaysIso('2028-02-29', 1)).toBe('2028-03-01');
      expect(diffDaysIso('2027-01-04', '2027-04-18')).toBe(104);

      expect(formatDateFr('2027-01-04')).toBe('4 janvier 2027');
      expect(formatShortDateFr('2027-05-02')).toBe('2 mai 2027');
      expect(formatShortDateFr('2027-03-04')).toBe('4 mars 2027');
      expect(formatShortDateFr('2027-06-15')).toBe('15 juin 2027');
      expect(formatShortDateFr('2027-01-04')).toBe('4 janv. 2027');
    });

    it('pauses on consequence decisions even at Ultra speed, on milestones, and diffs appended crises by ID', () => {
      const prev = createInitialGameState({ seed: 2027, difficulty: 'moyen' });

      // Consequence decision ALWAYS pauses even with speed=4 and isBlocking=false (defense-in-depth)
      const consequenceDecision: PendingDecision = {
        id: 'dec-art50',
        mode: 'consequence',
        title: 'Motion de censure adoptée (Art. 50)',
        subtitleFr: 'Matignon',
        bodyFr: 'Démission obligatoire.',
        scale: 'paris',
        isBlocking: false,
        choices: [{ id: 'accept', labelFr: 'Accepter', descriptionFr: 'Art. 50', deltas: {} }],
        createdDay: 1,
      };
      const nextConsequence = {
        ...prev,
        speed: 4 as const,
        pendingDecisions: [consequenceDecision],
      };
      const resConsequence = evaluateAutoPause(prev, nextConsequence, DEFAULT_AUTO_PAUSE);
      expect(resConsequence.shouldPause).toBe(true);
      expect(resConsequence.reason).toContain('Motion de censure');

      // Milestone date pauses when onMilestoneDate=true
      const nextMilestone = {
        ...prev,
        day: 67,
        currentDate: '2027-03-12',
        speed: 2 as const,
      };
      const resMilestone = evaluateAutoPause(prev, nextMilestone, DEFAULT_AUTO_PAUSE);
      expect(resMilestone.shouldPause).toBe(true);
      expect(resMilestone.reason).toContain('500 parrainages');

      // Rumor pauses at speed 2, skips at speed 3
      const withRumor = {
        ...prev,
        day: 2,
        currentDate: '2027-01-06',
        activeRumors: [
          {
            id: 'rum-1',
            title: 'Fuite budgétaire',
            summaryFr: 'Rumeur',
            stage: 1 as const,
            createdDay: 2,
            daysUntilEscalation: 4,
            severity: 35,
            suppressed: false,
          },
        ],
      };
      expect(evaluateAutoPause(prev, { ...withRumor, speed: 2 }, DEFAULT_AUTO_PAUSE).shouldPause).toBe(
        true,
      );
      expect(evaluateAutoPause(prev, { ...withRumor, speed: 3 }, DEFAULT_AUTO_PAUSE).shouldPause).toBe(
        false,
      );

      // Appended crisis is found by ID diff (not blindly index [0])
      const prevWithOldCrisis = {
        ...prev,
        activeCrises: [
          {
            id: 'crisis-old',
            type: 'manifestations' as const,
            title: 'Ancienne crise',
            descriptionFr: 'Desc',
            scale: 'national' as const,
            severity: 30,
            startedDay: 1,
            regionCodes: ['11'],
          },
        ],
      };
      const nextAppendedCrisis = {
        ...prevWithOldCrisis,
        speed: 4 as const,
        activeCrises: [
          ...prevWithOldCrisis.activeCrises,
          {
            id: 'crisis-new',
            type: 'incendies' as const,
            title: 'Méga-feux',
            descriptionFr: 'Desc',
            scale: 'national' as const,
            severity: 80,
            startedDay: 5,
            regionCodes: ['93'],
          },
        ],
      };
      const crisisEval = evaluateAutoPause(prevWithOldCrisis, nextAppendedCrisis, DEFAULT_AUTO_PAUSE);
      expect(crisisEval.shouldPause).toBe(true);
      expect(crisisEval.reason).toContain('Méga-feux');
    });

    it('detects same-tick expiry/resolve + new spawn for crises, pendingDecisions (incl. advanceDayBase), and rumors', () => {
      const base = createInitialGameState({ seed: 2027, difficulty: 'moyen' });

      // 1. Same-tick crisis resolution + new spawn (length 1 -> 1 and 2 -> 1)
      const prevTwoCrises = {
        ...base,
        speed: 4 as const,
        activeCrises: [
          {
            id: 'c-old-1',
            type: 'manifestations' as const,
            title: 'Ancienne manif',
            descriptionFr: 'Desc',
            scale: 'national' as const,
            severity: 40,
            startedDay: 1,
            regionCodes: ['11'],
          },
          {
            id: 'c-old-2',
            type: 'emeutes' as const,
            title: 'Anciennes émeutes',
            descriptionFr: 'Desc',
            scale: 'national' as const,
            severity: 35,
            startedDay: 2,
            regionCodes: ['32'],
          },
        ],
      };
      const nextOneNewCrisis = {
        ...prevTwoCrises,
        activeCrises: [
          {
            id: 'c-new-critical',
            type: 'inondations' as const,
            title: 'Crues majeures',
            descriptionFr: 'Desc',
            scale: 'national' as const,
            severity: 72,
            startedDay: 6,
            regionCodes: ['76'],
          },
        ],
      };
      const crisisSameTick = evaluateAutoPause(prevTwoCrises, nextOneNewCrisis, DEFAULT_AUTO_PAUSE);
      expect(crisisSameTick.shouldPause).toBe(true);
      expect(crisisSameTick.reason).toContain('Crues majeures');

      // 2. Same-tick rumor expiry + new spawn (length 1 -> 1)
      const prevOneRumor = {
        ...base,
        speed: 2 as const,
        activeRumors: [
          {
            id: 'rum-old',
            title: 'Ancienne rumeur',
            summaryFr: 'Desc',
            stage: 1 as const,
            createdDay: 1,
            daysUntilEscalation: 2,
            severity: 25,
            suppressed: false,
          },
        ],
      };
      const nextReplacedRumor = {
        ...prevOneRumor,
        activeRumors: [
          {
            id: 'rum-new',
            title: 'Nouvelle fuite',
            summaryFr: 'Desc',
            stage: 1 as const,
            createdDay: 5,
            daysUntilEscalation: 3,
            severity: 40,
            suppressed: false,
          },
        ],
      };
      expect(evaluateAutoPause(prevOneRumor, nextReplacedRumor, DEFAULT_AUTO_PAUSE).shouldPause).toBe(true);
      expect(
        evaluateAutoPause(prevOneRumor, { ...nextReplacedRumor, speed: 3 }, DEFAULT_AUTO_PAUSE).shouldPause,
      ).toBe(false);

      // 3. End-to-end advanceDayBase: old non-blocking decision expires on day 6 while module spawns a new one
      const expiringDecision: PendingDecision = {
        id: 'dec-expiring-day-5',
        mode: 'guided',
        title: 'Ancienne invitation',
        subtitleFr: 'Campagne',
        bodyFr: 'Expire jour 5',
        scale: 'national',
        isBlocking: false,
        expiresDay: 5,
        choices: [
          { id: 'a', labelFr: 'Oui', descriptionFr: 'Oui', deltas: {} },
          { id: 'b', labelFr: 'Non', descriptionFr: 'Non', deltas: {} },
        ],
        createdDay: 1,
      };
      const spawnedDecision: PendingDecision = {
        id: 'dec-spawned-day-6',
        mode: 'guided',
        title: 'Nouvel arbitrage budgétaire',
        subtitleFr: 'Bercy',
        bodyFr: 'Apparu jour 6',
        scale: 'national',
        isBlocking: false,
        choices: [
          { id: 'a', labelFr: 'Option A', descriptionFr: 'A', deltas: {} },
          { id: 'b', labelFr: 'Option B', descriptionFr: 'B', deltas: {} },
        ],
        createdDay: 6,
      };

      registerPhaseModule({
        id: 'campaign',
        handlesPhases: ['campaign'],
        onDayAdvance: (st) => ({
          ...st,
          pendingDecisions: [...st.pendingDecisions, spawnedDecision],
        }),
        onAction: () => null,
      });

      const day5State = {
        ...base,
        day: 5,
        currentDate: '2027-01-09',
        speed: 2 as const,
        pendingDecisions: [expiringDecision],
      };
      const day6State = advanceDayBase(day5State, DEFAULT_AUTO_PAUSE);
      expect(day6State.pendingDecisions.map((d) => d.id)).toEqual(['dec-spawned-day-6']);
      expect(day6State.speed).toBe(0);
      expect(day6State.pausedReason).toContain('Nouvel arbitrage budgétaire');
    });
  });

  describe('Runtime Registry & Base Reducer (runtime.ts)', () => {
    it('registers phase modules idempotently and avoids double-ticking on phase change', () => {
      let campaignCalls = 0;
      let presidencyCalls = 0;

      registerPhaseModule({
        id: 'campaign',
        handlesPhases: ['campaign'],
        onDayAdvance: (st) => {
          campaignCalls += 1;
          return { ...st, phase: 'presidency' };
        },
        onAction: () => null,
      });
      registerPhaseModule({
        id: 'campaign',
        handlesPhases: ['campaign'],
        onDayAdvance: (st) => {
          campaignCalls += 1;
          return { ...st, phase: 'presidency' };
        },
        onAction: () => null,
      });
      registerPhaseModule({
        id: 'presidency',
        handlesPhases: ['presidency'],
        onDayAdvance: (st) => {
          presidencyCalls += 1;
          return st;
        },
        onAction: () => null,
      });

      expect(getRegisteredPhaseModules()).toHaveLength(2);
      const state = createInitialGameState({ seed: 2027 });
      const next = runPhaseDayAdvance(state);
      expect(next.phase).toBe('presidency');
      expect(campaignCalls).toBe(1);
      expect(presidencyCalls).toBe(0);
    });

    it('classifies decision actions accurately and blocks day advance / unpause on blocking decisions', () => {
      const passive: GameAction[] = [
        { type: 'ADVANCE_DAY' },
        { type: 'SET_SPEED', speed: 2 },
        { type: 'SET_SCALE', scale: 'paris' },
        { type: 'MARK_NEWS_READ' },
      ];
      for (const a of passive) {
        expect(isDecisionAction(a)).toBe(false);
      }

      const decisions: GameAction[] = [
        { type: 'RESOLVE_DECISION', decisionId: 'd1', choiceId: 'c1' },
        { type: 'SUBMIT_FREE_TEXT', text: 'Baisser la TVA', analysisMode: 'DECISION' },
        { type: 'CAMPAIGN_VISIT', regionCode: '11', theme: 'usine' },
        { type: 'DISSOLVE_ASSEMBLEE' },
        { type: 'VOTE_ACTIVE_LAW', use493: true },
        { type: 'DIPLOMACY_ACTION', dossierId: 'ue_budget_mercosur', stance: 'firm' },
      ];
      for (const a of decisions) {
        expect(isDecisionAction(a)).toBe(true);
      }

      const base = createInitialGameState({ seed: 2027 });
      const clamped = applyMetricDelta(base, {
        popularite: 500,
        financesPubliques: -500,
        fondsCampagne: Number.NaN,
      });
      expect(clamped.indicators.popularite).toBe(100);
      expect(clamped.indicators.financesPubliques).toBe(0);
      expect(Number.isFinite(clamped.campaign.fondsCampagne)).toBe(true);
      expect(clamped.campaign.fondsCampagne).toBe(base.campaign.fondsCampagne);

      const blockedState = {
        ...base,
        pendingDecisions: [
          {
            id: 'dec-block',
            mode: 'consequence' as const,
            title: 'Plan ORSEC obligatoire',
            subtitleFr: 'Beauvau',
            bodyFr: 'Activez ORSEC.',
            scale: 'national' as const,
            isBlocking: true,
            choices: [
              { id: 'orsec', labelFr: 'Activer ORSEC', descriptionFr: 'Plan ORSEC', deltas: { securite: 2 } },
            ],
            createdDay: 0,
          },
        ],
      };

      const triedAdvance = advanceDayBase(blockedState);
      expect(triedAdvance.day).toBe(0);
      expect(triedAdvance.speed).toBe(0);

      const triedSpeed = applyBaseAction(blockedState, { type: 'SET_SPEED', speed: 3 });
      expect(triedSpeed.speed).toBe(0);

      const resolved = applyBaseAction(blockedState, {
        type: 'RESOLVE_DECISION',
        decisionId: 'dec-block',
        choiceId: 'orsec',
      });
      expect(resolved.pendingDecisions).toHaveLength(0);
      expect(resolved.indicators.securite).toBe(base.indicators.securite + 2);
    });
  });

  describe('Geo Constants, Initialization & State Validation (init.ts)', () => {
    it('keeps region weights normalized to 1.000 and builds valid initial state with zero hardcoded real names', () => {
      const weightSum = FRENCH_REGIONS.reduce((acc, r) => acc + r.populationWeight, 0);
      expect(weightSum).toBeCloseTo(1.0, 6);
      expect(FRENCH_REGIONS).toHaveLength(18);
      expect(FRENCH_REGIONS.filter((r) => r.isDrom)).toHaveLength(5);
      expect(PARIS_POWER_HUBS).toHaveLength(12);
      expect(INITIAL_DIPLOMACY_DOSSIERS).toHaveLength(8);

      const parrainages = buildInitialParrainages(240, 18);
      expect(parrainages.total).toBe(240);
      expect(parrainages.departmentsCount).toBe(18);
      for (const count of Object.values(parrainages.byDepartment)) {
        expect(count).toBeLessThanOrEqual(PARRAINAGES_MAX_PER_DEPT);
      }

      const state = createInitialGameState({
        seed: 2027,
        difficulty: 'moyen',
        playerName: 'Camille Laurent',
        partyName: 'Cap République',
        programText: "Je veux renforcer l'hôpital public et baisser la TVA sur l'énergie.",
      });

      expect(isValidGameState(state)).toBe(true);
      expect(Object.keys(state.campaign.regionalSupport)).toHaveLength(18);
      expect(state.campaign.rivals).toHaveLength(13);
      expect(state.presidency.assembleeGroups.reduce((s, g) => s + g.seats, 0)).toBe(577);
      expect(Object.keys(state.presidency.cabinet)).toHaveLength(6);
      expect(state.presidency.dossiers).toHaveLength(8);

      // Total poll share = 100.0%
      const totalPoll =
        state.campaign.playerPoll +
        state.campaign.rivals.reduce((acc, r) => acc + r.currentPoll, 0);
      expect(totalPoll).toBeCloseTo(100, 1);

      // Hard invariant: ZERO hardcoded real politician names in serialized initial state
      const serialized = JSON.stringify(state);
      for (const realName of getAllRealNamesForAudit()) {
        expect(serialized).not.toContain(realName);
      }
    });

    it('rejects tampered facile/moyen saves containing pandemic flags (F-07 defense-in-depth)', () => {
      const facileState = createInitialGameState({ seed: 2027, difficulty: 'facile' });
      expect(isValidGameState(facileState)).toBe(true);

      const tamperedScheduled = { ...facileState, pandemicScheduledDay: 400 };
      expect(isValidGameState(tamperedScheduled)).toBe(false);

      const tamperedTriggered = { ...facileState, pandemicTriggered: true };
      expect(isValidGameState(tamperedTriggered)).toBe(false);

      const badDate = { ...facileState, currentDate: '2027-02-31' };
      expect(isValidGameState(badDate)).toBe(false);

      // Neutral milestone label without literal real party acronym
      expect(MILESTONE_DATES[COUR_CASSATION_DATE]).not.toContain('(RN)');
    });

    it('rejects prototype-pollution keys, fractional pandemicScheduledDay, and non-finite campaign/cabinet/fiscal numbers', () => {
      const valid = createInitialGameState({ seed: 2027, difficulty: 'difficile' });
      const validJson = JSON.stringify(valid);

      // Top-level __proto__ and constructor own keys
      const topProto = JSON.parse(`{"__proto__":{"polluted":true},${validJson.slice(1)}`) as unknown;
      expect(isValidGameState(topProto)).toBe(false);

      const topCtor = JSON.parse(
        `{"constructor":{"prototype":{"polluted":true}},${validJson.slice(1)}`,
      ) as unknown;
      expect(isValidGameState(topCtor)).toBe(false);

      // Nested __proto__ own key
      const nestedProto = JSON.parse(
        validJson.replace('"indicators":{', '"indicators":{"__proto__":{"pollutedNested":true},'),
      ) as unknown;
      expect(isValidGameState(nestedProto)).toBe(false);

      // Fractional pandemicScheduledDay
      expect(isValidGameState({ ...valid, pandemicScheduledDay: 300.5 })).toBe(false);

      // NaN / invalid campaign gauges
      expect(
        isValidGameState({
          ...valid,
          campaign: { ...valid.campaign, notoriete: Number.NaN },
        }),
      ).toBe(false);
      expect(
        isValidGameState({
          ...valid,
          campaign: { ...valid.campaign, fondsCampagne: -100 },
        }),
      ).toBe(false);
      expect(
        isValidGameState({
          ...valid,
          campaign: {
            ...valid.campaign,
            parrainages: { ...valid.campaign.parrainages, total: 12.5 },
          },
        }),
      ).toBe(false);

      // Invalid cabinet loyalty
      expect(
        isValidGameState({
          ...valid,
          presidency: {
            ...valid.presidency,
            cabinet: {
              ...valid.presidency.cabinet,
              pm: { ...valid.presidency.cabinet.pm, loyalty: Number.NaN },
            },
          },
        }),
      ).toBe(false);

      // Non-finite fiscal value
      expect(
        isValidGameState({
          ...valid,
          presidency: {
            ...valid.presidency,
            fiscal: { ...valid.presidency.fiscal, deficitPctGdp: Number.POSITIVE_INFINITY },
          },
        }),
      ).toBe(false);
    });
  });
});
