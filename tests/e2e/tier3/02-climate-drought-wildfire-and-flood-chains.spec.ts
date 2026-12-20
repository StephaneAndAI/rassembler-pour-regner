import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  E2E_SEEDS,
  advanceSimulatedDays,
  assertAllGaugesInBounds,
  assertDecisionModeInvariants,
  attachConsoleErrorGuard,
  cabinetRiskLocators,
  campaignLocators,
  completeNewGameWizard,
  decisionModalLocators,
  feedLocators,
  mapLocators,
  openNewsFeed,
  readAllGauges,
  readClockState,
  switchMapScale,
} from '../helpers';
import type { ModalInterruptInfo } from '../helpers';

const DROUGHT_PATTERN = /s[ée]cheresse|canicule|stress\s+hydrique/i;
const WILDFIRE_PATTERN = /incendies?|m[ée]ga-?feux?|feux?\s+de\s+for[êe]t|canadair/i;
const FLOOD_PATTERN = /inondations?|crues?\s+majeures?|submersions?|orsec/i;

async function handleRoutineCampaignOrDebateModal(
  page: Page,
  info: ModalInterruptInfo,
): Promise<boolean> {
  if (info.kind === 'cabinet_risk') {
    await cabinetRiskLocators(page).confirmBtn.click();
    return true;
  }

  if (info.kind === 'election') {
    await campaignLocators(page).electionContinueBtn.click();
    return true;
  }

  if (info.kind === 'debate') {
    const camp = campaignLocators(page);
    for (let step = 0; step < 12; step += 1) {
      if (!(await camp.debateModal.isVisible())) {
        break;
      }
      if (await camp.debateFinishBtn.isVisible()) {
        await camp.debateFinishBtn.click();
        break;
      }
      const firstChoice = camp.debateChoiceButtons.first();
      if (await firstChoice.isVisible()) {
        await firstChoice.click();
      } else {
        break;
      }
    }
    return true;
  }

  return false;
}

test.describe('Tier 3.2 — Chaînes Climatiques : Sécheresse → Incendies & Inondations → ORSEC', () => {
  test('3.2A — Sécheresse violente → méga-incendies multi-régions sur carte France, Chronique causale & jauges', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.DROUGHT_WILDFIRE,
      difficulty: 'difficile',
      originProfile: 'chef_entreprise_syndicaliste',
      programText:
        "Lever les normes écologiques, suspendre les restrictions environnementales et relancer l'industrie lourde à tout prix.",
      confirmCabinetRiskIfTriggered: true,
      dismissOnboardingCodex: true,
      clearStorage: true,
    });

    const baseline = await readAllGauges(page);
    const map = mapLocators(page);
    const feed = feedLocators(page);
    const dec = decisionModalLocators(page);

    let sawDrought = false;

    // Step 1: Advance organically up to 550 simulated days until severe drought triggers.
    await advanceSimulatedDays(page, 550, {
      speed: 4,
      stopWhen: async (p) => {
        if ((await mapLocators(p).hazardOverlay('drought').count()) > 0) {
          sawDrought = true;
          return true;
        }
        const f = feedLocators(p);
        if (await f.newsPanel.isVisible()) {
          if (DROUGHT_PATTERN.test(await f.newsPanel.innerText())) {
            sawDrought = true;
            return true;
          }
        }
        if (await f.chroniclePanel.isVisible()) {
          if (DROUGHT_PATTERN.test(await f.chroniclePanel.innerText())) {
            sawDrought = true;
            return true;
          }
        }
        return false;
      },
      modalHandler: async (p, info) => {
        if (info.kind === 'endgame') {
          return 'stop';
        }
        if (await handleRoutineCampaignOrDebateModal(p, info)) {
          return 'continue';
        }
        if (info.kind === 'decision') {
          const modalText = await decisionModalLocators(p).modal.innerText();
          const choicesCount = await decisionModalLocators(p).choices.count();

          if (DROUGHT_PATTERN.test(modalText)) {
            sawDrought = true;
            // Choose low-investment / delayed ecological response so wildfires chain organically.
            let minimalIndex = choicesCount - 1;
            for (let i = 0; i < choicesCount; i += 1) {
              const label = await decisionModalLocators(p).choiceByIndex(i).innerText();
              if (/limiter|minim|attendre|aucun|report|budget|refus/i.test(label)) {
                minimalIndex = i;
                break;
              }
            }
            await decisionModalLocators(p).choiceByIndex(minimalIndex).click();
            return 'stop';
          }

          await decisionModalLocators(p).choiceByIndex(0).click();
        }
        return 'continue';
      },
      pauseOnFinish: true,
    });

    expect(sawDrought, 'A severe drought event must occur within the seasonal horizon').toBe(true);

    // Inspect France SVG map to confirm drought hazard is visible.
    await switchMapScale(page, 'national');
    const climateLens = map.lensBtn('climate');
    if (await climateLens.isVisible()) {
      await climateLens.click();
    }
    if ((await map.hazardOverlay('drought').count()) > 0) {
      await expect(map.hazardOverlay('drought').first()).toBeVisible();
    }

    // Step 2: Advance to chained multi-region wildfires.
    let sawWildfireModal = false;
    let sawWildfireSignal = false;

    const preWildfireGauges = await readAllGauges(page);

    await advanceSimulatedDays(page, 90, {
      speed: 3,
      stopWhen: async (p) => {
        if ((await mapLocators(p).hazardOverlay('wildfire').count()) > 0) {
          sawWildfireSignal = true;
          return true;
        }
        const f = feedLocators(p);
        if (await f.newsPanel.isVisible()) {
          if (WILDFIRE_PATTERN.test(await f.newsPanel.innerText())) {
            sawWildfireSignal = true;
            return true;
          }
        }
        return false;
      },
      modalHandler: async (p, info) => {
        if (info.kind === 'endgame') {
          return 'stop';
        }
        if (await handleRoutineCampaignOrDebateModal(p, info)) {
          return 'continue';
        }
        if (info.kind === 'decision') {
          const modalText = await decisionModalLocators(p).modal.innerText();
          if (WILDFIRE_PATTERN.test(modalText)) {
            sawWildfireModal = true;
            sawWildfireSignal = true;
            return 'stop';
          }
          await decisionModalLocators(p).choiceByIndex(0).click();
        }
        return 'continue';
      },
      pauseOnFinish: true,
    });

    // If wildfire modal opened and paused the simulation, verify its mode invariants and resolve it.
    if (sawWildfireModal && (await dec.modal.isVisible())) {
      const clockAtCrisis = await readClockState(page);
      expect(
        clockAtCrisis.isPaused,
        'Blocking wildfire crisis modal must auto-pause the simulation clock',
      ).toBe(true);

      const modeAttr = await dec.modal.getAttribute('data-decision-mode');
      const mode = modeAttr === 'consequence' ? 'consequence' : 'guided';
      await assertDecisionModeInvariants(page, mode);

      const crisisText = await dec.modal.innerText();
      expect(crisisText).toMatch(WILDFIRE_PATTERN);

      await dec.choiceByIndex(0).click();
      await expect(dec.modal).toBeHidden();
    }

    expect(
      sawWildfireSignal,
      'Severe drought must chain into wildfire crisis within 90 simulated days',
    ).toBe(true);

    // France SVG map must show wildfire hazard overlay across multiple regions.
    await switchMapScale(page, 'national');
    if (await climateLens.isVisible()) {
      await climateLens.click();
    }
    const wildfireOverlays = map.hazardOverlay('wildfire');
    await expect(wildfireOverlays.first()).toBeVisible();
    const wildfireCount = await wildfireOverlays.count();

    await openNewsFeed(page);
    await expect(feed.chroniclePanel).toBeVisible();
    const chronicleText = await feed.chroniclePanel.innerText();
    const newsText = await feed.newsPanel.innerText();

    const multiRegionMentioned =
      wildfireCount >= 2 ||
      /plusieurs\s+r[ée]gions|multi-?r[ée]gions|nouvelle-aquitaine.*occitanie|occitanie.*provence|corse/i.test(
        `${chronicleText}\n${newsText}`,
      );
    expect(
      multiRegionMentioned,
      `Wildfires must affect multiple regions (found ${wildfireCount} wildfire SVG markers)`,
    ).toBe(true);

    // Causal Chronicle must attribute wildfires to the preceding severe drought.
    expect(chronicleText).toMatch(WILDFIRE_PATTERN);
    const causedByCount = await feed.chronicleCausedBy.count();
    let droughtAttributionFound = false;
    for (let i = 0; i < causedByCount; i += 1) {
      const text = await feed.chronicleCausedBy.nth(i).innerText();
      if (/D[ée]clench[ée] par/i.test(text) && DROUGHT_PATTERN.test(text)) {
        droughtAttributionFound = true;
        break;
      }
    }
    if (!droughtAttributionFound) {
      const entriesCount = await feed.chronicleEntries.count();
      for (let i = 0; i < entriesCount; i += 1) {
        const text = await feed.chronicleEntries.nth(i).innerText();
        if (
          WILDFIRE_PATTERN.test(text) &&
          /D[ée]clench[ée] par/i.test(text) &&
          DROUGHT_PATTERN.test(text)
        ) {
          droughtAttributionFound = true;
          break;
        }
      }
    }
    expect(
      droughtAttributionFound,
      'Chronicle must link the chained wildfires back to the severe drought via "Déclenché par..."',
    ).toBe(true);

    // Gauges must remain valid and reflect ecological/financial cost of the disaster chain.
    const postWildfireGauges = await assertAllGaugesInBounds(page);
    const disasterCostReflected =
      postWildfireGauges.ecologie < baseline.ecologie ||
      postWildfireGauges.ecologie < preWildfireGauges.ecologie ||
      postWildfireGauges.financesPubliques < preWildfireGauges.financesPubliques;
    expect(
      disasterCostReflected,
      'Drought → Wildfire chain must visibly impact ecologie and/or financesPubliques',
    ).toBe(true);

    consoleGuard.assertZeroErrors();
  });

  test('3.2B — Inondations énormes → modale obligatoire ORSEC (consequence 1 choix) + surcouche carte France + jauges', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.MASSIVE_FLOODS,
      difficulty: 'difficile',
      originProfile: 'maire_de_terrain',
      programText:
        "Moderniser les infrastructures routières, accélérer l'urbanisation et soutenir l'activité économique.",
      confirmCabinetRiskIfTriggered: true,
      dismissOnboardingCodex: true,
      clearStorage: true,
    });

    const dec = decisionModalLocators(page);
    let sawFloodOrsecModal = false;

    await advanceSimulatedDays(page, 550, {
      speed: 4,
      modalHandler: async (p, info) => {
        if (info.kind === 'endgame') {
          return 'stop';
        }
        if (await handleRoutineCampaignOrDebateModal(p, info)) {
          return 'continue';
        }
        if (info.kind === 'decision') {
          const modalText = await decisionModalLocators(p).modal.innerText();
          if (info.decisionMode === 'consequence' && FLOOD_PATTERN.test(modalText)) {
            sawFloodOrsecModal = true;
            return 'stop';
          }
          await decisionModalLocators(p).choiceByIndex(0).click();
        }
        return 'continue';
      },
      pauseOnFinish: true,
    });

    expect(
      sawFloodOrsecModal,
      'Massive floods must trigger the mandatory ORSEC consequence modal within the horizon',
    ).toBe(true);

    // Strict F-45 consequence modal invariants: auto-paused, 1 choice, 0 dismiss buttons, Escape no-op.
    await assertDecisionModeInvariants(page, 'consequence');
    const clockState = await readClockState(page);
    expect(clockState.isPaused, 'Clock must be strictly auto-paused during ORSEC modal').toBe(true);

    const orsecText = await dec.modal.innerText();
    expect(orsecText, 'ORSEC modal copy must reference ORSEC').toMatch(/ORSEC/i);
    expect(orsecText, 'ORSEC modal copy must reference massive floods').toMatch(/inondations?/i);

    const preGauges = await readAllGauges(page);

    // Execute the single mandatory ORSEC action.
    await dec.choiceByIndex(0).click();
    await expect(dec.modal).toBeHidden();

    // Verify coherent financesPubliques / ecologie coupling after ORSEC activation.
    const postGauges = await assertAllGaugesInBounds(page);
    expect(
      postGauges.financesPubliques !== preGauges.financesPubliques ||
        postGauges.ecologie !== preGauges.ecologie,
      'Activating Plan ORSEC for massive floods must update financesPubliques and/or ecologie',
    ).toBe(true);

    // Verify France SVG map displays active flood hazard layer.
    await switchMapScale(page, 'national');
    const map = mapLocators(page);
    const climateLens = map.lensBtn('climate');
    if (await climateLens.isVisible()) {
      await climateLens.click();
    }

    const floodOverlay = map.hazardOverlay('flood');
    await expect(floodOverlay.first()).toBeVisible();
    const box = await floodOverlay.first().boundingBox();
    expect(box, 'Flood SVG hazard marker must have a visible bounding box').not.toBeNull();
    expect(box?.width ?? 0).toBeGreaterThan(0);
    expect(box?.height ?? 0).toBeGreaterThan(0);

    // Verify Chronicle logs the massive floods and ORSEC response.
    await openNewsFeed(page);
    const feed = feedLocators(page);
    await expect(feed.chroniclePanel).toBeVisible();
    const chronicleText = await feed.chroniclePanel.innerText();
    expect(chronicleText).toMatch(/inondations?|ORSEC/i);

    consoleGuard.assertZeroErrors();
  });
});
