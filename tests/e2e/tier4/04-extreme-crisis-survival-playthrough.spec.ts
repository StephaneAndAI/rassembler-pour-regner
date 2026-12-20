import { expect, test } from '@playwright/test';
import {
  E2E_SEEDS,
  advanceSimulatedDays,
  assertAllGaugesInBounds,
  assertDecisionModeInvariants,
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
  openNewsFeed,
  readClockState,
  startNewGameFromTitle,
  switchMapScale,
  wizardLocators,
} from '../helpers';
import type { ModalInterruptInfo } from '../helpers';

type CrisisDomain = 'flood_orsec' | 'drought_wildfire' | 'unrest' | 'geopolitics' | 'cabinet' | 'pandemic';

function classifyCrisisDomains(text: string): CrisisDomain[] {
  const found: CrisisDomain[] = [];
  if (/inondation|crue|orsec/i.test(text)) found.push('flood_orsec');
  if (/s[ée]cheresse|incendie|m[ée]ga-?feu|canadair|canicule/i.test(text)) {
    found.push('drought_wildfire');
  }
  if (/gilets?\s+jaunes?|[ée]meute|manifestation|gr[èe]ve|tension sociale|blocus/i.test(text)) {
    found.push('unrest');
  }
  if (/guerre|conflit|ukraine|otan|moyen-orient|diplomat|ultimatum|g[ée]opolitique/i.test(text)) {
    found.push('geopolitics');
  }
  if (/ministre|matignon|cabinet|d[ée]mission|fuite|censure/i.test(text)) found.push('cabinet');
  if (/pand[ée]mie|[ée]pid[ée]mie|virus|confinement|sanitaire/i.test(text)) found.push('pandemic');
  return found;
}

test.describe('Tier 4.4 — Survie aux crises en mode Extrême (pandémie ~20 %, deltas masqués, crises multi-domaines)', () => {
  test('4.4A Mode Extrême : divulgation pandémie ~20 %, deltas numériques masqués, parcours de crises multi-domaines et survie au-dessus des seuils d’effondrement', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    await installDeterministicClock(page);
    await gotoApp(page, { seed: E2E_SEEDS.EXTREME_SURVIVAL, clearStorage: true });

    await startNewGameFromTitle(page);
    await fillWizardStep1(page, {
      name: 'Hélène Bastion',
      party: 'Front de Stabilité',
      slogan: 'Tenir le cap dans la tempête',
    });
    await fillWizardStep2(page, {
      originProfile: 'maire_de_terrain',
    });

    // 1. Audit difficulty cards & pandemic eligibility disclosure (0% Facile/Moyen vs ~20% Extrême)
    const wizard = wizardLocators(page);
    await expect(wizard.difficultyCard('facile')).toBeVisible();
    await expect(wizard.difficultyCard('moyen')).toBeVisible();
    await expect(wizard.difficultyCard('extreme')).toBeVisible();

    const facileText = await wizard.difficultyCard('facile').innerText();
    const moyenText = await wizard.difficultyCard('moyen').innerText();
    const extremeText = await wizard.difficultyCard('extreme').innerText();

    expect(
      facileText,
      'La carte Facile doit indiquer que la pandémie est désactivée (0 %)',
    ).toMatch(/0\s*%|d[ée]sactiv|aucune|sans pand[ée]mie/i);
    expect(
      moyenText,
      'La carte Moyen doit indiquer que la pandémie est désactivée (0 %)',
    ).toMatch(/0\s*%|d[ée]sactiv|aucune|sans pand[ée]mie/i);
    expect(
      extremeText,
      'La carte Extrême doit divulguer la probabilité de pandémie (~20 % / 1 chance sur 5)',
    ).toMatch(/20\s*%|1\s*(chance\s*)?(sur|\/)\s*5|pand[ée]m/i);

    await fillWizardStep3(page, {
      programText:
        "Investir massivement dans l'hôpital public, la sécurité civile, l'équilibre des finances publiques, la résilience climatique et la défense européenne.",
      difficulty: 'extreme',
    });

    const hud = hudLocators(page);
    const risk = cabinetRiskLocators(page);
    const feed = feedLocators(page);
    const camp = campaignLocators(page);
    const map = mapLocators(page);
    const gov = governanceLocators(page);

    await wizard.launchBtn.click();
    await expect(hud.shell.or(risk.modal)).toBeVisible();
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }
    await expect(hud.shell).toBeVisible();
    if (await feed.codexModal.isVisible()) {
      await closeCodexModal(page);
    }

    // 2. Track hidden numeric deltas & multi-domain crisis gauntlet
    let verifiedHiddenNumericDeltas = false;
    let handledCrisisDecisions = 0;
    const encounteredDomains = new Set<CrisisDomain>();

    const crisisStabilizerHandler = async (
      p: typeof page,
      info: ModalInterruptInfo,
    ): Promise<'continue' | 'stop'> => {
      if (info.kind === 'endgame') {
        return 'stop';
      }
      if (info.kind === 'cabinet_risk') {
        await cabinetRiskLocators(p).cancelBtn.click();
        return 'continue';
      }
      if (info.kind === 'election') {
        await campaignLocators(p).electionContinueBtn.click();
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
          if (await c.debateChoiceButtons.first().isVisible()) {
            await c.debateChoiceButtons.first().click();
          } else {
            break;
          }
        }
        return 'continue';
      }
      if (info.kind === 'decision') {
        const d = decisionModalLocators(p);
        const modalText = await d.modal.innerText();
        for (const domain of classifyCrisisDomains(modalText)) {
          encounteredDomains.add(domain);
        }

        if (info.decisionMode === 'consequence') {
          await assertDecisionModeInvariants(p, 'consequence');
          handledCrisisDecisions += 1;
          await d.choiceByIndex(0).click();
          return 'continue';
        }

        if (info.decisionMode === 'guided') {
          await assertDecisionModeInvariants(p, 'guided');
          if (!verifiedHiddenNumericDeltas) {
            const deltaPreviewCount = await d.choiceDeltaPreviews.count();
            for (let i = 0; i < deltaPreviewCount; i += 1) {
              const previewText = await d.choiceDeltaPreviews.nth(i).innerText();
              expect(
                previewText,
                `En mode Extrême, les deltas numériques exacts doivent être masqués (reçu "${previewText}")`,
              ).not.toMatch(/[+-]\s*\d+\s*(pts?|%)/);
            }
            const choicesCount = await d.choices.count();
            for (let i = 0; i < choicesCount; i += 1) {
              const btnText = await d.choices.nth(i).innerText();
              expect(
                btnText,
                `Les boutons de choix en mode Extrême ne doivent pas révéler de deltas numériques exacts ("${btnText}")`,
              ).not.toMatch(/[+-]\s*\d+\s*(pts?|%)/);
            }
            verifiedHiddenNumericDeltas = true;
          }
        }

        handledCrisisDecisions += 1;
        await d.choiceByIndex(0).click();
      }
      return 'continue';
    };

    // Ensure at least one guided prompt is checked early via TV/visit action if none appeared yet
    await openCampaignDrawer(page);
    if ((await camp.tvBtn.isVisible()) && (await camp.tvBtn.isEnabled())) {
      await camp.tvBtn.click();
      if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
        await camp.actionSubmitBtn.click();
      }
      const m = await detectVisibleModal(page);
      if (m && m.kind !== 'endgame') {
        await crisisStabilizerHandler(page, m);
      }
    }

    // Run multi-month/multi-year Extreme survival gauntlet (actively securing parrainages first, then stabilizing crises)
    for (let cycle = 0; cycle < 40; cycle += 1) {
      const phase = await hud.shell.getAttribute('data-phase');
      if (phase === 'ended' || (await gov.endGameSummary.isVisible())) {
        break;
      }

      const clockNow = await readClockState(page);

      if (phase === 'campaign' && clockNow.dateISO < '2027-03-12') {
        await openCampaignDrawer(page);
        const validated = await camp.parrainagesTracker.getAttribute('data-validated');
        if (validated !== 'true' && (await camp.mayorsBtn.isVisible()) && (await camp.mayorsBtn.isEnabled())) {
          await camp.mayorsBtn.click();
          if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
            await camp.actionSubmitBtn.click();
          }
          const m = await detectVisibleModal(page);
          if (m && m.kind !== 'endgame') {
            await crisisStabilizerHandler(page, m);
          }
        }
      }

      if (phase === 'presidency' && cycle % 6 === 0) {
        // Check Cabinet for any vacant pole and fill it to survive Extreme loyalty decay
        await openGovernanceTab(page, 'cabinet');
        const replaceBtn = gov.cabinetPanel.locator('[data-testid^="cabinet-replace-btn-"]').first();
        if ((await replaceBtn.isVisible()) && (await replaceBtn.isEnabled())) {
          const cardText = await gov.cabinetPanel.innerText();
          if (/vacant|d[ée]mission/i.test(cardText)) {
            encounteredDomains.add('cabinet');
            await replaceBtn.click();
            if (await gov.poolModal.isVisible()) {
              await gov.poolCandidates.first().click();
            }
          }
        }
      }

      const stepDays = phase === 'presidency' ? 18 : 6;
      const adv = await advanceSimulatedDays(page, stepDays, {
        speed: 4,
        modalHandler: crisisStabilizerHandler,
      });

      // Scan News Feed, Chronicle, and Map hazard overlays for encountered crisis categories
      await openNewsFeed(page);
      const newsText = await feed.newsPanel.innerText();
      for (const domain of classifyCrisisDomains(newsText)) {
        encounteredDomains.add(domain);
      }

      if (await feed.chroniclePanel.isVisible()) {
        const chronicleText = await feed.chroniclePanel.innerText();
        for (const domain of classifyCrisisDomains(chronicleText)) {
          encounteredDomains.add(domain);
        }
      }

      if (cycle % 5 === 0) {
        await switchMapScale(page, 'national');
        for (const kind of ['flood', 'drought', 'wildfire', 'pandemic', 'protest', 'gilets_jaunes', 'riot'] as const) {
          if ((await map.hazardOverlay(kind).count()) > 0) {
            if (kind === 'flood') encounteredDomains.add('flood_orsec');
            if (kind === 'drought' || kind === 'wildfire') encounteredDomains.add('drought_wildfire');
            if (kind === 'pandemic') encounteredDomains.add('pandemic');
            if (kind === 'protest' || kind === 'gilets_jaunes' || kind === 'riot') {
              encounteredDomains.add('unrest');
            }
          }
        }
      }

      if (adv.dateISO >= '2028-09-01' && encounteredDomains.size >= 2 && verifiedHiddenNumericDeltas) {
        break;
      }
    }

    // 3. Survival & Gauntlet Assertions
    expect(
      verifiedHiddenNumericDeltas,
      'Le mode Extrême doit masquer les deltas numériques exacts sur les choix guidés',
    ).toBe(true);
    expect(
      encounteredDomains.size,
      `Au moins 2 domaines de crises distincts doivent être affrontés en mode Extrême (rencontrés: ${[...encounteredDomains].join(', ')})`,
    ).toBeGreaterThanOrEqual(2);

    expect(
      handledCrisisDecisions,
      'Le joueur doit résoudre au moins 1 décision de crise ou dilemme durant le parcours Extrême',
    ).toBeGreaterThanOrEqual(1);

    const finalPhase = await hud.shell.getAttribute('data-phase');
    expect(
      finalPhase,
      'Le joueur doit survivre à la vague de crises en mode Extrême sans effondrement prématuré',
    ).not.toBe('ended');

    const finalGauges = await assertAllGaugesInBounds(page);
    expect(finalGauges.popularite, 'Popularité maintenue au-dessus du seuil critique').toBeGreaterThanOrEqual(15);
    expect(finalGauges.financesPubliques, 'Finances publiques maintenues au-dessus du seuil critique').toBeGreaterThanOrEqual(15);
    expect(finalGauges.sante, 'Santé maintenue au-dessus du seuil critique').toBeGreaterThanOrEqual(20);
    expect(finalGauges.securite, 'Sécurité maintenue au-dessus du seuil critique').toBeGreaterThanOrEqual(20);

    consoleGuard.assertZeroErrors();
  });

  test('4.4B Mode Extrême : déclenchement et gestion d’un arc pandémique éligible (~20 %) sans blocage', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    await installDeterministicClock(page);
    await gotoApp(page, { seed: E2E_SEEDS.EXTREME_PANDEMIC_HIT, clearStorage: true });

    await startNewGameFromTitle(page);
    await fillWizardStep1(page, {
      name: 'Claire Rempart',
      party: 'Cohésion Sanitaire',
      slogan: 'Protéger chaque citoyen',
    });
    await fillWizardStep2(page, {
      originProfile: 'maire_de_terrain',
    });
    await fillWizardStep3(page, {
      programText:
        "Renforcer massivement l'hôpital public, les stocks stratégiques de santé et la protection civile.",
      difficulty: 'extreme',
    });

    const wizard = wizardLocators(page);
    const hud = hudLocators(page);
    const risk = cabinetRiskLocators(page);
    const feed = feedLocators(page);
    const camp = campaignLocators(page);
    const map = mapLocators(page);
    const gov = governanceLocators(page);

    await wizard.launchBtn.click();
    await expect(hud.shell.or(risk.modal)).toBeVisible();
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }
    await expect(hud.shell).toBeVisible();
    if (await feed.codexModal.isVisible()) {
      await closeCodexModal(page);
    }

    let pandemicObserved = false;

    const pandemicHandler = async (
      p: typeof page,
      info: ModalInterruptInfo,
    ): Promise<'continue' | 'stop'> => {
      if (info.kind === 'endgame') return 'stop';
      if (info.kind === 'cabinet_risk') {
        await cabinetRiskLocators(p).cancelBtn.click();
        return 'continue';
      }
      if (info.kind === 'election') {
        await campaignLocators(p).electionContinueBtn.click();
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
          if (await c.debateChoiceButtons.first().isVisible()) {
            await c.debateChoiceButtons.first().click();
          } else {
            break;
          }
        }
        return 'continue';
      }
      if (info.kind === 'decision') {
        const d = decisionModalLocators(p);
        const text = await d.modal.innerText();
        if (/pand[ée]mie|[ée]pid[ée]mie|virus|confinement|plan blanc|crise sanitaire/i.test(text)) {
          pandemicObserved = true;
        }
        if (info.decisionMode === 'consequence') {
          await assertDecisionModeInvariants(p, 'consequence');
        } else if (info.decisionMode === 'guided') {
          await assertDecisionModeInvariants(p, 'guided');
        }
        await d.choiceByIndex(0).click();
      }
      return 'continue';
    };

    for (let cycle = 0; cycle < 45; cycle += 1) {
      const phase = await hud.shell.getAttribute('data-phase');
      if (phase === 'ended' || (await gov.endGameSummary.isVisible())) {
        break;
      }

      const clockNow = await readClockState(page);
      if (phase === 'campaign' && clockNow.dateISO < '2027-03-12') {
        await openCampaignDrawer(page);
        const validated = await camp.parrainagesTracker.getAttribute('data-validated');
        if (validated !== 'true' && (await camp.mayorsBtn.isVisible()) && (await camp.mayorsBtn.isEnabled())) {
          await camp.mayorsBtn.click();
          if ((await camp.actionSubmitBtn.isVisible()) && (await camp.actionSubmitBtn.isEnabled())) {
            await camp.actionSubmitBtn.click();
          }
          const m = await detectVisibleModal(page);
          if (m && m.kind !== 'endgame') {
            await pandemicHandler(page, m);
          }
        }
      }

      const stepDays = phase === 'presidency' ? 20 : 6;
      const adv = await advanceSimulatedDays(page, stepDays, {
        speed: 4,
        modalHandler: pandemicHandler,
      });

      await openNewsFeed(page);
      if (/pand[ée]mie|[ée]pid[ée]mie|virus|crise sanitaire/i.test(await feed.newsPanel.innerText())) {
        pandemicObserved = true;
      }

      if (cycle % 4 === 0) {
        await switchMapScale(page, 'national');
        if ((await map.hazardOverlay('pandemic').count()) > 0) {
          pandemicObserved = true;
        }
      }

      if (pandemicObserved && adv.dateISO >= '2027-08-01') {
        break;
      }
    }

    expect(
      pandemicObserved,
      'Sur la graine calibrée Extrême (EXTREME_PANDEMIC_HIT), un événement pandémique éligible (~20 %) doit se déclencher et être gérable sans blocage',
    ).toBe(true);
    expect(await hud.shell.getAttribute('data-phase')).not.toBe('ended');
    await assertAllGaugesInBounds(page);

    consoleGuard.assertZeroErrors();
  });
});
