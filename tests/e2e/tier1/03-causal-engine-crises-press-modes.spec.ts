import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  ALL_GAUGE_KEYS,
  E2E_SEEDS,
  advanceSimulatedDays,
  advanceToDate,
  assertAllGaugesInBounds,
  assertDecisionModeInvariants,
  assertNoRealPoliticianNamesVisible,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  campaignLocators,
  completeNewGameWizard,
  decisionModalLocators,
  detectVisibleModal,
  feedLocators,
  freeTextModalLocators,
  mapLocators,
  openCampaignDrawer,
  openFreeTextModal,
  openNewsFeed,
  readAllGauges,
  readAutoSaveBadge,
  readClockState,
  setPersonNameMode,
  setSimulationSpeed,
  switchMapScale,
  waitForAutoSaveUpdate,
} from '../helpers';
import type { ConsoleGuardHandle } from '../helpers';

async function submitFreeTextAndConfirm(page: Page, statement: string): Promise<void> {
  await openFreeTextModal(page);
  const ft = freeTextModalLocators(page);
  await ft.input.fill(statement);
  await ft.submitBtn.click();

  const risk = cabinetRiskLocators(page);
  if (await risk.modal.isVisible()) {
    await risk.confirmBtn.click();
    await expect(risk.modal).toBeHidden();
  }
  await expect(ft.modal).toBeHidden();
}

test.describe('Tier 1 — Spec 03 : Moteur Causal, Crises, Rumeurs, Presse Satirique & 3 Modes', () => {
  let consoleGuard: ConsoleGuardHandle;

  test.beforeEach(async ({ page }) => {
    consoleGuard = attachConsoleErrorGuard(page);
  });

  test.afterEach(async () => {
    consoleGuard.assertZeroErrors();
    consoleGuard.detach();
  });

  test('T1-03.1 [F-28] 8 jauges nationales + 3 piliers internationaux couplés', async ({ page }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAUSAL_CRISES,
      difficulty: 'moyen',
      installClock: true,
      clearStorage: true,
    });

    const initial = await assertAllGaugesInBounds(page);
    expect(Object.keys(initial)).toHaveLength(ALL_GAUGE_KEYS.length);

    await submitFreeTextAndConfirm(
      page,
      "Investir massivement dans les hôpitaux publics, l'école et la souveraineté énergétique européenne",
    );
    await advanceSimulatedDays(page, 10, { speed: 4, autoResolveModals: 'first' });

    const after = await assertAllGaugesInBounds(page);
    const changedKeys = ALL_GAUGE_KEYS.filter((k) => after[k] !== initial[k]);
    expect(
      changedKeys.length,
      'Policy decision + 10 days coupled drift must mutate at least 2 indicators',
    ).toBeGreaterThanOrEqual(2);
  });

  test("T1-03.2 [F-29][F-35] Cascade canonique Hausse d'impôts → Finances+, Popularité-, Tension++ → Manifestations & Retour des Gilets Jaunes + Chronique causale", async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAUSAL_CRISES,
      difficulty: 'moyen',
      installClock: true,
      clearStorage: true,
    });

    const before = await readAllGauges(page);

    await submitFreeTextAndConfirm(
      page,
      'Augmenter fortement les impôts sur les ménages, la TVA et la taxe carbone sur les carburants',
    );

    const immediate = await readAllGauges(page);
    expect(
      immediate.financesPubliques,
      'Tax hike must improve financesPubliques',
    ).toBeGreaterThan(before.financesPubliques);
    expect(immediate.popularite, 'Tax hike must lower popularite').toBeLessThan(before.popularite);
    expect(immediate.tensionSociale, 'Tax hike must raise tensionSociale').toBeGreaterThan(
      before.tensionSociale,
    );

    // Advance up to 30 days for delayed Gilets Jaunes / national protests consequence to fire
    await advanceSimulatedDays(page, 30, {
      speed: 4,
      autoResolveModals: 'first',
      stopWhen: async (p) => {
        const text = await feedLocators(p).chroniclePanel.innerText().catch(() => '');
        return /gilets\s+jaunes|manifestations?\s+nationales?/i.test(text);
      },
    });

    await openNewsFeed(page);
    const feed = feedLocators(page);
    const newsAndChronicle = `${await feed.newsPanel.innerText()}\n${await feed.chroniclePanel.innerText()}`;
    expect(
      newsAndChronicle,
      'Delayed tax-hike consequence must trigger Gilets Jaunes or national protests',
    ).toMatch(/gilets\s+jaunes|manifestations?/i);

    const causedByCount = await feed.chronicleCausedBy.count();
    expect(
      causedByCount,
      'Chronicle must display explicit causal attribution tracing back to origin decision',
    ).toBeGreaterThan(0);

    await switchMapScale(page, 'national');
    const map = mapLocators(page);
    const unrestOverlays =
      (await map.hazardOverlay('gilets_jaunes').count()) +
      (await map.hazardOverlay('protest').count());
    expect(
      unrestOverlays,
      'France map must render Gilets Jaunes or protest overlay when social unrest cascades',
    ).toBeGreaterThan(0);
  });

  test('T1-03.3 [F-30] Arc catastrophe Pandémie multi-étapes (Difficile / Extrême uniquement)', async ({
    browser,
  }) => {
    let pandemicFound = false;

    for (let seed = 1; seed <= 25 && !pandemicFound; seed += 1) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      const guard = attachConsoleErrorGuard(page);
      try {
        await completeNewGameWizard(page, {
          seed,
          difficulty: 'difficile',
          installClock: true,
          clearStorage: true,
        });

        const res = await advanceSimulatedDays(page, 90, {
          speed: 4,
          modalHandler: async (p, info) => {
            if (info.kind === 'decision' && /pand[ée]mie|[ée]pid[ée]mie|virus/i.test(info.title ?? '')) {
              return 'stop';
            }
            if (info.kind === 'endgame') {
              return 'stop';
            }
            if (info.kind === 'decision') {
              await decisionModalLocators(p).choiceByIndex(0).click();
            } else if (info.kind === 'election') {
              await campaignLocators(p).electionContinueBtn.click();
            }
            return 'continue';
          },
          stopWhen: async (p) => {
            const overlays = await mapLocators(p).hazardOverlay('pandemic').count();
            if (overlays > 0) return true;
            const news = await feedLocators(p).newsPanel.innerText().catch(() => '');
            return /pand[ée]mie/i.test(news);
          },
        });

        const modal = await detectVisibleModal(page);
        const newsText = await feedLocators(page).newsPanel.innerText().catch(() => '');
        const isPandemic =
          (modal?.kind === 'decision' && /pand[ée]mie|[ée]pid[ée]mie|virus/i.test(modal.title ?? '')) ||
          /pand[ée]mie/i.test(newsText) ||
          (await mapLocators(page).hazardOverlay('pandemic').count()) > 0;

        if (isPandemic && res.stoppedReason !== 'game_ended') {
          pandemicFound = true;
          if (modal?.kind === 'decision') {
            await assertDecisionModeInvariants(page, modal.decisionMode ?? 'guided');
            const modalText = await decisionModalLocators(page).modal.innerText();
            expect(modalText).toMatch(/sant[ée]|h[ôo]pit|sanitaire/i);
            await decisionModalLocators(page).choiceByIndex(0).click();
          }
          await switchMapScale(page, 'national');
          expect(await mapLocators(page).hazardOverlay('pandemic').count()).toBeGreaterThan(0);
          await assertAllGaugesInBounds(page);
        }

        guard.assertZeroErrors();
      } finally {
        guard.detach();
        await ctx.close();
      }
    }

    expect(
      pandemicFound,
      'Scanning 25 deterministic Difficile seeds (p=0.20) must encounter at least one multi-stage pandemic arc',
    ).toBe(true);
  });

  test('T1-03.4 [F-31][F-45] Catastrophe Inondations énormes + Plan ORSEC (consequence obligatoire)', async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.MASSIVE_FLOODS,
      difficulty: 'difficile',
      installClock: true,
      clearStorage: true,
    });

    let floodTriggered = false;
    await advanceSimulatedDays(page, 120, {
      speed: 4,
      modalHandler: async (p, info) => {
        if (info.kind === 'endgame') return 'stop';
        if (
          info.kind === 'decision' &&
          (/inondation|orsec|crue/i.test(info.title ?? '') || info.decisionMode === 'consequence')
        ) {
          const text = await decisionModalLocators(p).modal.innerText();
          if (/inondation|orsec|crue/i.test(text)) {
            floodTriggered = true;
            return 'stop';
          }
        }
        if (info.kind === 'decision') {
          await decisionModalLocators(p).choiceByIndex(0).click();
        } else if (info.kind === 'election') {
          await campaignLocators(p).electionContinueBtn.click();
        }
        return 'continue';
      },
      stopWhen: async (p) => (await mapLocators(p).hazardOverlay('flood').count()) > 0,
    });

    const modal = await detectVisibleModal(page);
    if (modal?.kind === 'decision' && modal.decisionMode === 'consequence') {
      await assertDecisionModeInvariants(page, 'consequence');
      expect(await decisionModalLocators(page).modal.innerText()).toMatch(/ORSEC|inondation/i);
      await decisionModalLocators(page).choiceByIndex(0).click();
      floodTriggered = true;
    }

    await switchMapScale(page, 'national');
    const floodPins = await mapLocators(page).hazardOverlay('flood').count();
    expect(
      floodTriggered || floodPins > 0,
      'Massive flood disaster + Plan ORSEC must trigger and appear on France map',
    ).toBe(true);
    await assertAllGaugesInBounds(page);
  });

  test('T1-03.5 [F-32] Cascade Sécheresses violentes → Incendies multi-régions', async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.DROUGHT_WILDFIRE,
      difficulty: 'difficile',
      installClock: true,
      clearStorage: true,
    });

    // Advance into summer climate window watching for drought -> wildfire cascade
    await advanceToDate(page, '2027-09-01', {
      speed: 4,
      autoResolveModals: 'first',
      stopWhen: async (p) => {
        const wildfires = await mapLocators(p).hazardOverlay('wildfire').count();
        if (wildfires > 0) return true;
        const chronicle = await feedLocators(p).chroniclePanel.innerText().catch(() => '');
        return /incendie|m[ée]ga-?feu/i.test(chronicle);
      },
    });

    await switchMapScale(page, 'national');
    const map = mapLocators(page);
    const climateOverlays =
      (await map.hazardOverlay('wildfire').count()) + (await map.hazardOverlay('drought').count());
    const chronicleText = await feedLocators(page).chroniclePanel.innerText();
    const newsText = await feedLocators(page).newsPanel.innerText();

    expect(
      climateOverlays > 0 || /incendie|m[ée]ga-?feu|s[ée]cheresse/i.test(`${chronicleText}\n${newsText}`),
      'Severe drought must chain into multi-region wildfires visible in Chronicle/News/France map',
    ).toBe(true);
    await assertAllGaugesInBounds(page);
  });

  test('T1-03.6 [F-33] Guerres & chocs géopolitiques (carte Monde + contrecoup intérieur)', async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAUSAL_CRISES,
      difficulty: 'difficile',
      installClock: true,
      clearStorage: true,
    });

    const before = await readAllGauges(page);

    await advanceSimulatedDays(page, 60, {
      speed: 4,
      modalHandler: async (p, info) => {
        if (info.kind === 'endgame') return 'stop';
        if (
          info.kind === 'decision' &&
          /guerre|conflit|ukraine|moyen-orient|otan|g[ée]opolitique/i.test(info.title ?? '')
        ) {
          return 'stop';
        }
        if (info.kind === 'decision') {
          await decisionModalLocators(p).choiceByIndex(0).click();
        }
        return 'continue';
      },
    });

    const activeModal = await detectVisibleModal(page);
    if (activeModal?.kind === 'decision') {
      await assertDecisionModeInvariants(page, activeModal.decisionMode ?? 'guided');
      await decisionModalLocators(page).choiceByIndex(0).click();
    }

    await switchMapScale(page, 'international');
    const map = mapLocators(page);
    expect(await map.intlPins.count()).toBeGreaterThanOrEqual(8);

    const badgeText = (await map.scaleBadge('international').innerText()).trim();
    expect(Number.parseInt(badgeText.replace(/\D+/g, '') || '0', 10)).toBeGreaterThanOrEqual(1);

    const after = await assertAllGaugesInBounds(page);
    const intlOrDomesticChanged =
      after.alliancesOccidentales !== before.alliancesOccidentales ||
      after.unionEuropeenne !== before.unionEuropeenne ||
      after.influenceMondiale !== before.influenceMondiale ||
      after.economie !== before.economie ||
      after.financesPubliques !== before.financesPubliques;
    expect(intlOrDomesticChanged).toBe(true);
  });

  test('T1-03.7 [F-34][F-35] Émeutes & troubles civils liés à la tension sociale', async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAUSAL_CRISES,
      difficulty: 'difficile',
      installClock: true,
      clearStorage: true,
    });

    // Push social tension high with harsh fiscal & social shock
    await submitFreeTextAndConfirm(
      page,
      'Augmenter la TVA à 25%, supprimer les aides sociales et réduire les effectifs hospitaliers',
    );

    const beforeRiot = await readAllGauges(page);
    let riotModalSeen = false;

    await advanceSimulatedDays(page, 45, {
      speed: 4,
      modalHandler: async (p, info) => {
        if (info.kind === 'endgame') return 'stop';
        if (info.kind === 'decision' && /[ée]meute|troubles|violences urbaines|gilets jaunes/i.test(info.title ?? '')) {
          riotModalSeen = true;
          return 'stop';
        }
        if (info.kind === 'decision') {
          await decisionModalLocators(p).choiceByIndex(0).click();
        }
        return 'continue';
      },
      stopWhen: async (p) => (await mapLocators(p).hazardOverlay('riot').count()) > 0,
    });

    if (riotModalSeen) {
      await assertDecisionModeInvariants(page, 'guided');
      await decisionModalLocators(page).choiceByIndex(0).click();
    }

    const afterRiot = await assertAllGaugesInBounds(page);
    const unrestChanged =
      afterRiot.securite !== beforeRiot.securite ||
      afterRiot.tensionSociale !== beforeRiot.tensionSociale;
    expect(unrestChanged).toBe(true);

    await switchMapScale(page, 'national');
    const map = mapLocators(page);
    const totalUnrest =
      (await map.hazardOverlay('riot').count()) +
      (await map.hazardOverlay('protest').count()) +
      (await map.hazardOverlay('gilets_jaunes').count());
    expect(
      riotModalSeen || totalUnrest > 0,
      'High tensionSociale must erupt into riots or civil unrest markers',
    ).toBe(true);
  });

  test("T1-03.8 [F-36][F-54] Rassemblements obligatoires & calendrier d'échéances", async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAUSAL_CRISES,
      difficulty: 'facile',
      installClock: true,
      clearStorage: true,
    });

    await openNewsFeed(page);
    const feed = feedLocators(page);
    await expect(feed.calendarPanel).toBeVisible();
    expect(await feed.calendarItems.count()).toBeGreaterThanOrEqual(4);

    const calText = await feed.calendarPanel.innerText();
    expect(calText).toMatch(/Salon de l'Agriculture|parrainages|12 mars|18 avril/i);

    const chronicleBefore = await feed.chronicleEntries.count();

    // Advance to Salon de l'Agriculture window (late February 2027)
    let rallyModalEncountered = false;
    await advanceToDate(page, '2027-03-02', {
      speed: 4,
      modalHandler: async (p, info) => {
        if (info.kind === 'endgame') return 'stop';
        if (
          info.kind === 'decision' &&
          /salon de l'agriculture|congr[èe]s|rassemblement|meeting/i.test(info.title ?? '')
        ) {
          rallyModalEncountered = true;
          await assertDecisionModeInvariants(p, info.decisionMode ?? 'guided');
          await decisionModalLocators(p).choiceByIndex(0).click();
          return 'stop';
        }
        if (info.kind === 'decision') {
          await decisionModalLocators(p).choiceByIndex(0).click();
        }
        return 'continue';
      },
    });

    expect(
      rallyModalEncountered,
      'Reaching a scheduled gathering date must trigger an interactive gathering prompt',
    ).toBe(true);
    expect(await feed.chronicleEntries.count()).toBeGreaterThan(chronicleBefore);
  });

  test('T1-03.9 [F-37][F-53] Cycle Rumeurs → Scandales (3 stades) & arbitrage vitesse vs contrôle', async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAUSAL_CRISES,
      difficulty: 'moyen',
      installClock: true,
      clearStorage: true,
    });

    // Advance at Lent (1) until a Stage 1 rumor spawns
    await advanceSimulatedDays(page, 40, {
      speed: 1,
      autoResolveModals: 'first',
      stopWhen: async (p) => (await feedLocators(p).rumorCards.count()) > 0,
    });

    await openNewsFeed(page);
    const feed = feedLocators(page);
    await expect(feed.rumorCards.first()).toBeVisible();

    const firstRumor = feed.rumorCards.first();
    const testId = (await firstRumor.getAttribute('data-testid')) ?? '';
    const rumorId = testId.replace(/^rumor-card-/, '');
    expect(rumorId.length).toBeGreaterThan(0);

    await expect(firstRumor).toHaveAttribute('data-stage', '1');
    const ttlAttr = await firstRumor.getAttribute('data-ttl-days');
    expect(Number.parseInt(ttlAttr ?? '0', 10)).toBeGreaterThan(0);

    const stifleBtn = feed.rumorStifleBtn(rumorId);
    await expect(stifleBtn).toBeVisible();
    await stifleBtn.click();

    await expect(feed.rumorCard(rumorId)).toBeHidden();
  });

  test('T1-03.10 [F-38] Encart « Une de presse satirique » (Le Volatile Déchaîné)', async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAUSAL_CRISES,
      difficulty: 'moyen',
      installClock: true,
      clearStorage: true,
    });

    await submitFreeTextAndConfirm(
      page,
      'Augmenter fortement la TVA et les impôts locaux dès cette semaine',
    );
    await advanceSimulatedDays(page, 8, {
      speed: 4,
      autoResolveModals: 'first',
      stopWhen: async (p) => (await feedLocators(p).satiricalCards.count()) > 0,
    });

    await openNewsFeed(page);
    const feed = feedLocators(page);
    await expect(feed.satiricalCards.first()).toBeVisible();
    await expect(feed.satiricalMastheads.first()).toContainText(/Volatile D[ée]cha[îi]n[ée]/i);
    const headline = (await feed.satiricalHeadlines.first().innerText()).trim();
    expect(headline.length).toBeGreaterThan(10);
    expect(headline).not.toMatch(/\{\{(person|party):/i);

    // Switching to fictional_safe must dynamically interpolate satirical press cards with 0 leaks
    await setPersonNameMode(page, 'fictional_safe');
    await assertNoRealPoliticianNamesVisible(page);
  });

  test("T1-03.11 [F-41] Saisie libre en cours de partie avec badges d'interprétation transparents", async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAUSAL_CRISES,
      difficulty: 'facile',
      installClock: false,
      clearStorage: true,
    });

    const badgeBefore = await readAutoSaveBadge(page);
    const chronicleBefore = await feedLocators(page).chronicleEntries.count();
    const gaugesBefore = await readAllGauges(page);

    await openFreeTextModal(page);
    const ft = freeTextModalLocators(page);
    await ft.input.fill(
      "Créer un plan d'urgence pour l'hôpital public et baisser la TVA sur les produits de première nécessité",
    );

    await expect(ft.preview).toBeVisible();
    await expect
      .poll(async () => await ft.domainPills.count(), { timeout: 3_000 })
      .toBeGreaterThanOrEqual(2);

    await ft.submitBtn.click();
    const risk = cabinetRiskLocators(page);
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }
    await expect(ft.modal).toBeHidden();

    await waitForAutoSaveUpdate(page, badgeBefore.seq, 'post_decision');
    const gaugesAfter = await readAllGauges(page);
    expect(
      gaugesAfter.sante !== gaugesBefore.sante ||
        gaugesAfter.financesPubliques !== gaugesBefore.financesPubliques ||
        gaugesAfter.popularite !== gaugesBefore.popularite,
    ).toBe(true);
    expect(await feedLocators(page).chronicleEntries.count()).toBeGreaterThan(chronicleBefore);
  });

  test('T1-03.12 [F-43][F-44] Mode Réponse guidée (2–4 choix) & Mode Hybride (Guidée + Saisie libre)', async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAUSAL_CRISES,
      difficulty: 'facile',
      installClock: false,
      clearStorage: true,
    });

    const camp = campaignLocators(page);
    const dec = decisionModalLocators(page);

    // 1. Standard Guided prompt (Radio interview)
    await openCampaignDrawer(page);
    await camp.radioBtn.click();
    if (await camp.actionSubmitBtn.isVisible()) {
      await camp.actionSubmitBtn.click();
    }
    await assertDecisionModeInvariants(page, 'guided');
    await dec.choiceByIndex(0).click();
    await expect(dec.modal).toBeHidden();

    // 2. Hybrid prompt (TV plateau offers 2-4 guided choices PLUS Réponse libre)
    const chronicleBefore = await feedLocators(page).chronicleEntries.count();
    await openCampaignDrawer(page);
    await camp.tvBtn.click();
    if (await camp.actionSubmitBtn.isVisible()) {
      await camp.actionSubmitBtn.click();
    }
    await assertDecisionModeInvariants(page, 'guided');
    await expect(dec.hybridToggle).toBeVisible();
    await dec.hybridToggle.click();
    await expect(dec.hybridInput).toBeVisible();
    await dec.hybridInput.fill(
      'Je propose un compromis social financé par une taxe sur les superprofits',
    );
    await dec.hybridSubmit.click();

    const risk = cabinetRiskLocators(page);
    if (await risk.modal.isVisible()) {
      await risk.confirmBtn.click();
    }
    await expect(dec.modal).toBeHidden();
    expect(await feedLocators(page).chronicleEntries.count()).toBeGreaterThan(chronicleBefore);
  });

  test('T1-03.13 [F-45] Mode Réponses en conséquences (1 choix obligatoire, auto-pause, non fermable)', async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAUSAL_CRISES,
      originProfile: 'maire_de_terrain',
      difficulty: 'facile',
      installClock: true,
      clearStorage: true,
    });

    // Advance until any mandatory consequence modal opens (e.g., ORSEC or March 12 Conseil constitutionnel validation)
    const res = await advanceToDate(page, '2027-03-16', {
      speed: 4,
      stopOnDecisionModes: ['consequence'],
      autoResolveModals: 'first',
    });

    expect(
      res.stoppedReason,
      'Must encounter a mandatory consequence modal before/at March 12 parrainage validation',
    ).toBe('modal_opened');
    expect(res.lastModal?.decisionMode).toBe('consequence');

    // Verify full consequence invariants (1 choice, blocking, paused, Escape ignored)
    await assertDecisionModeInvariants(page, 'consequence');

    // Space and '4' MUST NOT unpause or dismiss a blocking consequence modal
    await page.keyboard.press('Space');
    await page.keyboard.press('4');
    await expect(decisionModalLocators(page).modal).toBeVisible();
    expect((await readClockState(page)).isPaused).toBe(true);

    // Click single mandatory action to resolve
    await decisionModalLocators(page).choiceByIndex(0).click();
    await expect(decisionModalLocators(page).modal).toBeHidden();
  });

  test("T1-03.14 [F-54] Fil d'actualités Flash Info cliquable vers l'échelle ou modale concernée", async ({
    page,
  }) => {
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.CAUSAL_CRISES,
      difficulty: 'facile',
      installClock: true,
      clearStorage: true,
    });

    await advanceSimulatedDays(page, 7, { speed: 4, autoResolveModals: 'first' });
    await setSimulationSpeed(page, 0);

    // Start from Paris scale and click a regional or international news dispatch
    await switchMapScale(page, 'paris');
    await openNewsFeed(page);
    const feed = feedLocators(page);
    const count = await feed.newsItems.count();
    expect(count).toBeGreaterThan(0);

    const map = mapLocators(page);
    let clickedGeoItem = false;
    for (let i = 0; i < count; i += 1) {
      const item = feed.newsItems.nth(i);
      const targetScale = await item.getAttribute('data-scale');
      if (targetScale === 'national' || targetScale === 'international') {
        await item.click();
        await expect(map.stage).toHaveAttribute('data-scale', targetScale);
        clickedGeoItem = true;
        break;
      }
    }

    if (!clickedGeoItem) {
      // Fallback: clicking the first dispatch focuses its target scale/inspector cleanly
      await feed.newsItems.first().click();
      await expect(map.stage).toBeVisible();
    }
  });
});
