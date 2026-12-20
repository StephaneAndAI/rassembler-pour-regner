import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  TEST_IDS,
  campaignLocators,
  feedLocators,
  freeTextModalLocators,
  governanceLocators,
  hudLocators,
  mapLocators,
  saveLoadLocators,
  settingsLocators,
  titleLocators,
} from './selectors';
import type {
  GovernanceTabId,
  InternationalDossierId,
  MapScaleId,
  MobileNavTabId,
  ParisHubId,
  PersonNameMode,
} from './selectors';

interface InitClearStorageGlobal {
  localStorage?: { clear: () => void };
  sessionStorage?: {
    getItem: (key: string) => string | null;
    setItem: (key: string, val: string) => void;
    clear: () => void;
  };
  indexedDB?: {
    databases?: () => Promise<Array<{ name?: string }>>;
    deleteDatabase: (name: string) => unknown;
  };
}

export interface GotoOptions {
  seed?: number;
  clearStorage?: boolean;
}

export async function gotoApp(page: Page, options?: GotoOptions): Promise<void> {
  if (options?.clearStorage) {
    await page.addInitScript(() => {
      const g = globalThis as unknown as InitClearStorageGlobal;
      const sentinel = '__e2e_storage_cleared_once__';
      try {
        if (g.sessionStorage?.getItem(sentinel) === '1') {
          return;
        }
        g.localStorage?.clear();
        g.sessionStorage?.clear();
        g.sessionStorage?.setItem(sentinel, '1');
        if (g.indexedDB?.databases) {
          void g.indexedDB.databases().then((dbs) => {
            for (const db of dbs) {
              if (db.name) {
                g.indexedDB?.deleteDatabase(db.name);
              }
            }
          });
        }
      } catch {
        // Ignore SecurityError on non-origin documents such as about:blank.
      }
    });
  }

  const relativeUrl =
    options?.seed !== undefined ? `/?seed=${encodeURIComponent(String(options.seed))}` : '/';
  await page.goto(relativeUrl, { waitUntil: 'domcontentloaded' });
}

export async function gotoWithSeed(page: Page, seed: number): Promise<void> {
  await gotoApp(page, { seed });
}

export async function ensureMobileTab(page: Page, tab: MobileNavTabId): Promise<void> {
  const hud = hudLocators(page);
  if (!(await hud.mobileBottomNav.isVisible())) {
    return;
  }
  const tabBtn = hud.mobileNavTab(tab);
  const selected = await tabBtn.getAttribute('aria-selected');
  if (selected !== 'true') {
    await tabBtn.click();
    await expect(tabBtn).toHaveAttribute('aria-selected', 'true');
  }
}

async function ensureTabletDrawerOpen(page: Page): Promise<void> {
  const hud = hudLocators(page);
  if (!(await hud.tabletDrawerToggle.isVisible())) {
    return;
  }
  const expanded = await hud.tabletDrawerToggle.getAttribute('aria-expanded');
  if (expanded !== 'true') {
    await hud.tabletDrawerToggle.click();
    await expect(hud.tabletDrawerToggle).toHaveAttribute('aria-expanded', 'true');
  }
}

export async function switchMapScale(page: Page, scale: MapScaleId): Promise<void> {
  await ensureMobileTab(page, 'map');
  const map = mapLocators(page);
  const scaleBtn = map.scaleBtn(scale);
  await expect(scaleBtn).toBeVisible();
  await scaleBtn.click();
  await expect(scaleBtn).toHaveAttribute('aria-pressed', 'true');
  await expect(map.stage).toHaveAttribute('data-scale', scale);
}

export async function openParisHub(page: Page, hubId: ParisHubId): Promise<void> {
  await switchMapScale(page, 'paris');
  const map = mapLocators(page);
  const hub = map.parisHub(hubId);
  await expect(hub).toBeVisible();
  await hub.click();
}

export async function selectFranceRegion(page: Page, regionCode: string): Promise<void> {
  await switchMapScale(page, 'national');
  const map = mapLocators(page);
  const region = map.franceRegion(regionCode);
  await expect(region).toBeVisible();
  await region.click();
}

export async function selectWorldDossier(
  page: Page,
  dossierId: InternationalDossierId,
): Promise<void> {
  await switchMapScale(page, 'international');
  const map = mapLocators(page);
  const pin = map.intlPin(dossierId);
  await expect(pin).toBeVisible();
  await pin.click();
}

export async function openNewsFeed(page: Page): Promise<void> {
  await ensureMobileTab(page, 'news');
  const feed = feedLocators(page);
  if (!(await feed.newsPanel.isVisible())) {
    await ensureTabletDrawerOpen(page);
  }
  await expect(feed.newsPanel).toBeVisible();
}

export async function openMetricsPanel(page: Page): Promise<void> {
  await ensureMobileTab(page, 'metrics');
  const panel = page.getByTestId(TEST_IDS.metricsPanel);
  if (!(await panel.isVisible())) {
    await ensureTabletDrawerOpen(page);
  }
  await expect(panel).toBeVisible();
}

export async function openCampaignDrawer(page: Page): Promise<void> {
  await ensureMobileTab(page, 'actions');
  const campaign = campaignLocators(page);
  if (!(await campaign.drawer.isVisible())) {
    await ensureTabletDrawerOpen(page);
  }
  await expect(campaign.drawer).toBeVisible();
}

export async function openGovernanceTab(page: Page, tab: GovernanceTabId): Promise<void> {
  await ensureMobileTab(page, 'institutions');
  const gov = governanceLocators(page);
  if (!(await gov.tabs.isVisible())) {
    await ensureTabletDrawerOpen(page);
  }
  await expect(gov.tabs).toBeVisible();
  const tabBtn = gov.tab(tab);
  await expect(tabBtn).toBeVisible();
  await tabBtn.click();
  await expect(tabBtn).toHaveAttribute('aria-selected', 'true');
}

export async function openFreeTextModal(page: Page): Promise<void> {
  const hud = hudLocators(page);
  const ft = freeTextModalLocators(page);
  if (await ft.modal.isVisible()) {
    return;
  }
  if (!(await hud.freeTextBtn.isVisible())) {
    await ensureMobileTab(page, 'actions');
  }
  await expect(hud.freeTextBtn).toBeVisible();
  await hud.freeTextBtn.click();
  await expect(ft.modal).toBeVisible();
}

export async function openSettingsModal(page: Page): Promise<void> {
  const settings = settingsLocators(page);
  if (await settings.modal.isVisible()) {
    return;
  }
  const hud = hudLocators(page);
  const title = titleLocators(page);
  if (await hud.settingsBtn.isVisible()) {
    await hud.settingsBtn.click();
  } else {
    await expect(title.settingsBtn).toBeVisible();
    await title.settingsBtn.click();
  }
  await expect(settings.modal).toBeVisible();
}

export async function closeSettingsModal(page: Page): Promise<void> {
  const settings = settingsLocators(page);
  if (!(await settings.modal.isVisible())) {
    return;
  }
  await settings.closeBtn.click();
  await expect(settings.modal).toBeHidden();
}

export async function setPersonNameMode(page: Page, mode: PersonNameMode): Promise<void> {
  await openSettingsModal(page);
  const settings = settingsLocators(page);
  const target = mode === 'real' ? settings.personModeReal : settings.personModeFictional;
  await expect(target).toBeVisible();
  await target.click();

  const ariaPressed = await target.getAttribute('aria-pressed');
  const ariaChecked = await target.getAttribute('aria-checked');
  if (ariaPressed !== null) {
    await expect(target).toHaveAttribute('aria-pressed', 'true');
  } else if (ariaChecked !== null) {
    await expect(target).toHaveAttribute('aria-checked', 'true');
  } else {
    await expect(target).toBeChecked();
  }

  await closeSettingsModal(page);
}

export async function openSaveLoadModal(page: Page): Promise<void> {
  const saveLoad = saveLoadLocators(page);
  if (await saveLoad.modal.isVisible()) {
    return;
  }
  const hud = hudLocators(page);
  const title = titleLocators(page);
  if (await hud.saveLoadBtn.isVisible()) {
    await hud.saveLoadBtn.click();
  } else {
    await expect(title.loadBtn).toBeVisible();
    await title.loadBtn.click();
  }
  await expect(saveLoad.modal).toBeVisible();
}

export async function closeSaveLoadModal(page: Page): Promise<void> {
  const saveLoad = saveLoadLocators(page);
  if (!(await saveLoad.modal.isVisible())) {
    return;
  }
  await saveLoad.closeBtn.click();
  await expect(saveLoad.modal).toBeHidden();
}

export async function openCodexModal(page: Page): Promise<void> {
  const feed = feedLocators(page);
  if (await feed.codexModal.isVisible()) {
    return;
  }
  const hud = hudLocators(page);
  const title = titleLocators(page);
  if (await hud.codexBtn.isVisible()) {
    await hud.codexBtn.click();
  } else {
    await expect(title.codexBtn).toBeVisible();
    await title.codexBtn.click();
  }
  await expect(feed.codexModal).toBeVisible();
}

export async function closeCodexModal(page: Page): Promise<void> {
  const feed = feedLocators(page);
  if (!(await feed.codexModal.isVisible())) {
    return;
  }
  await feed.codexCloseBtn.click();
  await expect(feed.codexModal).toBeHidden();
}

export async function openCreditsModal(page: Page): Promise<void> {
  const feed = feedLocators(page);
  if (await feed.creditsModal.isVisible()) {
    return;
  }
  const hud = hudLocators(page);
  const title = titleLocators(page);
  if (await hud.creditsBtn.isVisible()) {
    await hud.creditsBtn.click();
  } else {
    await expect(title.creditsBtn).toBeVisible();
    await title.creditsBtn.click();
  }
  await expect(feed.creditsModal).toBeVisible();
}

export async function closeCreditsModal(page: Page): Promise<void> {
  const feed = feedLocators(page);
  if (!(await feed.creditsModal.isVisible())) {
    return;
  }
  await feed.creditsCloseBtn.click();
  await expect(feed.creditsModal).toBeHidden();
}
