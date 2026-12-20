import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  E2E_SEEDS,
  advanceSimulatedDays,
  assertAllGaugesInBounds,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  closeSettingsModal,
  completeNewGameWizard,
  decisionModalLocators,
  detectVisibleModal,
  feedLocators,
  freeTextModalLocators,
  openFreeTextModal,
  openNewsFeed,
  openSettingsModal,
  readClockState,
  readGauge,
  setSimulationSpeed,
  settingsLocators,
} from '../helpers';

const SHARED_PROGRAM =
  "Réformer l'État avec fermeté, réduire la dépense publique et défendre la souveraineté industrielle française.";
const PROVOCATIVE_GAFFE =
  'Les Français qui se plaignent des impôts sont des fainéants et je vais tous les sanctionner sévèrement';

interface ActiveRumorInfo {
  id: string;
  stage: number;
  text: string;
}

async function readActiveRumors(page: Page): Promise<ActiveRumorInfo[]> {
  await openNewsFeed(page);
  const feed = feedLocators(page);
  if (!(await feed.rumorsPanel.isVisible())) {
    return [];
  }

  const count = await feed.rumorCards.count();
  const rumors: ActiveRumorInfo[] = [];
  for (let i = 0; i < count; i += 1) {
    const card = feed.rumorCards.nth(i);
    const testId = (await card.getAttribute('data-testid')) ?? '';
    const id = testId.replace(/^rumor-card-/, '');
    const stageAttr = await card.getAttribute('data-stage');
    const parsedStage = stageAttr !== null ? Number.parseInt(stageAttr, 10) : 1;
    const text = (await card.innerText()).trim();
    rumors.push({
      id,
      stage: Number.isFinite(parsedStage) ? parsedStage : 1,
      text,
    });
  }
  return rumors;
}

async function ensureStage1RumorActive(page: Page): Promise<ActiveRumorInfo> {
  let rumors = await readActiveRumors(page);
  const existingStage1 = rumors.find((r) => r.stage === 1);
  if (existingStage1) {
    return existingStage1;
  }

  // Advance up to 15 days organically waiting for a Stage 1 rumor.
  await advanceSimulatedDays(page, 15, {
    speed: 2,
    autoResolveModals: 'first',
    stopWhen: async (p) => {
      const current = await readActiveRumors(p);
      return current.some((r) => r.stage === 1);
    },
    pauseOnFinish: true,
  });

  rumors = await readActiveRumors(page);
  const organicStage1 = rumors.find((r) => r.stage === 1);
  if (organicStage1) {
    return organicStage1;
  }

  // Deterministic identical trigger in both contexts if no organic rumor spawned in the first 15 days.
  await openFreeTextModal(page);
  const ft = freeTextModalLocators(page);
  await ft.input.fill(PROVOCATIVE_GAFFE);
  await ft.submitBtn.click();

  const risk = cabinetRiskLocators(page);
  if (await risk.modal.isVisible()) {
    await risk.confirmBtn.click();
    await expect(risk.modal).toBeHidden();
  }
  await expect(ft.modal).toBeHidden();

  await advanceSimulatedDays(page, 5, {
    speed: 2,
    autoResolveModals: 'first',
    stopWhen: async (p) => {
      const current = await readActiveRumors(p);
      return current.some((r) => r.stage === 1);
    },
    pauseOnFinish: true,
  });

  rumors = await readActiveRumors(page);
  const triggered = rumors.find((r) => r.stage === 1) ?? rumors[0];
  expect(triggered, 'Expected an active Stage 1 rumor to be present').toBeDefined();
  return triggered as ActiveRumorInfo;
}

test.describe('Tier 3.5 — Arbitrage Vitesse vs Contrôle, Escalade des Rumeurs & Cadence Temps Réel', () => {
  test('3.5A — Contextes isolés : Ultra (0,5s/j) laisse escalader la rumeur + auto-pause obligatoire sur crise vs Lent (5,0s/j) étouffe tôt (popLent > popUltra & credLent > credUltra)', async ({
    browser,
  }) => {
    test.setTimeout(120_000);

    const contextUltra = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const contextLent = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    try {
      const pageUltra = await contextUltra.newPage();
      const guardUltra = attachConsoleErrorGuard(pageUltra);

      // ------------------------------------------------------------------
      // Context A — Ultra speed (0.5s/day) risk path
      // ------------------------------------------------------------------
      await completeNewGameWizard(pageUltra, {
        seed: E2E_SEEDS.SPEED_RUMOR_CRISIS,
        difficulty: 'difficile',
        originProfile: 'outsider_mediatique',
        name: 'Julien Delacroix',
        party: 'Élan National',
        programText: SHARED_PROGRAM,
        confirmCabinetRiskIfTriggered: true,
        dismissOnboardingCodex: true,
        clearStorage: true,
        installClock: true,
      });

      const rumorUltra = await ensureStage1RumorActive(pageUltra);
      expect(rumorUltra.stage, 'Initial rumor must begin at Stage 1 (Rumeur naissante)').toBe(1);

      // Verify exact Ultra cadence: 1 simulated day per 500ms.
      await setSimulationSpeed(pageUltra, 0);
      const dayBeforeUltraTick = (await readClockState(pageUltra)).day;
      await setSimulationSpeed(pageUltra, 4);

      let maxStageUltra = 1;
      let sawBlockingCrisisAutoPause = false;
      let ultraEndDay = dayBeforeUltraTick;

      try {
        await pageUltra.clock.runFor(540);
        const afterOneUltraTick = await readClockState(pageUltra);
        expect(
          afterOneUltraTick.day,
          'Ultra speed (0.5s/j) must advance by at least 1 simulated day in ~500ms',
        ).toBeGreaterThanOrEqual(dayBeforeUltraTick + 1);

        // Step iteratively in 540ms Ultra chunks without stifling the rumor.
        for (let step = 0; step < 50; step += 1) {
          const clock = await readClockState(pageUltra);
          ultraEndDay = clock.day;

          const modal = await detectVisibleModal(pageUltra);
          if (modal) {
            expect(
              clock.isPaused,
              'Even at Ultra speed, a blocking crisis / mandatory decision modal MUST auto-pause the clock',
            ).toBe(true);
            sawBlockingCrisisAutoPause = true;

            if (modal.kind === 'endgame') {
              break;
            }
            if (modal.kind === 'decision') {
              await decisionModalLocators(pageUltra).choiceByIndex(0).click();
            } else if (modal.kind === 'cabinet_risk') {
              await cabinetRiskLocators(pageUltra).cancelBtn.click();
            }
            await setSimulationSpeed(pageUltra, 4);
          } else if (clock.isPaused) {
            await setSimulationSpeed(pageUltra, 4);
          }

          const rumorsNow = await readActiveRumors(pageUltra);
          for (const r of rumorsNow) {
            if (r.stage > maxStageUltra) {
              maxStageUltra = r.stage;
            }
          }

          const feedUltra = feedLocators(pageUltra);
          const newsAndPress = await feedUltra.newsPanel.innerText();
          if (/scandale\s+d['’][ée]tat/i.test(newsAndPress)) {
            maxStageUltra = Math.max(maxStageUltra, 3);
          } else if (/pol[ée]mique/i.test(newsAndPress)) {
            maxStageUltra = Math.max(maxStageUltra, 2);
          }

          if (maxStageUltra >= 2 && sawBlockingCrisisAutoPause && step >= 10) {
            break;
          }

          await pageUltra.clock.runFor(540);
        }
      } finally {
        await setSimulationSpeed(pageUltra, 0).catch(() => undefined);
        await pageUltra.clock.resume();
      }

      expect(
        maxStageUltra,
        'Neglecting a Stage 1 rumor at Ultra speed must let it escalate to Stage 2 (Polémique) or Stage 3 (Scandale d’État)',
      ).toBeGreaterThanOrEqual(2);
      expect(
        sawBlockingCrisisAutoPause,
        'Ultra speed must still strictly auto-pause when a blocking crisis / mandatory decision arrives',
      ).toBe(true);

      await openNewsFeed(pageUltra);
      await expect(
        feedLocators(pageUltra).satiricalCards.first(),
        'Escalated rumor/scandal must trigger a satirical front page in Le Volatile Déchaîné',
      ).toBeVisible();

      await assertAllGaugesInBounds(pageUltra);
      const popUltra = await readGauge(pageUltra, 'popularite');
      const credUltra = await readGauge(pageUltra, 'credibilite');
      guardUltra.assertZeroErrors();

      // ------------------------------------------------------------------
      // Context B — Lent speed (5.0s/day) control path, exact same seed
      // ------------------------------------------------------------------
      const pageLent = await contextLent.newPage();
      const guardLent = attachConsoleErrorGuard(pageLent);

      await completeNewGameWizard(pageLent, {
        seed: E2E_SEEDS.SPEED_RUMOR_CRISIS,
        difficulty: 'difficile',
        originProfile: 'outsider_mediatique',
        name: 'Julien Delacroix',
        party: 'Élan National',
        programText: SHARED_PROGRAM,
        confirmCabinetRiskIfTriggered: true,
        dismissOnboardingCodex: true,
        clearStorage: true,
        installClock: true,
      });

      // Ensure auto-pause on rumor is enabled in Settings.
      await openSettingsModal(pageLent);
      const settings = settingsLocators(pageLent);
      if (await settings.autoPauseRumor.isVisible()) {
        const checked = await settings.autoPauseRumor.isChecked();
        if (!checked) {
          await settings.autoPauseRumor.click();
        }
      }
      await closeSettingsModal(pageLent);

      const rumorLent = await ensureStage1RumorActive(pageLent);
      expect(rumorLent.stage, 'Context B must start from the same Stage 1 rumor').toBe(1);

      // Verify exact Lent cadence (5000ms/day — 10x slower than Ultra).
      await setSimulationSpeed(pageLent, 0);
      const dayBeforeLentTick = (await readClockState(pageLent)).day;
      await setSimulationSpeed(pageLent, 1);

      try {
        await pageLent.clock.runFor(1000);
        const after1s = await readClockState(pageLent);
        expect(
          after1s.day,
          'Lent speed (5.0s/j) must NOT advance a full simulated day after only 1000ms',
        ).toBe(dayBeforeLentTick);

        await pageLent.clock.runFor(4200);
        const after5s = await readClockState(pageLent);
        expect(
          after5s.day,
          'Lent speed (5.0s/j) must advance by 1 simulated day after 5000ms total',
        ).toBeGreaterThanOrEqual(dayBeforeLentTick + 1);
      } finally {
        await setSimulationSpeed(pageLent, 0).catch(() => undefined);
        await pageLent.clock.resume();
      }

      // Immediately stifle the Stage 1 rumor while still in Stage 1 window.
      await openNewsFeed(pageLent);
      const feedLent = feedLocators(pageLent);
      const stifleBtn = rumorLent.id
        ? feedLent.rumorStifleBtn(rumorLent.id)
        : feedLent.rumorsPanel.locator('[data-testid^="rumor-stifle-btn-"]').first();
      await expect(stifleBtn).toBeVisible();
      await stifleBtn.click();

      // Verify the rumor is extinguished (marked Étouffée or removed from active Stage 1 cards).
      if (rumorLent.id && (await feedLent.rumorCard(rumorLent.id).isVisible())) {
        const cardAfterStifle = await feedLent.rumorCard(rumorLent.id).innerText();
        const statusAttr = (await feedLent.rumorCard(rumorLent.id).getAttribute('data-status')) ?? '';
        expect(
          /stifled|etouff/i.test(statusAttr) || /[ée]touff[ée]e?/i.test(cardAfterStifle),
          'Stifling a Stage 1 rumor must mark it as Étouffée / stifled',
        ).toBe(true);
      }

      // Advance Context B to the exact same end day as Context A.
      const currentLentDay = (await readClockState(pageLent)).day;
      const daysRemaining = Math.max(ultraEndDay - currentLentDay, 1);
      await advanceSimulatedDays(pageLent, daysRemaining, {
        speed: 1,
        autoResolveModals: 'first',
        pauseOnFinish: true,
      });

      // Verify the stifled rumor never escalated to Stage 2 or Stage 3.
      if (rumorLent.id && (await feedLent.rumorCard(rumorLent.id).isVisible())) {
        const stageAfter = Number.parseInt(
          (await feedLent.rumorCard(rumorLent.id).getAttribute('data-stage')) ?? '1',
          10,
        );
        expect(stageAfter, 'Stifled rumor must never escalate to Stage 2/3').toBeLessThan(2);
      }

      await assertAllGaugesInBounds(pageLent);
      const popLent = await readGauge(pageLent, 'popularite');
      const credLent = await readGauge(pageLent, 'credibilite');

      expect(
        popLent,
        `Early rumor stifle in Lent (${popLent}) must yield strictly higher popularite than Ultra escalation (${popUltra})`,
      ).toBeGreaterThan(popUltra);
      expect(
        credLent,
        `Early rumor stifle in Lent (${credLent}) must yield strictly higher credibilite than Ultra escalation (${credUltra})`,
      ).toBeGreaterThan(credUltra);

      guardLent.assertZeroErrors();
    } finally {
      await contextUltra.close();
      await contextLent.close();
    }
  });

  test('3.5B — Vérification cadence temps réel non virtualisée (2,6 s en Ultra avance ≥ 3 jours)', async ({
    page,
  }) => {
    test.setTimeout(45_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    // Explicitly installClock: false to verify genuine unvirtualized live browser timer cadence.
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.SPEED_RUMOR_CRISIS,
      difficulty: 'facile',
      originProfile: 'maire_de_terrain',
      dismissOnboardingCodex: true,
      clearStorage: true,
      installClock: false,
    });

    const startDay = (await readClockState(page)).day;
    await setSimulationSpeed(page, 4);

    // Let real wall-clock time run for 2600ms, resolving any immediate modal if one pauses the clock.
    const deadline = Date.now() + 2600;
    while (Date.now() < deadline) {
      const modal = await detectVisibleModal(page);
      if (modal && modal.kind === 'decision') {
        await decisionModalLocators(page).choiceByIndex(0).click();
        await setSimulationSpeed(page, 4);
      } else if (modal && modal.kind === 'cabinet_risk') {
        await cabinetRiskLocators(page).cancelBtn.click();
        await setSimulationSpeed(page, 4);
      }
      const remaining = deadline - Date.now();
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, Math.min(250, remaining)));
      }
    }

    const endDay = (await readClockState(page)).day;
    await setSimulationSpeed(page, 0);

    expect(
      endDay - startDay,
      `Real-time Ultra speed (0.5s/j) over 2.6s must advance >= 3 simulated days (advanced ${endDay - startDay})`,
    ).toBeGreaterThanOrEqual(3);

    consoleGuard.assertZeroErrors();
  });
});
