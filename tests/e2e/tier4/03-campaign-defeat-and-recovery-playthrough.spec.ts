import { expect, test } from '@playwright/test';
import {
  E2E_SEEDS,
  advanceSimulatedDays,
  advanceToDate,
  assertFrenchUiOnly,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  campaignLocators,
  completeNewGameWizard,
  decisionModalLocators,
  detectVisibleModal,
  feedLocators,
  fillWizardStep1,
  fillWizardStep2,
  fillWizardStep3,
  freeTextModalLocators,
  governanceLocators,
  hudLocators,
  openCampaignDrawer,
  openFreeTextModal,
  readClockState,
  wizardLocators,
} from '../helpers';
import type { ModalInterruptInfo } from '../helpers';

function parseFirstInt(raw: string | null): number {
  if (!raw) return 0;
  const match = raw.match(/\d+/);
  return match ? Number.parseInt(match[0], 10) : 0;
}

test.describe('Tier 4.3 — Défaites de campagne et reprise propre (zéro fuite d’état)', () => {
  test('4.3A Disqualification aux 500 parrainages avant le 12 mars 2027 puis nouvelle partie vierge sans fuite d’état', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.DEFEAT_PARRAINAGES,
      name: 'Marc Échec',
      party: 'Parti Éphémère',
      slogan: 'Seul contre les maires',
      originProfile: 'outsider_mediatique',
      difficulty: 'moyen',
      programText:
        'Supprimer les dotations aux communes rurales et fusionner autoritairement les mairies.',
      confirmCabinetRiskIfTriggered: true,
      dismissOnboardingCodex: true,
      clearStorage: true,
    });

    const hud = hudLocators(page);
    const gov = governanceLocators(page);
    const feed = feedLocators(page);
    const wizard = wizardLocators(page);
    const risk = cabinetRiskLocators(page);

    await expect(hud.shell).toHaveAttribute('data-phase', 'campaign');
    await expect(hud.playerName).toContainText('Marc Échec');

    // Deliberately perform ZERO mayor lobbying actions and advance past March 12, 2027
    const result = await advanceToDate(page, '2027-03-16', {
      speed: 4,
      autoResolveModals: 'first',
      maxIterations: 500,
    });

    expect(
      result.stoppedReason === 'game_ended' || (await gov.endGameSummary.isVisible()),
      'Ne pas réunir les 500 parrainages en Moyen doit entraîner une disqualification éliminatoire',
    ).toBe(true);

    await expect(gov.endGameSummary).toBeVisible();
    await assertFrenchUiOnly(page);

    const summaryText = await gov.endGameSummary.innerText();
    expect(
      summaryText,
      "L'écran de défaite doit expliquer la disqualification aux 500 parrainages / 30 départements",
    ).toMatch(/parrainages|500|Conseil constitutionnel|disqualifi|élimin/i);

    // Recovery: start a brand-new game from EndGameSummary and assert ZERO leaked state
    await expect(gov.newGameBtn).toBeVisible();
    await gov.newGameBtn.click();
    await expect(wizard.root).toBeVisible();

    await fillWizardStep1(page, {
      name: 'Claire Renouveau',
      party: 'Mouvement Neuf',
      slogan: 'Un nouveau départ',
    });
    await fillWizardStep2(page, {
      originProfile: 'maire_de_terrain',
    });
    await fillWizardStep3(page, {
      programText: "Soutenir les PME françaises et renforcer l'éducation nationale.",
      difficulty: 'moyen',
    });

    await wizard.launchBtn.click();
    await expect(hud.shell.or(risk.modal)).toBeVisible();
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }
    await expect(hud.shell).toBeVisible();
    await expect(hud.shell).toHaveAttribute('data-phase', 'campaign');
    await expect(hud.playerName).toContainText('Claire Renouveau');

    const freshClock = await readClockState(page);
    expect(freshClock.dateISO, 'La nouvelle partie doit repartir au 4 janvier 2027').toBe(
      '2027-01-04',
    );
    expect(freshClock.day).toBeLessThanOrEqual(1);

    const visibleBody = await page.locator('body').innerText();
    expect(visibleBody, "L'ancien nom de candidat ne doit pas fuiter dans la nouvelle partie").not.toContain(
      'Marc Échec',
    );
    expect(visibleBody, "L'ancien nom de parti ne doit pas fuiter dans la nouvelle partie").not.toContain(
      'Parti Éphémère',
    );

    if (await feed.chroniclePanel.isVisible()) {
      const chronicleText = await feed.chroniclePanel.innerText();
      expect(chronicleText).not.toMatch(/disqualifi|12 mars 2027|Marc Échec/i);
    }

    consoleGuard.assertZeroErrors();
  });

  test('4.3B Défaite électorale dans les urnes (1er ou 2nd tour) puis nouvelle partie propre sans fuite d’état', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.DEFEAT_BALLOT,
      name: 'Luc Battu',
      party: 'Front Isolé',
      slogan: 'Rigueur totale',
      originProfile: 'maire_de_terrain',
      difficulty: 'difficile',
      programText: "Protéger nos communes rurales et équilibrer les comptes de l'État.",
      confirmCabinetRiskIfTriggered: true,
      dismissOnboardingCodex: true,
      clearStorage: true,
    });

    const hud = hudLocators(page);
    const camp = campaignLocators(page);
    const gov = governanceLocators(page);
    const ft = freeTextModalLocators(page);
    const risk = cabinetRiskLocators(page);
    const wizard = wizardLocators(page);

    const sabotageModalHandler = async (
      p: typeof page,
      info: ModalInterruptInfo,
    ): Promise<'continue' | 'stop'> => {
      if (info.kind === 'endgame') {
        return 'stop';
      }
      if (info.kind === 'cabinet_risk') {
        await cabinetRiskLocators(p).confirmBtn.click();
        return 'continue';
      }
      if (info.kind === 'election') {
        const electionModal = campaignLocators(p).electionModal;
        const outcome = await electionModal.getAttribute('data-outcome');
        await campaignLocators(p).electionContinueBtn.click();
        if (outcome === 'eliminated' || outcome === 'defeated') {
          return 'stop';
        }
        return 'continue';
      }
      if (info.kind === 'debate') {
        const c = campaignLocators(p);
        for (let r = 0; r < 12; r += 1) {
          if (!(await c.debateModal.isVisible())) break;
          if (await c.debateFinishBtn.isVisible()) {
            await c.debateFinishBtn.click();
            break;
          }
          const lastChoice = c.debateChoiceButtons.last();
          if (await lastChoice.isVisible()) {
            await lastChoice.click();
          } else {
            break;
          }
        }
        return 'continue';
      }
      if (info.kind === 'decision') {
        const d = decisionModalLocators(p);
        const count = await d.choices.count();
        await d.choiceByIndex(Math.max(0, count - 1)).click();
      }
      return 'continue';
    };

    // Step 1: Gather 500 parrainages before March 12 so the candidate genuinely reaches the ballot
    for (let step = 0; step < 22; step += 1) {
      const clockNow = await readClockState(page);
      if (clockNow.dateISO >= '2027-03-12') break;

      await openCampaignDrawer(page);
      const totalAttr = await camp.parrainagesTracker.getAttribute('data-total');
      const deptsAttr = await camp.parrainagesTracker.getAttribute('data-depts');
      const total =
        totalAttr !== null
          ? Number.parseInt(totalAttr, 10)
          : parseFirstInt(await camp.parrainagesTotal.innerText());
      const depts =
        deptsAttr !== null
          ? Number.parseInt(deptsAttr, 10)
          : parseFirstInt(await camp.parrainagesDepts.innerText());

      if (total >= 500 && depts >= 30) {
        break;
      }

      if ((await camp.mayorsBtn.isVisible()) && (await camp.mayorsBtn.isEnabled())) {
        await camp.mayorsBtn.click();
        if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
          await camp.actionSubmitBtn.click();
        }
      }

      const m = await detectVisibleModal(page);
      if (m && m.kind !== 'endgame') {
        await sabotageModalHandler(page, m);
      }

      await advanceSimulatedDays(page, 3, {
        speed: 4,
        modalHandler: sabotageModalHandler,
      });
    }

    await advanceToDate(page, '2027-03-14', {
      speed: 4,
      modalHandler: sabotageModalHandler,
    });
    await expect(hud.shell).toHaveAttribute('data-phase', 'campaign');

    // Step 2: Self-sabotage polling via deeply unpopular free-text statements
    const unpopularStatements = [
      'Augmenter immédiatement la TVA à 30% et doubler tous les impôts sur les ménages dès demain.',
      'Supprimer le SMIC, fermer les hôpitaux publics et augmenter les taxes sur les carburants.',
    ];

    for (const statement of unpopularStatements) {
      await openFreeTextModal(page);
      await ft.input.fill(statement);
      await ft.submitBtn.click();
      if (await risk.modal.isVisible()) {
        await risk.confirmBtn.click();
      }
      if (await ft.modal.isVisible()) {
        await ft.closeBtn.click();
      }
    }

    // Step 3: Advance through Round 1 (18 avril) and, if needed, Round 2 (2 mai) to ballot-box defeat
    await advanceToDate(page, '2027-05-05', {
      speed: 4,
      modalHandler: sabotageModalHandler,
      maxIterations: 700,
    });

    await expect(gov.endGameSummary).toBeVisible();
    await assertFrenchUiOnly(page);
    const outcomeText = await gov.endGameSummary.innerText();
    expect(outcomeText, "Le bilan de défaite électorale doit mentionner l'élection / défaite / tour").toMatch(
      /défaite|élimin|1er tour|2nd tour|scrutin|urnes|élection/i,
    );

    // Step 4: Clean recovery into a fresh run
    await gov.newGameBtn.click();
    await expect(wizard.root).toBeVisible();

    await fillWizardStep1(page, {
      name: 'Jeanne Espoir',
      party: 'Alliance Civique',
      slogan: 'Rassembler demain',
    });
    await fillWizardStep2(page, {
      originProfile: 'maire_de_terrain',
    });
    await fillWizardStep3(page, {
      programText: "Défendre l'industrie française et la cohésion sociale.",
      difficulty: 'moyen',
    });

    await wizard.launchBtn.click();
    await expect(hud.shell.or(risk.modal)).toBeVisible();
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }

    await expect(hud.shell).toHaveAttribute('data-phase', 'campaign');
    await expect(hud.playerName).toContainText('Jeanne Espoir');
    const recoveredClock = await readClockState(page);
    expect(recoveredClock.dateISO).toBe('2027-01-04');

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('Luc Battu');
    expect(bodyText).not.toContain('Front Isolé');

    consoleGuard.assertZeroErrors();
  });
});
