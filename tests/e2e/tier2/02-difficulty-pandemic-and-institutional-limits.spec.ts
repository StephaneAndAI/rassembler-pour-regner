import { expect, test } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import {
  E2E_SEEDS,
  advanceSimulatedDays,
  advanceToDate,
  assertDecisionModeInvariants,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  campaignLocators,
  closeSettingsModal,
  completeNewGameWizard,
  decisionModalLocators,
  detectVisibleModal,
  feedLocators,
  governanceLocators,
  gotoApp,
  hudLocators,
  mapLocators,
  openCampaignDrawer,
  openGovernanceTab,
  openSettingsModal,
  playCampaignToPresidency,
  readClockState,
  selectFranceRegion,
  setSimulationSpeed,
  settingsLocators,
  startNewGameFromTitle,
  switchMapScale,
  wizardLocators,
  fillWizardStep1,
  fillWizardStep2,
} from '../helpers';
import type { DifficultyId, ModalInterruptInfo } from '../helpers';

const PANDEMIC_REGEX = /pand[ée]mie|alerte sanitaire majeure|crise sanitaire|confinement national|variant/i;

async function isPandemicVisibleInUi(page: Page): Promise<boolean> {
  const dec = decisionModalLocators(page);
  if (await dec.modal.isVisible()) {
    const category = (await dec.modal.getAttribute('data-category')) ?? '';
    if (/pandemic|pandemie/i.test(category)) {
      return true;
    }
    const text = await dec.modal.innerText();
    if (PANDEMIC_REGEX.test(text)) {
      return true;
    }
  }

  const map = mapLocators(page);
  if (await map.hazardOverlay('pandemic').isVisible()) {
    return true;
  }

  const feed = feedLocators(page);
  if (await feed.newsPanel.isVisible()) {
    const newsText = await feed.newsPanel.innerText();
    if (PANDEMIC_REGEX.test(newsText)) {
      return true;
    }
  }

  if (await feed.chroniclePanel.isVisible()) {
    const chronicleText = await feed.chroniclePanel.innerText();
    if (PANDEMIC_REGEX.test(chronicleText)) {
      return true;
    }
  }

  return false;
}

async function runPandemicScanWindow(
  browser: Browser,
  seed: number,
  difficulty: DifficultyId,
  windowDays: number,
): Promise<{ hitPandemic: boolean; daysAdvanced: number }> {
  const context = await browser.newContext();
  const page = await context.newPage();
  const guard = attachConsoleErrorGuard(page);

  let hitPandemic = false;

  try {
    await completeNewGameWizard(page, {
      seed,
      difficulty,
      originProfile: 'maire_de_terrain',
      installClock: true,
      clearStorage: true,
      dismissOnboardingCodex: true,
    });

    const result = await advanceSimulatedDays(page, windowDays, {
      speed: 4,
      autoResolveModals: 'first',
      resumeAutoPause: true,
      stopWhen: async (p) => {
        if (await isPandemicVisibleInUi(p)) {
          hitPandemic = true;
          return true;
        }
        return false;
      },
      modalHandler: async (p, info: ModalInterruptInfo) => {
        if (info.kind === 'endgame') {
          return 'stop';
        }
        if (await isPandemicVisibleInUi(p)) {
          hitPandemic = true;
          return 'stop';
        }
        if (info.kind === 'decision') {
          await decisionModalLocators(p).choiceByIndex(0).click();
          return 'continue';
        }
        if (info.kind === 'election') {
          await campaignLocators(p).electionContinueBtn.click();
          return 'continue';
        }
        if (info.kind === 'debate') {
          const camp = campaignLocators(p);
          if (await camp.debateFinishBtn.isVisible()) {
            await camp.debateFinishBtn.click();
          } else {
            await camp.debateChoiceButtons.first().click();
          }
          return 'continue';
        }
        if (info.kind === 'cabinet_risk') {
          await cabinetRiskLocators(p).cancelBtn.click();
          return 'continue';
        }
        return 'continue';
      },
    });

    if (!hitPandemic) {
      // Final check on France map hazard layer + chronicle after window completion.
      if (await mapLocators(page).scaleBtn('national').isVisible()) {
        await switchMapScale(page, 'national');
      }
      hitPandemic = await isPandemicVisibleInUi(page);
    }

    guard.assertZeroErrors();
    return { hitPandemic, daysAdvanced: result.daysAdvanced };
  } finally {
    guard.detach();
    await context.close();
  }
}

async function readParrainagesStats(
  page: Page,
): Promise<{ total: number; depts: number; maxDept: number; validated: boolean; statusText: string }> {
  const camp = campaignLocators(page);
  await expect(camp.parrainagesTracker).toBeVisible();

  const [totalAttr, deptsAttr, maxDeptAttr, validatedAttr, totalText, deptsText, maxDeptText, statusText] =
    await Promise.all([
      camp.parrainagesTotal.getAttribute('data-total'),
      camp.parrainagesDepts.getAttribute('data-depts'),
      camp.parrainagesMaxDept.getAttribute('data-max-dept'),
      camp.parrainagesTracker.getAttribute('data-validated'),
      camp.parrainagesTotal.innerText(),
      camp.parrainagesDepts.innerText(),
      camp.parrainagesMaxDept.innerText(),
      camp.parrainagesStatus.innerText(),
    ]);

  const parseNum = (attr: string | null, fallbackText: string): number => {
    if (attr !== null) {
      const n = Number.parseInt(attr, 10);
      if (Number.isFinite(n)) return n;
    }
    const match = fallbackText.match(/\d+/);
    return match ? Number.parseInt(match[0], 10) : 0;
  };

  const total = parseNum(totalAttr, totalText);
  const depts = parseNum(deptsAttr, deptsText);
  const maxDept = parseNum(maxDeptAttr, maxDeptText);
  const validated = validatedAttr === 'true';

  return { total, depts, maxDept, validated, statusText: statusText.trim() };
}

test.describe('Tier 2.2 — Pandémie Twin-Seed & Limites Constitutionnelles de la Ve République', () => {
  test('T2-02.1 [F-07][F-30][F-60] Preuve Twin-Seed Pandémie : 0 % strict en Facile/Moyen vs éligibilité Difficile/Extrême', async ({
    browser,
  }) => {
    test.setTimeout(180_000);

    // 1. Verify difficulty UI badges advertise exact 0% vs ~20% rules.
    const checkContext = await browser.newContext();
    const checkPage = await checkContext.newPage();
    try {
      await gotoApp(checkPage, { seed: E2E_SEEDS.PANDEMIC_TWIN, clearStorage: true });
      await startNewGameFromTitle(checkPage);
      await fillWizardStep1(checkPage, { name: 'Claire Moreau', party: 'Cap République' });
      await fillWizardStep2(checkPage, { originProfile: 'maire_de_terrain' });
      const wizard = wizardLocators(checkPage);

      for (const safeDiff of ['facile', 'moyen'] as const) {
        const badgeText = (
          await wizard.difficultyCard(safeDiff).innerText()
        ).trim();
        expect(
          badgeText,
          `Difficulty "${safeDiff}" must state pandemic is disabled (0 %)`,
        ).toMatch(/0\s*%|aucune pand[ée]mie|d[ée]sactiv[ée]e/i);
      }
      for (const riskDiff of ['difficile', 'extreme'] as const) {
        const badgeText = (
          await wizard.difficultyCard(riskDiff).innerText()
        ).trim();
        expect(
          badgeText,
          `Difficulty "${riskDiff}" must state pandemic eligibility (~20 % / 1 chance sur 5)`,
        ).toMatch(/20\s*%|1\s*chance\s*sur\s*5|pand[ée]mie/i);
      }
    } finally {
      await checkContext.close();
    }

    // 2. Scan Difficile seeds to find BOTH a hot pandemic seed S* AND a clean seed S_clean.
    const WINDOW_DAYS = 90;
    let hotSeed: number | null = null;
    let cleanSeed: number | null = null;

    for (let seed = 1; seed <= 25; seed += 1) {
      const outcome = await runPandemicScanWindow(browser, seed, 'difficile', WINDOW_DAYS);
      if (outcome.hitPandemic && hotSeed === null) {
        hotSeed = seed;
      } else if (!outcome.hitPandemic && cleanSeed === null) {
        cleanSeed = seed;
      }
      if (hotSeed !== null && cleanSeed !== null) {
        break;
      }
    }

    expect(
      hotSeed,
      'Difficile mode (20% pandemic probability) must trigger a pandemic on at least one seed in 1..25',
    ).not.toBeNull();
    expect(
      cleanSeed,
      'Difficile mode (20% pandemic probability) must also produce a clean non-pandemic seed (stochastic, not 100%)',
    ).not.toBeNull();

    const verifiedHotSeed = hotSeed ?? 1;

    // 3. Replay the EXACT SAME hot seed S* in Facile and Moyen -> STRICTLY 0 pandemic events!
    const facileReplay = await runPandemicScanWindow(browser, verifiedHotSeed, 'facile', WINDOW_DAYS);
    expect(
      facileReplay.hitPandemic,
      `HARD INVARIANT VIOLATION: Facile triggered pandemic on hot seed ${verifiedHotSeed}`,
    ).toBe(false);

    const moyenReplay = await runPandemicScanWindow(browser, verifiedHotSeed, 'moyen', WINDOW_DAYS);
    expect(
      moyenReplay.hitPandemic,
      `HARD INVARIANT VIOLATION: Moyen triggered pandemic on hot seed ${verifiedHotSeed}`,
    ).toBe(false);

    // 4. Verify Extrême eligibility using the hot seed (or fallback scan if Extrême PRNG stream diverges).
    let extremeHit = (await runPandemicScanWindow(browser, verifiedHotSeed, 'extreme', WINDOW_DAYS))
      .hitPandemic;
    if (!extremeHit) {
      for (let seed = 1; seed <= 20 && !extremeHit; seed += 1) {
        if (seed === verifiedHotSeed) continue;
        const res = await runPandemicScanWindow(browser, seed, 'extreme', WINDOW_DAYS);
        extremeHit = res.hitPandemic;
      }
    }
    expect(extremeHit, 'Extrême mode must be pandemic-eligible (~20% per run)').toBe(true);
  });

  test('T2-02.2 [F-11][F-06] Parrainages < 500 au 12 mars 2027 : élimination stricte (Difficile)', async ({
    page,
  }) => {
    const guard = attachConsoleErrorGuard(page);

    try {
      await completeNewGameWizard(page, {
        seed: E2E_SEEDS.INSTITUTIONAL_LIMITS,
        difficulty: 'difficile',
        originProfile: 'outsider_mediatique',
        installClock: true,
        clearStorage: true,
        dismissOnboardingCodex: true,
      });

      await openCampaignDrawer(page);
      const initialStats = await readParrainagesStats(page);
      expect(
        initialStats.total,
        `Difficile outsider must start below 500 parrainages (got ${initialStats.total})`,
      ).toBeLessThan(500);

      const camp = campaignLocators(page);
      const deadlineText = (await camp.parrainagesDeadline.innerText()).trim();
      expect(deadlineText).toMatch(/12\s*mars\s*2027/i);

      // Perform ZERO mayor-outreach actions and advance past 12 mars 2027 deadline.
      const result = await advanceToDate(page, '2027-03-14', {
        speed: 4,
        autoResolveModals: 'first',
        resumeAutoPause: true,
      });

      const gov = governanceLocators(page);
      await expect(
        gov.endGameSummary,
        `Expected parrainages elimination EndGameSummary after 12 mars 2027 (stoppedReason=${result.stoppedReason}, date=${result.dateISO})`,
      ).toBeVisible();

      const outcomeText = (await gov.endGameOutcome.innerText()).trim();
      expect(outcomeText).toMatch(/parrainage|500|conseil constitutionnel|[ée]limin[ée]|invalid[ée]/i);
      await expect(gov.newGameBtn).toBeVisible();
      await expect(gov.newGameBtn).toBeEnabled();

      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });

  test('T2-02.3 [F-11] Parrainages : plafond strict <= 50 par département et non-validé si < 30 départements', async ({
    page,
  }) => {
    const guard = attachConsoleErrorGuard(page);

    try {
      await completeNewGameWizard(page, {
        seed: E2E_SEEDS.INSTITUTIONAL_LIMITS + 1,
        difficulty: 'moyen',
        originProfile: 'outsider_mediatique',
        installClock: true,
        clearStorage: true,
        dismissOnboardingCodex: true,
      });

      await openCampaignDrawer(page);
      const before = await readParrainagesStats(page);
      const camp = campaignLocators(page);

      let reachedCapOrGained = false;

      // Focus mayor outreach repeatedly on a single region (Île-de-France '11') before 10 mars 2027.
      for (let step = 0; step < 18; step += 1) {
        const clock = await readClockState(page);
        if (clock.dateISO >= '2027-03-10') {
          break;
        }

        // Select single region on France map if available so outreach concentrates locally.
        if (await mapLocators(page).scaleBtn('national').isVisible()) {
          await selectFranceRegion(page, '11');
          if (await mapLocators(page).inspectorCloseBtn.isVisible()) {
            await mapLocators(page).inspectorCloseBtn.click();
          }
        }

        await openCampaignDrawer(page);
        if ((await camp.mayorsBtn.isVisible()) && (await camp.mayorsBtn.isEnabled())) {
          await camp.mayorsBtn.click();
          if (await camp.visitRegionSelect.isVisible()) {
            await camp.visitRegionSelect.selectOption('11').catch(() => undefined);
          }
          if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
            await camp.actionSubmitBtn.click();
          }
          const modal = await detectVisibleModal(page);
          if (modal && modal.kind === 'decision') {
            await decisionModalLocators(page).choiceByIndex(0).click();
          }
        }

        const stats = await readParrainagesStats(page);
        if (stats.total > before.total) {
          reachedCapOrGained = true;
        }

        // Constitutional 10% cap: no single département may EVER exceed 50 counted signatures.
        expect(
          stats.maxDept,
          `Constitutional cap violated: single département count ${stats.maxDept} > 50`,
        ).toBeLessThanOrEqual(50);

        // Constitutional spread guard: < 30 départements MUST NOT validate candidacy.
        if (stats.depts < 30) {
          expect(
            stats.validated,
            `Candidacy must NOT be validated with only ${stats.depts} < 30 départements`,
          ).toBe(false);
          expect(stats.statusText).not.toMatch(/^Valid[ée]e?$/i);
        }

        await advanceSimulatedDays(page, 2, {
          speed: 4,
          autoResolveModals: 'first',
          resumeAutoPause: true,
        });
      }

      expect(
        reachedCapOrGained,
        'Repeated mayor outreach must increase parrainages total before verifying the 50/dép. cap',
      ).toBe(true);

      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });

  test('T2-02.4 [F-20][F-22] Article 49.3 : limite stricte 1/session hors budget vs exemption illimitée PLF/PLFSS', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const guard = attachConsoleErrorGuard(page);

    try {
      await playCampaignToPresidency(page, {
        seed: E2E_SEEDS.INSTITUTIONAL_LIMITS + 2,
        difficulty: 'facile',
        originProfile: 'maire_de_terrain',
      });

      const gov = governanceLocators(page);
      await openGovernanceTab(page, 'laws');

      // 1. Draft Ordinary Bill #1 from catalog and invoke Article 49.3.
      if (await gov.lawsTab('catalog').isVisible()) {
        await gov.lawsTab('catalog').click();
      }

      const catalogCount = await gov.lawCatalogItems.count();
      expect(catalogCount, 'Laws catalog must provide ordinary bills to draft').toBeGreaterThanOrEqual(
        2,
      );

      // Select first non-budget bill.
      let ordinaryDrafted = 0;
      for (let i = 0; i < catalogCount && ordinaryDrafted === 0; i += 1) {
        const item = gov.lawCatalogItems.nth(i);
        const testId = (await item.getAttribute('data-testid')) ?? '';
        const text = (await item.innerText()).trim();
        if (/plf|plfss|budget|finances/i.test(testId) || /PLF|PLFSS|loi de finances/i.test(text)) {
          continue;
        }
        const draftBtn = item.locator('[data-testid^="law-draft-btn-"]').first();
        if ((await draftBtn.isVisible()) && (await draftBtn.isEnabled())) {
          await draftBtn.click();
          ordinaryDrafted = 1;
        }
      }

      expect(ordinaryDrafted, 'Must draft Ordinary Bill #1').toBe(1);
      await expect(gov.activeBillCard).toBeVisible();
      await expect(gov.art493Btn).toBeEnabled();

      await gov.art493Btn.click();

      // Advance 4 days to clear the 48h motion-of-censure window.
      await advanceSimulatedDays(page, 4, {
        speed: 4,
        autoResolveModals: 'first',
        resumeAutoPause: true,
      });

      // If PM fell under Art. 50, appoint replacement PM from pool so we can continue in the same session.
      if (await gov.poolModal.isVisible()) {
        await gov.poolCandidates.first().click();
      }

      await openGovernanceTab(page, 'laws');
      const quotaText = (await gov.art493Quota.innerText()).trim();
      expect(quotaText, '49.3 ordinary quota indicator must show 1/1 used or 0 remaining').toMatch(
        /1\s*\/\s*1|0\s*restant|[ée]puis[ée]|utilis[ée]/i,
      );

      // 2. Draft Ordinary Bill #2 in the SAME parliamentary session -> 49.3 MUST be disabled!
      if (await gov.lawsTab('catalog').isVisible()) {
        await gov.lawsTab('catalog').click();
      }
      const catalogCount2 = await gov.lawCatalogItems.count();
      let secondDrafted = false;
      for (let i = 0; i < catalogCount2 && !secondDrafted; i += 1) {
        const item = gov.lawCatalogItems.nth(i);
        const testId = (await item.getAttribute('data-testid')) ?? '';
        const text = (await item.innerText()).trim();
        if (/plf|plfss|budget|finances/i.test(testId) || /PLF|PLFSS|loi de finances/i.test(text)) {
          continue;
        }
        const draftBtn = item.locator('[data-testid^="law-draft-btn-"]').first();
        if ((await draftBtn.isVisible()) && (await draftBtn.isEnabled())) {
          await draftBtn.click();
          secondDrafted = true;
        }
      }

      expect(secondDrafted, 'Must draft Ordinary Bill #2 in the same session').toBe(true);
      await expect(gov.activeBillCard).toBeVisible();
      await expect(
        gov.art493Btn,
        'Article 49.3 MUST be disabled on a 2nd ordinary bill within the same session',
      ).toBeDisabled();

      // Clear Ordinary Bill #2 via normal vote so we can submit PLF / PLFSS.
      if ((await gov.voteBtn.isVisible()) && (await gov.voteBtn.isEnabled())) {
        await gov.voteBtn.click();
        await advanceSimulatedDays(page, 2, {
          speed: 4,
          autoResolveModals: 'first',
          resumeAutoPause: true,
        });
      }

      // 3. Submit PLF (Budget) in the SAME session -> Article 49.3 MUST be enabled (budget exemption)!
      await openGovernanceTab(page, 'bercy');
      await expect(gov.plfBtn).toBeVisible();
      await gov.plfBtn.click();

      await openGovernanceTab(page, 'laws');
      await expect(gov.activeBillCard).toBeVisible();
      await expect(
        gov.art493Btn,
        'Article 49.3 MUST remain enabled on PLF/PLFSS budget bills despite ordinary quota exhaustion',
      ).toBeEnabled();

      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });

  test('T2-02.5 [F-19] Article 12 : verrou constitutionnel de 12 mois après dissolution et déverrouillage après > 365 jours', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const guard = attachConsoleErrorGuard(page);

    try {
      await playCampaignToPresidency(page, {
        seed: E2E_SEEDS.INSTITUTIONAL_LIMITS + 3,
        difficulty: 'facile',
        originProfile: 'maire_de_terrain',
      });

      const gov = governanceLocators(page);
      await openGovernanceTab(page, 'parliament');
      await expect(gov.dissolveBtn).toBeVisible();
      await expect(gov.dissolveBtn).toBeEnabled();

      // Trigger Art. 12 dissolution (confirm dialog if present).
      await gov.dissolveBtn.click();
      const confirmBtn = page
        .getByRole('alertdialog')
        .or(page.getByRole('dialog'))
        .getByRole('button', { name: /^(Confirmer|Dissoudre)/i });
      if (await confirmBtn.isVisible()) {
        await confirmBtn.click();
      }

      // Advance 45 simulated days through snap 2-round legislative elections.
      await advanceSimulatedDays(page, 45, {
        speed: 4,
        autoResolveModals: 'first',
        resumeAutoPause: true,
      });

      // Immediately post-election: Art. 12 dissolution MUST be locked for 12 months.
      await openGovernanceTab(page, 'parliament');
      await expect(
        gov.dissolveBtn,
        'Art. 12 dissolution button MUST be disabled immediately after snap legislative elections',
      ).toBeDisabled();
      await expect(gov.dissolveCooldown).toBeVisible();
      const lockLabel = (await gov.dissolveCooldown.innerText()).trim();
      expect(lockLabel.length, 'Cooldown badge must explain constitutional 1-year lock').toBeGreaterThan(
        0,
      );

      // Advance 180 days (~6 months): MUST STILL be locked!
      await advanceSimulatedDays(page, 180, {
        speed: 4,
        autoResolveModals: 'first',
        resumeAutoPause: true,
      });

      await openGovernanceTab(page, 'parliament');
      await expect(
        gov.dissolveBtn,
        'Art. 12 dissolution button MUST remain disabled at ~6 months (< 12 months)',
      ).toBeDisabled();

      // Advance 200 more days (> 365 days since post-dissolution legislative election): MUST unlock!
      await advanceSimulatedDays(page, 200, {
        speed: 4,
        autoResolveModals: 'first',
        resumeAutoPause: true,
      });

      await openGovernanceTab(page, 'parliament');
      await expect(
        gov.dissolveBtn,
        'Art. 12 dissolution button MUST unlock once > 12 months (365 days) have elapsed',
      ).toBeEnabled();

      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });

  test('T2-02.6 [F-43][F-44][F-12][F-16] Invariant strict de cardinalité guidée (2 <= N <= 4) sur >= 5 prompts + hybride', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const guard = attachConsoleErrorGuard(page);

    try {
      await completeNewGameWizard(page, {
        seed: E2E_SEEDS.INSTITUTIONAL_LIMITS + 4,
        difficulty: 'facile',
        originProfile: 'maire_de_terrain',
        installClock: true,
        clearStorage: true,
        dismissOnboardingCodex: true,
      });

      const camp = campaignLocators(page);
      const dec = decisionModalLocators(page);
      const risk = cabinetRiskLocators(page);

      let guidedPromptsChecked = 0;
      let hybridPromptsTested = 0;

      const inspectAndResolveDecisionModal = async (): Promise<void> => {
        if (!(await dec.modal.isVisible())) {
          return;
        }
        const mode = await dec.modal.getAttribute('data-decision-mode');
        if (mode === 'guided') {
          await assertDecisionModeInvariants(page, 'guided');
          guidedPromptsChecked += 1;

          // On first hybrid prompt, exercise the embedded free-text rebuttal path.
          if (hybridPromptsTested === 0 && (await dec.hybridToggle.isVisible())) {
            await dec.hybridToggle.click();
            await expect(dec.hybridInput).toBeVisible();
            await dec.hybridInput.fill(
              "Je défends l'hôpital public et un compromis social financé par une contribution sur les superprofits",
            );
            await dec.hybridSubmit.click();
            if (await risk.modal.isVisible()) {
              await risk.confirmBtn.click();
            }
            await expect(dec.modal).toBeHidden();
            hybridPromptsTested += 1;
            return;
          }

          await dec.choiceByIndex(0).click();
          await expect(dec.modal).toBeHidden();
        } else if (mode === 'consequence') {
          await assertDecisionModeInvariants(page, 'consequence');
          await dec.choiceByIndex(0).click();
          await expect(dec.modal).toBeHidden();
        }
      };

      const actionSequence: Array<'visit' | 'tv' | 'radio' | 'meeting'> = [
        'visit',
        'tv',
        'radio',
        'meeting',
        'tv',
        'visit',
      ];

      for (let i = 0; i < actionSequence.length && (guidedPromptsChecked < 5 || hybridPromptsTested < 1); i += 1) {
        const action = actionSequence[i];
        await openCampaignDrawer(page);
        const btn =
          action === 'visit'
            ? camp.visitBtn
            : action === 'tv'
              ? camp.tvBtn
              : action === 'radio'
                ? camp.radioBtn
                : camp.meetingBtn;

        if ((await btn.isVisible()) && (await btn.isEnabled())) {
          await btn.click();
          if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
            await camp.actionSubmitBtn.click();
          }
          await inspectAndResolveDecisionModal();
        }

        // Advance 4 simulated days to trigger organic guided events & replenish campaign energy.
        await advanceSimulatedDays(page, 4, {
          speed: 4,
          resumeAutoPause: true,
          modalHandler: async (p, info) => {
            if (info.kind === 'endgame') return 'stop';
            if (info.kind === 'decision') {
              await inspectAndResolveDecisionModal();
              return 'continue';
            }
            if (info.kind === 'election') {
              await campaignLocators(p).electionContinueBtn.click();
              return 'continue';
            }
            if (info.kind === 'debate') {
              const c = campaignLocators(p);
              if (await c.debateFinishBtn.isVisible()) {
                await c.debateFinishBtn.click();
              } else {
                const debateCount = await c.debateChoiceButtons.count();
                expect(debateCount).toBeGreaterThanOrEqual(2);
                expect(debateCount).toBeLessThanOrEqual(4);
                guidedPromptsChecked += 1;
                await c.debateChoiceButtons.first().click();
              }
              return 'continue';
            }
            return 'continue';
          },
        });
      }

      // If more guided prompts are still needed, continue stepping through campaign events.
      if (guidedPromptsChecked < 5) {
        await advanceSimulatedDays(page, 40, {
          speed: 4,
          resumeAutoPause: true,
          stopWhen: async () => guidedPromptsChecked >= 5 && hybridPromptsTested >= 1,
          modalHandler: async (p, info) => {
            if (info.kind === 'endgame') return 'stop';
            if (info.kind === 'decision') {
              await inspectAndResolveDecisionModal();
              return 'continue';
            }
            if (info.kind === 'election') {
              await campaignLocators(p).electionContinueBtn.click();
              return 'continue';
            }
            return 'continue';
          },
        });
      }

      expect(
        guidedPromptsChecked,
        `Expected to verify strict 2 <= N <= 4 invariant across >= 5 guided prompts (checked ${guidedPromptsChecked})`,
      ).toBeGreaterThanOrEqual(5);
      expect(
        hybridPromptsTested,
        'Expected to verify at least 1 hybrid guided+free-text decision prompt',
      ).toBeGreaterThanOrEqual(1);

      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });

  test('T2-02.7 [F-45][F-52][F-25][F-31] Invariant modale consequence : N === 1, auto-pause forcée, Escape/Space/4/backdrop impuissants', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const guard = attachConsoleErrorGuard(page);

    try {
      await completeNewGameWizard(page, {
        seed: E2E_SEEDS.INSTITUTIONAL_LIMITS + 5,
        difficulty: 'facile',
        originProfile: 'maire_de_terrain',
        installClock: true,
        clearStorage: true,
        dismissOnboardingCodex: true,
      });

      // Disable all optional minor auto-pauses to prove blocking consequence modals ALWAYS force-pause.
      await openSettingsModal(page);
      const settings = settingsLocators(page);
      for (const toggle of [
        settings.autoPauseNews,
        settings.autoPauseRumor,
        settings.autoPauseMilestone,
      ]) {
        if ((await toggle.isVisible()) && (await toggle.isChecked())) {
          await toggle.click();
        }
      }
      await closeSettingsModal(page);

      // Run at Rapide (3) until the first mandatory consequence modal fires.
      await setSimulationSpeed(page, 3);
      const dec = decisionModalLocators(page);
      const hud = hudLocators(page);

      let consequenceCaught = false;
      const result = await advanceSimulatedDays(page, 140, {
        speed: 3,
        stopOnDecisionModes: ['consequence'],
        autoResolveModals: 'first',
        resumeAutoPause: true,
        pauseOnFinish: false,
      });

      if (result.lastModal?.kind === 'decision' && result.lastModal.decisionMode === 'consequence') {
        consequenceCaught = true;
      }

      expect(
        consequenceCaught,
        `Expected a blocking consequence modal (e.g. ORSEC, Conseil constitutionnel, Investiture) within 140 days (stoppedReason=${result.stoppedReason})`,
      ).toBe(true);

      // 1. Canonical consequence invariants: N === 1, blocking=true, 0 dismiss buttons, paused=true, Escape no-op.
      await assertDecisionModeInvariants(page, 'consequence');

      // 2. Space shortcut MUST NOT unpause or dismiss the modal.
      await page.keyboard.press('Space');
      await expect(dec.modal).toBeVisible();
      await expect(hud.speedControls).toHaveAttribute('data-paused', 'true');

      // 3. '4' (Ultra) shortcut MUST NOT unpause or dismiss the modal.
      await page.keyboard.press('4');
      await expect(dec.modal).toBeVisible();
      await expect(hud.speedControls).toHaveAttribute('data-paused', 'true');

      // 4. Backdrop click MUST NOT dismiss the modal or unpause the clock.
      await page.mouse.click(5, 5);
      await expect(dec.modal).toBeVisible();
      await expect(hud.speedControls).toHaveAttribute('data-paused', 'true');

      // 5. Clicking the single mandatory consequence button resolves it cleanly.
      await dec.choiceByIndex(0).click();
      await expect(dec.modal).toBeHidden();

      guard.assertZeroErrors();
    } finally {
      guard.detach();
    }
  });
});
