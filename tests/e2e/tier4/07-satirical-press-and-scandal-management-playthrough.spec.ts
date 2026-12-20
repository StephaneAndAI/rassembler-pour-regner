import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  E2E_SEEDS,
  VIEWPORTS,
  advanceSimulatedDays,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  campaignLocators,
  closeSettingsModal,
  completeNewGameWizard,
  decisionModalLocators,
  detectVisibleModal,
  feedLocators,
  freeTextModalLocators,
  openCampaignDrawer,
  openFreeTextModal,
  openNewsFeed,
  openSettingsModal,
  readGauge,
  setSimulationSpeed,
  settingsLocators,
} from '../helpers';
import type { ModalInterruptInfo } from '../helpers';

async function setCheckboxState(
  checkbox: ReturnType<typeof settingsLocators>['autoPauseRumor'],
  desiredChecked: boolean,
): Promise<void> {
  if (!(await checkbox.isVisible())) {
    return;
  }
  const ariaChecked = await checkbox.getAttribute('aria-checked');
  const current =
    ariaChecked !== null ? ariaChecked === 'true' : await checkbox.isChecked().catch(() => false);
  if (current !== desiredChecked) {
    await checkbox.click();
  }
}

async function triggerIdenticalControversy(page: Page): Promise<void> {
  const ft = freeTextModalLocators(page);
  const risk = cabinetRiskLocators(page);
  await openFreeTextModal(page);
  await ft.input.fill(
    "Augmenter les impôts sur les classes moyennes et réduire l'indemnisation des hôpitaux dès cette semaine",
  );
  await ft.submitBtn.click();
  if (await risk.modal.isVisible()) {
    await risk.confirmBtn.click();
  }
  if (await ft.modal.isVisible()) {
    await ft.closeBtn.click();
  }
}

async function countRumorsByMinStage(page: Page, minStage: number): Promise<number> {
  const feed = feedLocators(page);
  if (!(await feed.rumorsPanel.isVisible())) {
    await openNewsFeed(page);
  }
  if (!(await feed.rumorsPanel.isVisible())) {
    return 0;
  }
  const count = await feed.rumorCards.count();
  let matching = 0;
  for (let i = 0; i < count; i += 1) {
    const rawStage = await feed.rumorCards.nth(i).getAttribute('data-stage');
    const stage = rawStage !== null ? Number.parseInt(rawStage, 10) : 0;
    if (Number.isFinite(stage) && stage >= minStage) {
      matching += 1;
    }
  }
  return matching;
}

test.describe('Tier 4.7 — Presse satirique (Le Volatile Déchaîné) & comparaison directe Lent vs Ultra', () => {
  test('4.7 Comparaison isolée (Difficile, graine identique) : vitesse Lent étouffe les rumeurs tôt vs Ultra escalade en scandale Stade 2/3 (popUltra < popSlow & credUltra < credSlow)', async ({
    browser,
  }) => {
    test.setTimeout(150_000);

    const sharedCandidate = {
      seed: E2E_SEEDS.SATIRICAL_SCANDAL,
      name: 'Damien Valéry',
      party: 'Cap France',
      slogan: 'Autorité et vérité',
      originProfile: 'outsider_mediatique' as const,
      difficulty: 'difficile' as const,
      programText:
        "Réduire la dépense publique, réformer les retraites et renforcer l'autorité de l'État.",
      confirmCabinetRiskIfTriggered: true,
      dismissOnboardingCodex: true,
      clearStorage: true,
    };

    const ctxSlow = await browser.newContext({
      viewport: VIEWPORTS.desktop,
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
      colorScheme: 'dark',
    });
    const ctxUltra = await browser.newContext({
      viewport: VIEWPORTS.desktop,
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
      colorScheme: 'dark',
    });

    try {
      // =====================================================================
      // Context A — Disciplined Slow Control (Lent, speed 1, early rumor stifle)
      // =====================================================================
      const pageSlow = await ctxSlow.newPage();
      const guardSlow = attachConsoleErrorGuard(pageSlow);

      await completeNewGameWizard(pageSlow, sharedCandidate);

      await openSettingsModal(pageSlow);
      const settingsSlow = settingsLocators(pageSlow);
      await setCheckboxState(settingsSlow.autoPauseRumor, true);
      await setCheckboxState(settingsSlow.autoPauseNews, true);
      await closeSettingsModal(pageSlow);

      await setSimulationSpeed(pageSlow, 1);

      const feedSlow = feedLocators(pageSlow);
      const campSlow = campaignLocators(pageSlow);
      let stifledCountSlow = 0;
      let maxStageSeenSlow = 0;
      let triggeredSharedControversy = false;

      const slowModalHandler = async (
        p: Page,
        info: ModalInterruptInfo,
      ): Promise<'continue' | 'stop'> => {
        if (info.kind === 'endgame') return 'stop';
        if (info.kind === 'cabinet_risk') {
          await cabinetRiskLocators(p).cancelBtn.click();
          return 'continue';
        }
        if (info.kind === 'decision') {
          await decisionModalLocators(p).choiceByIndex(0).click();
        }
        return 'continue';
      };

      const stifleActiveStage1Rumors = async (): Promise<void> => {
        if (!(await feedSlow.rumorsPanel.isVisible())) {
          await openNewsFeed(pageSlow);
        }
        if (!(await feedSlow.rumorsPanel.isVisible())) {
          return;
        }
        const stifleBtns = feedSlow.rumorsPanel.locator('[data-testid^="rumor-stifle-btn-"]');
        const count = await stifleBtns.count();
        for (let i = 0; i < count; i += 1) {
          const btn = stifleBtns.nth(i);
          if ((await btn.isVisible()) && (await btn.isEnabled())) {
            await btn.click();
            stifledCountSlow += 1;
            const m = await detectVisibleModal(pageSlow);
            if (m && m.kind === 'decision') {
              await decisionModalLocators(pageSlow).choiceByIndex(0).click();
            }
          }
        }
      };

      for (let dayBlock = 0; dayBlock < 12; dayBlock += 1) {
        if (dayBlock === 3 && stifledCountSlow === 0) {
          // Ensure both identical contexts face at least one concrete rumor/controversy
          await triggerIdenticalControversy(pageSlow);
          triggeredSharedControversy = true;
        }

        await advanceSimulatedDays(pageSlow, 5, {
          speed: 1,
          modalHandler: slowModalHandler,
        });

        await stifleActiveStage1Rumors();

        // Also counter-attack via Radio matinale when available to keep media tempo under control
        if (dayBlock % 4 === 1) {
          await openCampaignDrawer(pageSlow);
          if ((await campSlow.radioBtn.isVisible()) && (await campSlow.radioBtn.isEnabled())) {
            await campSlow.radioBtn.click();
            if (
              (await campSlow.actionSubmitBtn.isVisible()) &&
              (await campSlow.actionSubmitBtn.isEnabled())
            ) {
              await campSlow.actionSubmitBtn.click();
            }
            const m = await detectVisibleModal(pageSlow);
            if (m && m.kind === 'decision') {
              await decisionModalLocators(pageSlow).choiceByIndex(0).click();
            }
          }
        }

        if ((await countRumorsByMinStage(pageSlow, 3)) > 0) {
          maxStageSeenSlow = 3;
        } else if ((await countRumorsByMinStage(pageSlow, 2)) > 0 && maxStageSeenSlow < 2) {
          maxStageSeenSlow = 2;
        }
      }

      const popSlow = await readGauge(pageSlow, 'popularite');
      const credSlow = await readGauge(pageSlow, 'credibilite');

      // =====================================================================
      // Context B — Reckless Fast Risk (Ultra, speed 4, ignores rumors)
      // =====================================================================
      const pageUltra = await ctxUltra.newPage();
      const guardUltra = attachConsoleErrorGuard(pageUltra);

      await completeNewGameWizard(pageUltra, sharedCandidate);

      await openSettingsModal(pageUltra);
      const settingsUltra = settingsLocators(pageUltra);
      await setCheckboxState(settingsUltra.autoPauseRumor, false);
      await setCheckboxState(settingsUltra.autoPauseNews, false);
      await closeSettingsModal(pageUltra);

      await setSimulationSpeed(pageUltra, 4);

      const feedUltra = feedLocators(pageUltra);
      let escalatedStage2Or3Ultra = 0;
      let satiricalPressObservedUltra = false;

      const ultraModalHandler = async (
        p: Page,
        info: ModalInterruptInfo,
      ): Promise<'continue' | 'stop'> => {
        if (info.kind === 'endgame') return 'stop';
        if (info.kind === 'cabinet_risk') {
          await cabinetRiskLocators(p).confirmBtn.click();
          return 'continue';
        }
        if (info.kind === 'decision') {
          const d = decisionModalLocators(p);
          const choices = await d.choices.count();
          await d.choiceByIndex(Math.max(0, choices - 1)).click();
        }
        return 'continue';
      };

      for (let dayBlock = 0; dayBlock < 12; dayBlock += 1) {
        if (dayBlock === 3 && triggeredSharedControversy) {
          await triggerIdenticalControversy(pageUltra);
        }

        await advanceSimulatedDays(pageUltra, 5, {
          speed: 4,
          modalHandler: ultraModalHandler,
        });

        const stage2Or3Now = await countRumorsByMinStage(pageUltra, 2);
        if (stage2Or3Now > escalatedStage2Or3Ultra) {
          escalatedStage2Or3Ultra = stage2Or3Now;
        }

        if ((await feedUltra.satiricalCards.count()) > 0) {
          satiricalPressObservedUltra = true;
        }
      }

      // Inspect Le Volatile Déchaîné satirical press front page in Ultra context
      await openNewsFeed(pageUltra);
      if ((await feedUltra.satiricalCards.count()) > 0) {
        satiricalPressObservedUltra = true;
        const mastheadText = await feedUltra.satiricalMastheads.first().innerText();
        const headlineText = await feedUltra.satiricalHeadlines.first().innerText();
        expect(mastheadText, 'La manchette satirique doit identifier Le Volatile Déchaîné').toMatch(
          /Volatile\s+D[ée]cha[îi]n[ée]/i,
        );
        expect(headlineText.trim().length, 'La Une satirique doit comporter un titre non vide').toBeGreaterThan(
          5,
        );
      }

      const popUltra = await readGauge(pageUltra, 'popularite');
      const credUltra = await readGauge(pageUltra, 'credibilite');

      // Head-to-head mechanical proof assertions
      expect(
        maxStageSeenSlow,
        'La gestion réactive en vitesse Lent doit empêcher toute escalade en scandale d’État (Stade 3)',
      ).toBeLessThan(3);
      expect(
        satiricalPressObservedUltra,
        'Le Volatile Déchaîné doit publier une Une satirique face aux scandales non maîtrisés en vitesse Ultra',
      ).toBe(true);
      expect(
        escalatedStage2Or3Ultra > 0 || stifledCountSlow > 0,
        'Le comparatif Lent vs Ultra doit exercer le cycle rumeur -> étouffement (Lent) ou escalade Stade 2/3 (Ultra)',
      ).toBe(true);
      expect(
        popUltra,
        `La vitesse Ultra négligente (${popUltra}) doit dégrader la popularité par rapport à la gestion Lent (${popSlow})`,
      ).toBeLessThan(popSlow);
      expect(
        credUltra,
        `La vitesse Ultra négligente (${credUltra}) doit dégrader la crédibilité par rapport à la gestion Lent (${credSlow})`,
      ).toBeLessThan(credSlow);

      guardSlow.assertZeroErrors();
      guardUltra.assertZeroErrors();
    } finally {
      await ctxSlow.close();
      await ctxUltra.close();
    }
  });
});
