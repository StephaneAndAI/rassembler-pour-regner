import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  E2E_SEEDS,
  FRANCE_METRO_REGION_CODES,
  advanceToDate,
  assertAllGaugesInBounds,
  assertDecisionModeInvariants,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  campaignLocators,
  completeNewGameWizard,
  decisionModalLocators,
  detectVisibleModal,
  feedLocators,
  governanceLocators,
  hudLocators,
  mapLocators,
  openCampaignDrawer,
  openGovernanceTab,
  openNewsFeed,
  openParisHub,
  playCampaignToPresidency,
  selectFranceRegion,
  switchMapScale,
} from '../helpers';
import type { ConsoleGuardHandle } from '../helpers';

const THIRTEEN_REAL_CONTENDERS: readonly string[] = [
  'Marine Le Pen',
  'Jean-Luc Mélenchon',
  'David Lisnard',
  'Raphaël Glucksmann',
  'Édouard Philippe',
  'Éric Zemmour',
  'Bruno Retailleau',
  'Gabriel Attal',
  'Dominique de Villepin',
  'Fabien Roussel',
  'Nicolas Dupont-Aignan',
  'Philippe Poutou',
  'Nathalie Arthaud',
];

async function parseMetricNumber(text: string): Promise<number> {
  const cleaned = text.replace(/\s+/g, '');
  const match = cleaned.match(/(-?\d+(?:[.,]\d+)?)/);
  return match?.[1] ? Number.parseFloat(match[1].replace(',', '.')) : 0;
}

async function readParrainageNumbers(page: Page): Promise<{ total: number; depts: number }> {
  await openCampaignDrawer(page);
  const camp = campaignLocators(page);
  await expect(camp.parrainagesTracker).toBeVisible();
  const totalAttr =
    (await camp.parrainagesTracker.getAttribute('data-total')) ??
    (await camp.parrainagesTotal.getAttribute('data-total'));
  const deptsAttr =
    (await camp.parrainagesTracker.getAttribute('data-depts')) ??
    (await camp.parrainagesDepts.getAttribute('data-depts'));

  const total =
    totalAttr !== null
      ? Number.parseInt(totalAttr, 10)
      : await parseMetricNumber(await camp.parrainagesTotal.innerText());
  const depts =
    deptsAttr !== null
      ? Number.parseInt(deptsAttr, 10)
      : await parseMetricNumber(await camp.parrainagesDepts.innerText());
  return { total, depts };
}

async function readPollsSum(page: Page): Promise<number> {
  const camp = campaignLocators(page);
  if (!(await camp.pollsPanel.isVisible())) {
    await openCampaignDrawer(page);
  }
  await expect(camp.pollsPanel).toBeVisible();
  const texts: string[] = [];
  if (await camp.pollsPlayerRow.isVisible()) {
    texts.push(await camp.pollsPlayerRow.innerText());
  }
  const rowCount = await camp.pollsCandidateRows.count();
  for (let i = 0; i < rowCount; i += 1) {
    texts.push(await camp.pollsCandidateRows.nth(i).innerText());
  }
  let sum = 0;
  for (const rowText of texts) {
    const m = rowText.match(/(\d+(?:[.,]\d+)?)\s*%/);
    if (m?.[1]) {
      sum += Number.parseFloat(m[1].replace(',', '.'));
    }
  }
  return sum;
}

async function reachBetweenRounds(page: Page, seed: number): Promise<void> {
  await completeNewGameWizard(page, {
    seed,
    originProfile: 'maire_de_terrain',
    difficulty: 'facile',
    installClock: true,
    clearStorage: true,
  });

  const hud = hudLocators(page);
  let cursor = 0;
  for (let cycle = 0; cycle < 35; cycle += 1) {
    const phase = await hud.shell.getAttribute('data-phase');
    if (phase === 'between_rounds') {
      return;
    }

    const active = await detectVisibleModal(page);
    if (active?.kind === 'election') {
      await campaignLocators(page).electionContinueBtn.click();
      continue;
    }
    if (active?.kind === 'decision') {
      await decisionModalLocators(page).choiceByIndex(0).click();
      continue;
    }

    const parrainages = await readParrainageNumbers(page);
    await openCampaignDrawer(page);
    const camp = campaignLocators(page);
    if (parrainages.total < 500 || parrainages.depts < 30) {
      if (await camp.mayorsBtn.isEnabled()) {
        await camp.mayorsBtn.click();
        if (await camp.actionSubmitBtn.isVisible()) await camp.actionSubmitBtn.click();
      }
    } else if (cursor % 2 === 0 && (await camp.tvBtn.isEnabled())) {
      await camp.tvBtn.click();
      if (await camp.actionSubmitBtn.isVisible()) await camp.actionSubmitBtn.click();
    } else if (await camp.visitBtn.isEnabled()) {
      await camp.visitBtn.click();
      const regionCode = FRANCE_METRO_REGION_CODES[cursor % FRANCE_METRO_REGION_CODES.length];
      if (regionCode && (await camp.visitRegionSelect.isVisible())) {
        await camp.visitRegionSelect.selectOption(regionCode).catch(() => undefined);
      }
      if (await camp.actionSubmitBtn.isVisible()) await camp.actionSubmitBtn.click();
    }
    cursor += 1;

    const modalAfter = await detectVisibleModal(page);
    if (modalAfter?.kind === 'decision') {
      await decisionModalLocators(page).choiceByIndex(0).click();
    }

    await advanceToDate(page, '2027-04-20', {
      speed: 4,
      modalHandler: async (p, info) => {
        if (info.kind === 'election' || info.kind === 'endgame') return 'stop';
        if (info.kind === 'decision') {
          await decisionModalLocators(p).choiceByIndex(0).click();
        }
        return 'continue';
      },
      stopWhen: async (p) => {
        const ph = await hudLocators(p).shell.getAttribute('data-phase');
        return ph === 'between_rounds' || ph === 'ended';
      },
    });

    const postModal = await detectVisibleModal(page);
    if (postModal?.kind === 'election') {
      await campaignLocators(page).electionContinueBtn.click();
    }
  }

  await expect(hud.shell).toHaveAttribute('data-phase', 'between_rounds');
}

test.describe('Tier 1 — Spec 04 : Campagne Présidentielle 2027 & Élections', () => {
  let consoleGuard: ConsoleGuardHandle;

  test.beforeEach(async ({ page }) => {
    consoleGuard = attachConsoleErrorGuard(page);
  });

  test.afterEach(async () => {
    consoleGuard.assertZeroErrors();
    consoleGuard.detach();
  });

  test('T1-04.1 [F-09] Déplacements & visites régionales sur les 18 régions', async ({ page }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAMPAIGN_2027,
      difficulty: 'facile',
      installClock: false,
      clearStorage: true,
    });

    await openCampaignDrawer(page);
    const camp = campaignLocators(page);
    const budgetBefore = await parseMetricNumber(await camp.budget.innerText());
    const energyBefore = await parseMetricNumber(await camp.energy.innerText());
    const chronicleBefore = await feedLocators(page).chronicleEntries.count();

    await selectFranceRegion(page, '32');
    await openCampaignDrawer(page);
    await camp.visitBtn.click();
    if (await camp.visitRegionSelect.isVisible()) {
      await camp.visitRegionSelect.selectOption('32');
    }
    const themeBtn = camp.visitThemeBtn('usine');
    if (await themeBtn.isVisible()) {
      await themeBtn.click();
    }
    if (await camp.actionSubmitBtn.isVisible()) {
      await camp.actionSubmitBtn.click();
    }

    const dec = decisionModalLocators(page);
    if (await dec.modal.isVisible()) {
      await assertDecisionModeInvariants(page, 'guided');
      await dec.choiceByIndex(0).click();
      await expect(dec.modal).toBeHidden();
    }

    const budgetAfter = await parseMetricNumber(await camp.budget.innerText());
    const energyAfter = await parseMetricNumber(await camp.energy.innerText());
    expect(
      budgetAfter < budgetBefore || energyAfter < energyBefore,
      'Regional visit must deduct campaign budget or energy',
    ).toBe(true);

    await switchMapScale(page, 'national');
    expect(await mapLocators(page).tourArcs.count()).toBeGreaterThanOrEqual(1);
    expect(await feedLocators(page).chronicleEntries.count()).toBeGreaterThan(chronicleBefore);
  });

  test('T1-04.2 [F-10] Rencontres citoyens & corps intermédiaires', async ({ page }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAMPAIGN_2027,
      difficulty: 'facile',
      installClock: false,
      clearStorage: true,
    });

    const chronicleBefore = await feedLocators(page).chronicleEntries.count();
    await openCampaignDrawer(page);
    const camp = campaignLocators(page);
    await expect(camp.meetingBtn).toBeVisible();
    await camp.meetingBtn.click();

    const stakeholderGroup = camp.meetingGroupBtn('agriculteurs');
    if (await stakeholderGroup.isVisible()) {
      await stakeholderGroup.click();
    } else {
      const anyGroup = page.locator('[data-testid^="campaign-meeting-group-"]').first();
      await expect(anyGroup).toBeVisible();
      await anyGroup.click();
    }

    if (await camp.actionSubmitBtn.isVisible()) {
      await camp.actionSubmitBtn.click();
    }

    const dec = decisionModalLocators(page);
    if (await dec.modal.isVisible()) {
      await assertDecisionModeInvariants(page, 'guided');
      await dec.choiceByIndex(0).click();
      await expect(dec.modal).toBeHidden();
    }

    expect(await feedLocators(page).chronicleEntries.count()).toBeGreaterThan(chronicleBefore);
    await assertAllGaugesInBounds(page);
  });

  test('T1-04.3 [F-11] Course aux 500 parrainages de maires (≥ 30 départements, max 50/dép., clôture 12 mars 2027)', async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAMPAIGN_2027,
      originProfile: 'maire_de_terrain',
      difficulty: 'facile',
      installClock: true,
      clearStorage: true,
    });

    const camp = campaignLocators(page);
    const initial = await readParrainageNumbers(page);
    await expect(camp.parrainagesDeadline).toContainText(/12 mars/i);
    await expect(camp.parrainagesMaxDept).toContainText(/50/);

    let current = initial;
    for (let step = 0; step < 25 && (current.total < 500 || current.depts < 30); step += 1) {
      await openCampaignDrawer(page);
      if (await camp.mayorsBtn.isEnabled()) {
        await camp.mayorsBtn.click();
        if (await camp.actionSubmitBtn.isVisible()) {
          await camp.actionSubmitBtn.click();
        }
        const modal = await detectVisibleModal(page);
        if (modal?.kind === 'decision') {
          await decisionModalLocators(page).choiceByIndex(0).click();
        }
      }
      await advanceToDate(page, '2027-03-11', {
        speed: 4,
        autoResolveModals: 'first',
        stopWhen: async (_p, snap) => snap.day >= step * 2 + 2,
      });
      current = await readParrainageNumbers(page);
    }

    expect(current.total, 'Mayor outreach must increment parrainages total').toBeGreaterThan(
      initial.total,
    );
    expect(current.total).toBeGreaterThanOrEqual(500);
    expect(current.depts).toBeGreaterThanOrEqual(30);

    // Advance past March 12 deadline and confirm candidacy validation (not eliminated!)
    await advanceToDate(page, '2027-03-15', {
      speed: 4,
      autoResolveModals: 'first',
    });

    await expect(hudLocators(page).shell).toHaveAttribute('data-phase', 'campaign');
    await expect(camp.parrainagesStatus).toContainText(/valid[ée]|qualifi[ée]|complet/i);
  });

  test('T1-04.4 [F-12] Plateaux télévisés (JT 20h / grande émission)', async ({ page }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAMPAIGN_2027,
      difficulty: 'facile',
      installClock: false,
      clearStorage: true,
    });

    const chronicleBefore = await feedLocators(page).chronicleEntries.count();
    await openParisHub(page, 'studios_tv');

    const map = mapLocators(page);
    if (await map.inspectorActionBtn.isVisible()) {
      await map.inspectorActionBtn.click();
    } else {
      await openCampaignDrawer(page);
      await campaignLocators(page).tvBtn.click();
      if (await campaignLocators(page).actionSubmitBtn.isVisible()) {
        await campaignLocators(page).actionSubmitBtn.click();
      }
    }

    const dec = decisionModalLocators(page);
    await expect(dec.modal).toBeVisible();
    await assertDecisionModeInvariants(page, 'guided');
    await dec.choiceByIndex(0).click();
    await expect(dec.modal).toBeHidden();

    expect(await feedLocators(page).chronicleEntries.count()).toBeGreaterThan(chronicleBefore);
  });

  test('T1-04.5 [F-13] Matinales & interviews radio', async ({ page }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAMPAIGN_2027,
      difficulty: 'facile',
      installClock: false,
      clearStorage: true,
    });

    await openCampaignDrawer(page);
    const camp = campaignLocators(page);
    const tvCostAttr = await camp.tvBtn.getAttribute('data-cost-energy');
    const radioCostAttr = await camp.radioBtn.getAttribute('data-cost-energy');
    if (tvCostAttr && radioCostAttr) {
      expect(Number.parseFloat(radioCostAttr)).toBeLessThan(Number.parseFloat(tvCostAttr));
    }

    const chronicleBefore = await feedLocators(page).chronicleEntries.count();
    await openParisHub(page, 'maison_radio');

    const map = mapLocators(page);
    if (await map.inspectorActionBtn.isVisible()) {
      await map.inspectorActionBtn.click();
    } else {
      await openCampaignDrawer(page);
      await camp.radioBtn.click();
      if (await camp.actionSubmitBtn.isVisible()) {
        await camp.actionSubmitBtn.click();
      }
    }

    const dec = decisionModalLocators(page);
    await expect(dec.modal).toBeVisible();
    await assertDecisionModeInvariants(page, 'guided');
    await dec.choiceByIndex(0).click();
    await expect(dec.modal).toBeHidden();

    expect(await feedLocators(page).chronicleEntries.count()).toBeGreaterThan(chronicleBefore);
  });

  test('T1-04.6 [F-14] Roster des 13 vrais candidats 2027, sondages dynamiques & événement du 4 mars 2027', async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAMPAIGN_2027,
      difficulty: 'facile',
      installClock: true,
      clearStorage: true,
    });

    const camp = campaignLocators(page);
    if (!(await camp.pollsPanel.isVisible())) {
      await openCampaignDrawer(page);
    }
    await expect(camp.pollsPanel).toBeVisible();

    const pollsText = await camp.pollsPanel.innerText();
    for (const candidateName of THIRTEEN_REAL_CONTENDERS) {
      expect(
        pollsText,
        `Expected real 2027 contender "${candidateName}" in PollsBarometerPanel`,
      ).toContain(candidateName);
    }

    const initialSum = await readPollsSum(page);
    expect(initialSum).toBeGreaterThanOrEqual(98.5);
    expect(initialSum).toBeLessThanOrEqual(101.5);

    // Advance past March 4 Cour de cassation ruling event
    await advanceToDate(page, '2027-03-06', {
      speed: 4,
      autoResolveModals: 'first',
    });

    const sumAfterMarch4 = await readPollsSum(page);
    expect(sumAfterMarch4).toBeGreaterThanOrEqual(98.5);
    expect(sumAfterMarch4).toBeLessThanOrEqual(101.5);

    await openNewsFeed(page);
    const feedAndBanner = `${await feedLocators(page).newsPanel.innerText()}\n${
      (await camp.pollsEventBanner.isVisible()) ? await camp.pollsEventBanner.innerText() : ''
    }`;
    expect(feedAndBanner).toMatch(/cassation|4 mars|bardella|le pen/i);
  });

  test('T1-04.7 [F-15] Soirée électorale 1er tour (18 avril 2027) — qualification Top 2 & cas défaite commentée', async ({
    page,
    browser,
  }) => {
    // Sub-case A: Active Facile campaign qualifies for Round 2 on April 18, 2027
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAMPAIGN_2027,
      originProfile: 'maire_de_terrain',
      difficulty: 'facile',
      installClock: true,
      clearStorage: true,
    });

    let round1Qualified = false;
    for (let step = 0; step < 30 && !round1Qualified; step += 1) {
      const modal = await detectVisibleModal(page);
      if (modal?.kind === 'election') {
        const camp = campaignLocators(page);
        await expect(camp.electionModal).toHaveAttribute('data-round', '1');
        await expect(camp.electionModal).toHaveAttribute('data-outcome', 'qualified');
        expect(await camp.electionResultRows.count()).toBeGreaterThanOrEqual(13);
        await camp.electionContinueBtn.click();
        await expect(hudLocators(page).shell).toHaveAttribute('data-phase', 'between_rounds');
        round1Qualified = true;
        break;
      }

      const parrainages = await readParrainageNumbers(page);
      await openCampaignDrawer(page);
      const camp = campaignLocators(page);
      if (parrainages.total < 500 || parrainages.depts < 30) {
        if (await camp.mayorsBtn.isEnabled()) {
          await camp.mayorsBtn.click();
          if (await camp.actionSubmitBtn.isVisible()) await camp.actionSubmitBtn.click();
        }
      } else if (await camp.tvBtn.isEnabled()) {
        await camp.tvBtn.click();
        if (await camp.actionSubmitBtn.isVisible()) await camp.actionSubmitBtn.click();
      }
      const postAct = await detectVisibleModal(page);
      if (postAct?.kind === 'decision') {
        await decisionModalLocators(page).choiceByIndex(0).click();
      }

      await advanceToDate(page, '2027-04-20', {
        speed: 4,
        modalHandler: async (p, info) => {
          if (info.kind === 'election' || info.kind === 'endgame') return 'stop';
          if (info.kind === 'decision') {
            await decisionModalLocators(p).choiceByIndex(0).click();
          }
          return 'continue';
        },
        stopWhen: async (_p, snap) => snap.day >= step * 4 + 4 && snap.dateISO < '2027-04-18',
      });
    }
    expect(round1Qualified).toBe(true);

    // Sub-case B: Passive Extrême campaign ends in commented defeat
    const ctxB = await browser.newContext();
    const pageB = await ctxB.newPage();
    const guardB = attachConsoleErrorGuard(pageB);
    try {
      await completeNewGameWizard(pageB, {
        seed: E2E_SEEDS.DEFEAT_BALLOT,
        originProfile: 'outsider_mediatique',
        difficulty: 'extreme',
        installClock: true,
        clearStorage: true,
      });

      const resB = await advanceToDate(pageB, '2027-04-22', {
        speed: 4,
        autoResolveModals: 'first',
      });
      const govB = governanceLocators(pageB);
      const campB = campaignLocators(pageB);
      if (await campB.electionModal.isVisible()) {
        await expect(campB.electionModal).toHaveAttribute('data-outcome', 'eliminated');
        await campB.electionContinueBtn.click();
      }
      expect(
        resB.stoppedReason === 'game_ended' || (await govB.endGameSummary.isVisible()),
        'Passive Extrême campaign must end in commented elimination',
      ).toBe(true);
      await expect(govB.endGameSummary).toBeVisible();
      await expect(govB.newGameBtn).toBeVisible();
      guardB.assertZeroErrors();
    } finally {
      guardB.detach();
      await ctxB.close();
    }
  });

  test('T1-04.8 [F-16] Entre-deux-tours & Débat télévisé interactif (28 avril 2027)', async ({
    page,
  }) => {
    await reachBetweenRounds(page, E2E_SEEDS.CAMPAIGN_2027);

    const camp = campaignLocators(page);
    await expect(hudLocators(page).shell).toHaveAttribute('data-phase', 'between_rounds');

    // Advance to the April 28 televised debate
    const res = await advanceToDate(page, '2027-04-29', {
      speed: 4,
      modalHandler: async (p, info) => {
        if (info.kind === 'debate' || info.kind === 'endgame') return 'stop';
        if (info.kind === 'decision') {
          await decisionModalLocators(p).choiceByIndex(0).click();
        }
        return 'continue';
      },
    });
    expect(res.lastModal?.kind).toBe('debate');

    await expect(camp.debateModal).toBeVisible();
    await expect(camp.debateOpponent).toBeVisible();
    expect((await camp.debateOpponent.innerText()).trim().length).toBeGreaterThan(2);
    await expect(camp.debateRoundIndicator).toBeVisible();
    await expect(camp.debateMomentum).toBeVisible();

    // Use guided choices AND at least one hybrid free-text rebuttal
    let usedHybridRebuttal = false;
    for (let round = 0; round < 10; round += 1) {
      if (!(await camp.debateModal.isVisible())) break;
      if (await camp.debateFinishBtn.isVisible()) {
        await camp.debateFinishBtn.click();
        break;
      }

      const choiceCount = await camp.debateChoiceButtons.count();
      expect(choiceCount).toBeGreaterThanOrEqual(2);
      expect(choiceCount).toBeLessThanOrEqual(4);

      if (!usedHybridRebuttal && (await camp.debateHybridToggle.isVisible())) {
        await camp.debateHybridToggle.click();
        const hybridInput = decisionModalLocators(page).hybridInput;
        await expect(hybridInput).toBeVisible();
        await hybridInput.fill(
          "Je défends le pouvoir d'achat, l'hôpital public et la souveraineté industrielle française",
        );
        await decisionModalLocators(page).hybridSubmit.click();
        const risk = cabinetRiskLocators(page);
        if (await risk.modal.isVisible()) {
          await risk.confirmBtn.click();
        }
        usedHybridRebuttal = true;
      } else {
        await camp.debateChoiceButtons.first().click();
      }
    }

    expect(usedHybridRebuttal, 'Debate must allow at least one hybrid free-text rebuttal').toBe(
      true,
    );
    await expect(camp.debateModal).toBeHidden();
  });

  test("T1-04.9 [F-17] Soirée électorale 2nd tour (2 mai 2027) & Investiture à l'Élysée (13–14 mai 2027)", async ({
    page,
  }) => {
    await reachBetweenRounds(page, E2E_SEEDS.CAMPAIGN_2027);

    // Advance past Debate (April 28) to Round 2 Election Night (May 2)
    await advanceToDate(page, '2027-05-03', {
      speed: 4,
      modalHandler: async (p, info) => {
        if (info.kind === 'election' || info.kind === 'endgame') return 'stop';
        if (info.kind === 'debate') {
          const c = campaignLocators(p);
          if (await c.debateFinishBtn.isVisible()) {
            await c.debateFinishBtn.click();
          } else {
            await c.debateChoiceButtons.first().click();
          }
          return 'continue';
        }
        if (info.kind === 'decision') {
          await decisionModalLocators(p).choiceByIndex(0).click();
        }
        return 'continue';
      },
    });

    const camp = campaignLocators(page);
    await expect(camp.electionModal).toBeVisible();
    await expect(camp.electionModal).toHaveAttribute('data-round', '2');
    await expect(camp.electionModal).toHaveAttribute('data-outcome', 'elected');

    // Verify 2nd-round percentages sum to ~100%
    const rowCount = await camp.electionResultRows.count();
    expect(rowCount).toBe(2);
    let r2Sum = 0;
    for (let i = 0; i < rowCount; i += 1) {
      const txt = await camp.electionResultRows.nth(i).innerText();
      const m = txt.match(/(\d+(?:[.,]\d+)?)\s*%/);
      if (m?.[1]) {
        r2Sum += Number.parseFloat(m[1].replace(',', '.'));
      }
    }
    expect(r2Sum).toBeGreaterThanOrEqual(99.5);
    expect(r2Sum).toBeLessThanOrEqual(100.5);

    await camp.electionContinueBtn.click();

    // Advance to May 13-14 Investiture passation and complete transition to Presidency
    await playCampaignToPresidency(page, { skipWizard: true, maxCampaignCycles: 15 });

    await expect(hudLocators(page).shell).toHaveAttribute('data-phase', 'presidency');
    const gov = governanceLocators(page);
    await expect(gov.tabs).toBeVisible();

    // Verify carried-over program promises are preserved into Presidency (F-21)
    await openGovernanceTab(page, 'promises');
    await expect(gov.promisesPanel).toBeVisible();
    expect(await gov.promiseRows.count()).toBeGreaterThanOrEqual(3);
    await assertAllGaugesInBounds(page);
  });
});
