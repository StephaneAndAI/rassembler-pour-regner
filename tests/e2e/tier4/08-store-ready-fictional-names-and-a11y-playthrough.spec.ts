import { expect, test } from '@playwright/test';
import {
  E2E_SEEDS,
  MINISTERIAL_POLE_IDS,
  NATIONAL_GAUGE_KEYS,
  assertCartographicCreditsVisible,
  assertDarkCommandCenterTheme,
  assertFrenchUiOnly,
  assertNoRealPoliticianNamesVisible,
  attachConsoleErrorGuard,
  campaignLocators,
  closeCodexModal,
  closeCreditsModal,
  completeNewGameWizard,
  feedLocators,
  freeTextModalLocators,
  gaugeLocator,
  governanceLocators,
  gotoApp,
  hudLocators,
  installDeterministicClock,
  openCampaignDrawer,
  openCodexModal,
  openCreditsModal,
  openFreeTextModal,
  openGovernanceTab,
  openMetricsPanel,
  openNewsFeed,
  openParisHub,
  openSettingsModal,
  playCampaignToPresidency,
  setPersonNameMode,
  setSimulationSpeed,
  setSpeedWithKeyboard,
  settingsLocators,
  togglePauseWithKeyboard,
} from '../helpers';

test.describe('Tier 4.8 — Audit pré-publication Stores (WCAG AA sombre, 100 % FR, Audio, Clavier, fictional_safe, Crédits & Diagnostics)', () => {
  test('4.8 Parcours Release Manager : thème sombre WCAG AA, Codex, Muet HUD, raccourcis clavier + isolation saisie, zéro fuite fictional_safe (Campagne + Presse + Cabinet), crédits IGN/ISC et export diagnostic Beta', async ({
    page,
  }, testInfo) => {
    test.setTimeout(120_000);
    const consoleGuard = attachConsoleErrorGuard(page);

    // 1. Title Screen: Dark Command Center WCAG AA Contrast & 100% French Audit
    await installDeterministicClock(page);
    await gotoApp(page, { seed: E2E_SEEDS.STORE_READY_A11Y, clearStorage: true });
    await assertDarkCommandCenterTheme(page);
    await assertFrenchUiOnly(page);

    // Complete Wizard without auto-dismissing Onboarding Codex so we can audit & dismiss it explicitly
    await completeNewGameWizard(page, {
      seed: E2E_SEEDS.STORE_READY_A11Y,
      name: 'Élodie Marchand',
      party: 'Mouvement Civique',
      slogan: 'Clarté et responsabilité',
      originProfile: 'maire_de_terrain',
      difficulty: 'facile',
      programText:
        "Investir dans l'hôpital public, réindustrialiser nos territoires et défendre une Europe forte.",
      dismissOnboardingCodex: false,
      installClock: false,
      clearStorage: false,
    });

    await assertDarkCommandCenterTheme(page);
    await assertFrenchUiOnly(page);

    // Verify colorblind-safe gauges (numeric aria-valuenow + visible text label, never color alone)
    await openMetricsPanel(page);
    for (const key of NATIONAL_GAUGE_KEYS) {
      const gauge = gaugeLocator(page, key);
      await expect(gauge).toBeVisible();
      const val = await gauge.getAttribute('aria-valuenow');
      expect(val, `La jauge ${key} doit exposer une valeur numérique accessible`).not.toBeNull();
      const labelText = (await gauge.innerText()).trim();
      expect(labelText.length, `La jauge ${key} doit afficher un libellé/chiffre lisible`).toBeGreaterThan(0);
    }

    // 2. Onboarding Codex Inspection & Dismissal
    const feed = feedLocators(page);
    if (!(await feed.codexModal.isVisible())) {
      await openCodexModal(page);
    }
    await expect(feed.codexModal).toBeVisible();
    const codexText = await feed.codexModal.innerText();
    expect(
      codexText,
      'Le Codex doit présenter les échelles ou règles de la Ve République en français',
    ).toMatch(/Monde|France|Paris|parrainages|49\.3|saisie libre/i);
    await closeCodexModal(page);
    await expect(feed.codexModal).toBeHidden();

    // 3. HUD Web Audio Mute Toggle (zero AudioContext errors)
    const hud = hudLocators(page);
    await expect(hud.audioMuteToggle).toBeVisible();
    const audioAriaLabel = (await hud.audioMuteToggle.getAttribute('aria-label')) ?? '';
    expect(audioAriaLabel, 'Le bouton muet HUD doit posséder un aria-label français').toMatch(
      /son|muet|audio/i,
    );
    const initialPressed = await hud.audioMuteToggle.getAttribute('aria-pressed');
    await hud.audioMuteToggle.click();
    const toggledPressed = await hud.audioMuteToggle.getAttribute('aria-pressed');
    expect(toggledPressed, 'Le bouton muet HUD doit basculer aria-pressed immédiatement').not.toBe(
      initialPressed,
    );
    await hud.audioMuteToggle.click();
    await expect(hud.audioMuteToggle).toHaveAttribute('aria-pressed', initialPressed ?? 'false');

    // 4. Keyboard Shortcuts (1–4, Space, Escape) + Input-Focus Isolation
    // Focus neutral container outside any form input
    await hud.topHud.click({ position: { x: 8, y: 8 } });

    for (const speed of [1, 2, 3, 4] as const) {
      await setSpeedWithKeyboard(page, speed);
      await expect(hud.speedControls).toHaveAttribute('data-speed', String(speed));
      await expect(hud.speedBtn(speed)).toHaveAttribute('aria-pressed', 'true');
    }

    await togglePauseWithKeyboard(page);
    await expect(hud.speedControls).toHaveAttribute('data-paused', 'true');
    await togglePauseWithKeyboard(page);
    await expect(hud.speedControls).toHaveAttribute('data-paused', 'false');

    // Pause cleanly before modal & input-focus isolation checks
    await setSimulationSpeed(page, 0);

    // Escape dismisses non-blocking SettingsModal
    await openSettingsModal(page);
    const settings = settingsLocators(page);
    await expect(settings.modal).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(settings.modal).toBeHidden();

    // Input-focus isolation: typing '1 2 3 4' & Space inside FreeText textarea MUST NOT mutate clock speed/pause
    const ft = freeTextModalLocators(page);
    await openFreeTextModal(page);
    await ft.input.click();
    await page.keyboard.type('1 2 3 4 espace test');
    await expect(ft.input).toHaveValue('1 2 3 4 espace test');
    await expect(hud.speedControls).toHaveAttribute('data-paused', 'true');
    await ft.closeBtn.click();
    await expect(ft.modal).toBeHidden();

    // 5. Store-Safe 'fictional_safe' Zero-Leak Audit across Campaign + Press + Presidency Cabinet
    await setPersonNameMode(page, 'fictional_safe');

    const camp = campaignLocators(page);
    await openCampaignDrawer(page);
    if (await camp.pollsPanel.isVisible()) {
      expect(
        await camp.pollsCandidateRows.count(),
        'Les candidats fictifs doivent rester affichés dans le baromètre en mode fictional_safe',
      ).toBeGreaterThanOrEqual(10);
    }
    await openNewsFeed(page);
    await assertNoRealPoliticianNamesVisible(page);

    // Advance to Presidency keeping 'fictional_safe' active, then audit Cabinet + PM/Ministerial Pool + Press
    await playCampaignToPresidency(page, {
      skipWizard: true,
      personNameMode: 'fictional_safe',
    });

    await openParisHub(page, 'matignon');
    await openGovernanceTab(page, 'cabinet');
    const gov = governanceLocators(page);
    await expect(gov.cabinetPanel).toBeVisible();
    for (const pole of MINISTERIAL_POLE_IDS) {
      await expect(gov.poleCard(pole)).toBeVisible();
    }
    await assertNoRealPoliticianNamesVisible(page);

    // Open PM/Cabinet replacement pool modal to audit all pool personalities in fictional_safe mode
    if ((await gov.poleReplaceBtn('pm').isVisible()) && (await gov.poleReplaceBtn('pm').isEnabled())) {
      await gov.poleReplaceBtn('pm').click();
      await expect(gov.poolModal).toBeVisible();
      expect(await gov.poolCandidates.count()).toBeGreaterThanOrEqual(5);
      await assertNoRealPoliticianNamesVisible(page);
      await page.keyboard.press('Escape');
      if (await gov.poolModal.isVisible()) {
        const closePoolBtn = gov.poolModal.getByRole('button', { name: /^(Fermer|Annuler|×)$/i }).first();
        if (await closePoolBtn.isVisible()) {
          await closePoolBtn.click();
        }
      }
    }

    await openNewsFeed(page);
    await assertNoRealPoliticianNamesVisible(page);

    // 6. Commercial-Safe Cartographic Credits (IGN Licence Ouverte 2.0 + Natural Earth/world-atlas ISC, NO CC-BY-NC) & Beta Diagnostics Export
    await openCreditsModal(page);
    await assertCartographicCreditsVisible(page);

    await expect(feed.betaDiagnosticsPanel).toBeVisible();
    await expect(feed.betaExportDiagnosticBtn).toBeVisible();

    const [diagDownload] = await Promise.all([
      page.waitForEvent('download'),
      feed.betaExportDiagnosticBtn.click(),
    ]);
    const diagPath = testInfo.outputPath('beta-diagnostics.json');
    await diagDownload.saveAs(diagPath);

    const stream = await diagDownload.createReadStream();
    expect(stream, 'Le flux de téléchargement du diagnostic Beta doit être lisible').not.toBeNull();
    let diagPayload = '';
    if (stream) {
      for await (const chunk of stream) {
        diagPayload += Buffer.isBuffer(chunk) ? chunk.toString('utf-8') : String(chunk);
      }
    }
    expect(diagPayload.trim().length, 'Le diagnostic Beta exporté doit être non vide').toBeGreaterThan(2);
    expect(() => JSON.parse(diagPayload), 'Le diagnostic Beta exporté doit être un JSON valide').not.toThrow();

    await closeCreditsModal(page);
    consoleGuard.assertZeroErrors();
  });
});
