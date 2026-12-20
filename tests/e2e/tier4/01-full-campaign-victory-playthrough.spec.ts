import { expect, test } from '@playwright/test';
import {
  E2E_SEEDS,
  FRANCE_METRO_REGION_CODES,
  advanceSimulatedDays,
  advanceToDate,
  assertAllGaugesInBounds,
  assertDarkCommandCenterTheme,
  assertDecisionModeInvariants,
  assertFrenchUiOnly,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  campaignLocators,
  closeCodexModal,
  decisionModalLocators,
  detectVisibleModal,
  feedLocators,
  fillWizardStep1,
  fillWizardStep2,
  fillWizardStep3,
  governanceLocators,
  gotoApp,
  hudLocators,
  installDeterministicClock,
  mapLocators,
  openCampaignDrawer,
  openGovernanceTab,
  openParisHub,
  readAllGauges,
  readClockState,
  readWizardCompass,
  selectFranceRegion,
  startNewGameFromTitle,
  switchMapScale,
  titleLocators,
  wizardLocators,
} from '../helpers';
import type { ModalInterruptInfo } from '../helpers';

function parseFirstInt(raw: string | null): number {
  if (!raw) return 0;
  const match = raw.match(/\d+/);
  return match ? Number.parseInt(match[0], 10) : 0;
}

function parsePercentage(raw: string): number | null {
  const match = raw.replace(',', '.').match(/(\d+(?:\.\d+)?)\s*%/);
  if (!match?.[1]) return null;
  const parsed = Number.parseFloat(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

test.describe('Tier 4.1 — Parcours complet de victoire présidentielle 2027 (Campagne -> Investiture Élysée)', () => {
  test('4.1 Parcours complet du 4 janvier 2027 aux 500 parrainages, 1er tour, débat du 28 avril, 2nd tour et Investiture Élysée', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    await installDeterministicClock(page);
    await gotoApp(page, { seed: E2E_SEEDS.CAMPAIGN_VICTORY, clearStorage: true });

    // 1. Title Screen — French & Dark Command Center
    const title = titleLocators(page);
    await expect(title.root).toBeVisible();
    await assertDarkCommandCenterTheme(page);
    await assertFrenchUiOnly(page);
    await startNewGameFromTitle(page);

    // 2. 3-Step Candidate Wizard
    await fillWizardStep1(page, {
      name: 'Claire Valois',
      party: 'Rassemblement Républicain',
      slogan: 'Unir pour réussir',
    });
    await fillWizardStep2(page, {
      originProfile: 'maire_de_terrain',
    });
    await fillWizardStep3(page, {
      programText:
        "Réindustrialiser la France, défendre l'hôpital public et nos maires ruraux, protéger le pouvoir d'achat sans augmenter la TVA, investir dans le nucléaire et la souveraineté européenne.",
      difficulty: 'moyen',
    });

    const compass = await readWizardCompass(page);
    expect(
      compass.promiseCount,
      'Le programme libre doit extraire au moins 3 promesses suivies',
    ).toBeGreaterThanOrEqual(3);
    expect(compass.label.length, 'La boussole doit afficher une étiquette politique').toBeGreaterThan(
      0,
    );

    const wizard = wizardLocators(page);
    const risk = cabinetRiskLocators(page);
    const hud = hudLocators(page);

    await wizard.launchBtn.click();
    await expect(hud.shell.or(risk.modal)).toBeVisible();
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }

    await expect(hud.shell).toBeVisible();
    await expect(hud.shell).toHaveAttribute('data-phase', 'campaign');
    await expect(hud.playerName).toContainText('Claire Valois');

    const feed = feedLocators(page);
    if (await feed.codexModal.isVisible()) {
      await closeCodexModal(page);
    }

    const startClock = await readClockState(page);
    expect(startClock.dateISO, 'La campagne doit débuter le 4 janvier 2027').toBe('2027-01-04');
    await assertAllGaugesInBounds(page);

    // 3. Field Tours & 500 Parrainages Race (4 jan -> 12 mars 2027)
    const camp = campaignLocators(page);
    const map = mapLocators(page);
    const dec = decisionModalLocators(page);

    const resolveGeneralCampaignModal = async (
      p: typeof page,
      info: ModalInterruptInfo,
    ): Promise<'continue' | 'stop'> => {
      if (info.kind === 'endgame' || info.kind === 'election' || info.kind === 'debate') {
        return 'stop';
      }
      if (info.kind === 'cabinet_risk') {
        await cabinetRiskLocators(p).cancelBtn.click();
        return 'continue';
      }
      if (info.kind === 'decision') {
        const mode = info.decisionMode ?? 'guided';
        if (mode === 'consequence') {
          await assertDecisionModeInvariants(p, 'consequence');
        } else if (mode === 'guided') {
          await assertDecisionModeInvariants(p, 'guided');
        }
        await decisionModalLocators(p).choiceByIndex(0).click();
      }
      return 'continue';
    };

    const readParrainages = async () => {
      await openCampaignDrawer(page);
      await expect(camp.parrainagesTracker).toBeVisible();
      const [totalAttr, deptsAttr, maxDeptAttr, totalText, deptsText, maxDeptText] =
        await Promise.all([
          camp.parrainagesTracker.getAttribute('data-total'),
          camp.parrainagesTracker.getAttribute('data-depts'),
          camp.parrainagesMaxDept.getAttribute('data-max-dept'),
          camp.parrainagesTotal.innerText(),
          camp.parrainagesDepts.innerText(),
          camp.parrainagesMaxDept.isVisible().then((v) => (v ? camp.parrainagesMaxDept.innerText() : '')),
        ]);
      return {
        total: totalAttr !== null ? Number.parseInt(totalAttr, 10) : parseFirstInt(totalText),
        depts: deptsAttr !== null ? Number.parseInt(deptsAttr, 10) : parseFirstInt(deptsText),
        maxDept:
          maxDeptAttr !== null
            ? Number.parseInt(maxDeptAttr, 10)
            : maxDeptText
              ? parseFirstInt(maxDeptText)
              : 0,
      };
    };

    const tourRegions = ['53', '76', '84', '32', '75', '44', '28'];
    let parrainagesQualifiedBeforeDeadline = false;
    let regionIdx = 0;

    for (let step = 0; step < 24; step += 1) {
      const clockNow = await readClockState(page);
      if (clockNow.dateISO >= '2027-03-12') {
        break;
      }

      const progress = await readParrainages();
      expect(
        progress.maxDept,
        `Aucun département ne doit dépasser le plafond constitutionnel de 50 parrainages (reçu ${progress.maxDept})`,
      ).toBeLessThanOrEqual(50);

      if (progress.total >= 500 && progress.depts >= 30) {
        parrainagesQualifiedBeforeDeadline = true;
        break;
      }

      // Alternate between map region visits and mayor lobbying
      if (step % 3 === 1) {
        const regionCode = tourRegions[regionIdx % tourRegions.length] ?? FRANCE_METRO_REGION_CODES[0]!;
        await selectFranceRegion(page, regionCode);
        if (await map.inspectorActionBtn.isVisible() && (await map.inspectorActionBtn.isEnabled())) {
          await map.inspectorActionBtn.click();
        } else {
          await openCampaignDrawer(page);
          if ((await camp.visitBtn.isVisible()) && (await camp.visitBtn.isEnabled())) {
            await camp.visitBtn.click();
            if (await camp.visitRegionSelect.isVisible()) {
              await camp.visitRegionSelect.selectOption(regionCode).catch(() => undefined);
            }
            if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
              await camp.actionSubmitBtn.click();
            }
          }
        }
        regionIdx += 1;
      } else {
        await openCampaignDrawer(page);
        if ((await camp.mayorsBtn.isVisible()) && (await camp.mayorsBtn.isEnabled())) {
          await camp.mayorsBtn.click();
          if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
            await camp.actionSubmitBtn.click();
          }
        } else if ((await camp.meetingBtn.isVisible()) && (await camp.meetingBtn.isEnabled())) {
          await camp.meetingBtn.click();
          if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
            await camp.actionSubmitBtn.click();
          }
        }
      }

      const immediateModal = await detectVisibleModal(page);
      if (immediateModal && immediateModal.kind !== 'endgame') {
        await resolveGeneralCampaignModal(page, immediateModal);
      }

      await advanceSimulatedDays(page, 3, {
        speed: 4,
        modalHandler: resolveGeneralCampaignModal,
        stopWhen: async (p) => (await readClockState(p)).dateISO >= '2027-03-12',
      });
    }

    const finalParrainages = await readParrainages();
    expect(
      finalParrainages.total,
      `La candidate doit franchir le seuil des 500 parrainages avant le 12 mars (obtenu: ${finalParrainages.total})`,
    ).toBeGreaterThanOrEqual(500);
    expect(
      finalParrainages.depts,
      `Les parrainages doivent couvrir au moins 30 départements (obtenu: ${finalParrainages.depts})`,
    ).toBeGreaterThanOrEqual(30);
    expect(finalParrainages.maxDept).toBeLessThanOrEqual(50);
    expect(parrainagesQualifiedBeforeDeadline || finalParrainages.total >= 500).toBe(true);

    // Cross March 12 deadline and confirm candidacy validation
    await advanceToDate(page, '2027-03-14', {
      speed: 4,
      modalHandler: resolveGeneralCampaignModal,
    });
    await expect(hud.shell).toHaveAttribute('data-phase', 'campaign');

    // 4. Media Sprint (TV plateau & Radio matinale + Polls Barometer)
    await openParisHub(page, 'studios_tv');
    await openCampaignDrawer(page);
    if ((await camp.tvBtn.isVisible()) && (await camp.tvBtn.isEnabled())) {
      await camp.tvBtn.click();
      if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
        await camp.actionSubmitBtn.click();
      }
      if (await dec.modal.isVisible()) {
        await assertDecisionModeInvariants(page, 'guided');
        await dec.choiceByIndex(0).click();
      }
    }

    await openParisHub(page, 'maison_radio');
    await openCampaignDrawer(page);
    if ((await camp.radioBtn.isVisible()) && (await camp.radioBtn.isEnabled())) {
      await camp.radioBtn.click();
      if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
        await camp.actionSubmitBtn.click();
      }
      const postRadioModal = await detectVisibleModal(page);
      if (postRadioModal && postRadioModal.kind === 'decision') {
        await dec.choiceByIndex(0).click();
      }
    }

    // Verify Polls Barometer lists real 2027 rivals + normalized shares (~100%)
    await expect(camp.pollsPanel).toBeVisible();
    await expect(camp.pollsPlayerRow).toBeVisible();
    const rivalCount = await camp.pollsCandidateRows.count();
    expect(
      rivalCount,
      'Le baromètre doit afficher les candidats de la présidentielle 2027',
    ).toBeGreaterThanOrEqual(10);

    let pollSum = parsePercentage(await camp.pollsPlayerRow.innerText()) ?? 0;
    for (let i = 0; i < rivalCount; i += 1) {
      const rowText = await camp.pollsCandidateRows.nth(i).innerText();
      const pct = parsePercentage(rowText);
      if (pct !== null) {
        pollSum += pct;
      }
    }
    expect(pollSum, `La somme des intentions de vote doit approcher 100% (reçu ${pollSum}%)`).toBeGreaterThanOrEqual(98.0);
    expect(pollSum, `La somme des intentions de vote doit approcher 100% (reçu ${pollSum}%)`).toBeLessThanOrEqual(102.0);

    // 5. Advance to 1er Tour (18 avril 2027) while maintaining campaign momentum
    for (let sprint = 0; sprint < 10; sprint += 1) {
      if (await camp.electionModal.isVisible()) {
        break;
      }
      const clockNow = await readClockState(page);
      if (clockNow.dateISO >= '2027-04-19') {
        break;
      }
      await openCampaignDrawer(page);
      const mediaBtn = sprint % 2 === 0 ? camp.tvBtn : camp.radioBtn;
      if ((await mediaBtn.isVisible()) && (await mediaBtn.isEnabled())) {
        await mediaBtn.click();
        if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
          await camp.actionSubmitBtn.click();
        }
        const m = await detectVisibleModal(page);
        if (m && m.kind === 'decision') {
          await dec.choiceByIndex(0).click();
        }
      }
      const res = await advanceSimulatedDays(page, 4, {
        speed: 4,
        modalHandler: resolveGeneralCampaignModal,
        stopWhen: async (p) => campaignLocators(p).electionModal.isVisible(),
      });
      if (res.lastModal?.kind === 'election' || (await camp.electionModal.isVisible())) {
        break;
      }
    }

    await expect(camp.electionModal).toBeVisible();
    await expect(camp.electionModal).toHaveAttribute('data-round', '1');
    await expect(camp.electionModal).toHaveAttribute('data-outcome', 'qualified');
    const round1Clock = await readClockState(page);
    expect(round1Clock.isPaused, 'La soirée électorale du 1er tour doit mettre en pause le temps').toBe(true);
    expect(await camp.electionResultRows.count()).toBeGreaterThanOrEqual(10);
    await camp.electionContinueBtn.click();
    await expect(hud.shell).toHaveAttribute('data-phase', 'between_rounds');

    // 6. Between-Rounds & Televised Debate (28 avril 2027 — Guided + Free-Text Rebuttal)
    await advanceToDate(page, '2027-04-29', {
      speed: 4,
      modalHandler: resolveGeneralCampaignModal,
      stopWhen: async (p) => campaignLocators(p).debateModal.isVisible(),
    });

    await expect(camp.debateModal).toBeVisible();
    await expect(camp.debateOpponent).toBeVisible();
    expect((await camp.debateOpponent.innerText()).trim().length).toBeGreaterThan(2);
    await expect(camp.debateMomentum).toBeVisible();

    let usedFreeTextInDebate = false;
    let guidedDebateRounds = 0;

    for (let round = 0; round < 12; round += 1) {
      if (!(await camp.debateModal.isVisible())) {
        break;
      }
      if (await camp.debateFinishBtn.isVisible()) {
        await camp.debateFinishBtn.click();
        break;
      }

      if (!usedFreeTextInDebate && (await camp.debateHybridToggle.isVisible())) {
        await camp.debateHybridToggle.click();
        const hybridInput = dec.hybridInput.or(camp.debateModal.locator('textarea'));
        await expect(hybridInput).toBeVisible();
        await hybridInput.fill(
          "Je protège les classes moyennes, l'hôpital public et nos entreprises sans sacrifier nos finances",
        );
        const hybridSubmit = dec.hybridSubmit.or(
          camp.debateModal.getByRole('button', { name: /^(Répondre|Valider|Envoyer|Soumettre)$/i }),
        );
        await hybridSubmit.click();
        if (await risk.modal.isVisible()) {
          await risk.confirmBtn.click();
        }
        usedFreeTextInDebate = true;
        continue;
      }

      const choiceCount = await camp.debateChoiceButtons.count();
      expect(choiceCount, 'Chaque thème du débat guidé doit proposer 2 à 4 réponses').toBeGreaterThanOrEqual(2);
      expect(choiceCount, 'Chaque thème du débat guidé doit proposer 2 à 4 réponses').toBeLessThanOrEqual(4);
      await camp.debateChoiceButtons.first().click();
      guidedDebateRounds += 1;
    }

    await expect(camp.debateModal).toBeHidden();
    expect(
      usedFreeTextInDebate,
      'Le débat du 28 avril doit permettre une réplique en saisie libre',
    ).toBe(true);
    expect(
      guidedDebateRounds,
      'Le débat du 28 avril doit comporter au moins une manche à choix guidés',
    ).toBeGreaterThanOrEqual(1);

    // Snapshot gauges before 2nd Tour & Investiture transition
    const preInvestitureGauges = await readAllGauges(page);

    // 7. 2nd Tour Victory (2 mai 2027) & Élysée Investiture (13–14 mai 2027)
    await advanceToDate(page, '2027-05-04', {
      speed: 4,
      modalHandler: resolveGeneralCampaignModal,
      stopWhen: async (p) => campaignLocators(p).electionModal.isVisible(),
    });

    await expect(camp.electionModal).toBeVisible();
    await expect(camp.electionModal).toHaveAttribute('data-round', '2');
    await expect(camp.electionModal).toHaveAttribute('data-outcome', 'elected');
    await camp.electionContinueBtn.click();

    await advanceToDate(page, '2027-05-16', {
      speed: 4,
      modalHandler: resolveGeneralCampaignModal,
      stopWhen: async (p) => (await hudLocators(p).shell.getAttribute('data-phase')) === 'presidency',
    });

    await expect(hud.shell).toHaveAttribute('data-phase', 'presidency');

    // Verify governing Paris hubs are unlocked & interactive
    await switchMapScale(page, 'paris');
    await expect(map.parisHub('elysee')).toBeVisible();
    await expect(map.parisHub('matignon')).toBeVisible();
    await expect(map.parisHub('assemblee')).toBeVisible();
    await expect(map.parisHub('bercy')).toBeVisible();

    // State continuity invariant: promises & gauges preserved into Presidency
    const postInvestitureGauges = await assertAllGaugesInBounds(page);
    expect(
      Math.abs(postInvestitureGauges.financesPubliques - preInvestitureGauges.financesPubliques),
      'Les finances publiques doivent être conservées lors de la transition vers la Présidence',
    ).toBeLessThanOrEqual(25);

    await openGovernanceTab(page, 'promises');
    const gov = governanceLocators(page);
    await expect(gov.promisesPanel).toBeVisible();
    expect(
      await gov.promiseRows.count(),
      'Les promesses du programme de campagne doivent être conservées à la Présidence',
    ).toBeGreaterThanOrEqual(3);

    consoleGuard.assertZeroErrors();
  });
});
