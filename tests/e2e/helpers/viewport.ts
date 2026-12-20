import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { mapLocators } from './selectors';

export type ViewportName = 'desktop' | 'ipad' | 'mobile';

export const VIEWPORTS: Readonly<Record<ViewportName, { width: number; height: number }>> = {
  desktop: { width: 1280, height: 800 },
  ipad: { width: 768, height: 1024 },
  mobile: { width: 390, height: 844 },
} as const;

export interface MapPanZoomResult {
  initialZoom: number;
  zoomedIn: number;
  zoomedOut: number;
  resetZoom: number;
}

interface ViewportElementLike {
  tagName: string;
  id: string;
  getAttribute: (name: string) => string | null;
  getBoundingClientRect: () => { left: number; right: number; width: number; height: number };
}

interface ViewportStyleLike {
  display: string;
  visibility: string;
  touchAction: string;
}

interface ViewportBrowserGlobal {
  innerWidth: number;
  document: {
    documentElement: {
      scrollWidth: number;
      clientWidth: number;
    };
    querySelector: (selector: string) => ViewportElementLike | null;
    querySelectorAll: (selector: string) => ArrayLike<ViewportElementLike>;
  };
  getComputedStyle: (el: ViewportElementLike) => ViewportStyleLike;
}

export async function setViewport(page: Page, name: ViewportName): Promise<void> {
  await page.setViewportSize(VIEWPORTS[name]);
}

export async function getActiveViewportName(page: Page): Promise<ViewportName> {
  const size = page.viewportSize();
  const width =
    size?.width ??
    (await page.evaluate(() => {
      const g = globalThis as unknown as ViewportBrowserGlobal;
      return g.innerWidth;
    }));

  if (width >= 1024) return 'desktop';
  if (width >= 768) return 'ipad';
  return 'mobile';
}

export async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const audit = await page.evaluate(() => {
    const g = globalThis as unknown as ViewportBrowserGlobal;
    const scrollWidth = g.document.documentElement.scrollWidth;
    const clientWidth = g.document.documentElement.clientWidth;
    const offenders: string[] = [];

    if (scrollWidth > clientWidth + 1) {
      const all = g.document.querySelectorAll('*');
      for (let i = 0; i < all.length; i += 1) {
        const el = all[i];
        if (!el) continue;
        const style = g.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.right > clientWidth + 1) {
          const testId = el.getAttribute('data-testid');
          const idPart = el.id ? `#${el.id}` : '';
          const tidPart = testId ? `[data-testid="${testId}"]` : '';
          offenders.push(
            `${el.tagName.toLowerCase()}${idPart}${tidPart} (right=${Math.round(rect.right)}px > clientWidth=${clientWidth}px)`,
          );
          if (offenders.length >= 10) break;
        }
      }
    }

    return { scrollWidth, clientWidth, offenders };
  });

  expect(
    audit.scrollWidth,
    `Horizontal overflow detected: scrollWidth=${audit.scrollWidth}px > clientWidth=${audit.clientWidth}px.\nOffending elements:\n${audit.offenders.join('\n')}`,
  ).toBeLessThanOrEqual(audit.clientWidth + 1);
}

export async function assertMinTouchTargets(
  page: Page,
  locator: Locator,
  minPx = 44,
): Promise<void> {
  const total = await locator.count();
  let visibleChecked = 0;
  const failures: string[] = [];
  const tolerance = 0.5;

  for (let i = 0; i < total; i += 1) {
    const item = locator.nth(i);
    if (!(await item.isVisible())) {
      continue;
    }

    visibleChecked += 1;
    const box = await item.boundingBox();
    const testId = (await item.getAttribute('data-testid')) ?? '';
    const ariaLabel = (await item.getAttribute('aria-label')) ?? '';
    const descriptor = `#${i} testid="${testId}" aria-label="${ariaLabel}"`;

    if (!box) {
      failures.push(`${descriptor}: boundingBox() returned null`);
      continue;
    }

    if (box.width < minPx - tolerance || box.height < minPx - tolerance) {
      failures.push(
        `${descriptor}: ${box.width.toFixed(1)}×${box.height.toFixed(1)}px (< ${minPx}×${minPx}px)`,
      );
    }
  }

  expect(
    visibleChecked,
    `assertMinTouchTargets found 0 visible elements on viewport ${await getActiveViewportName(page)}`,
  ).toBeGreaterThan(0);

  expect(
    failures,
    `Touch targets smaller than ${minPx}×${minPx}px:\n${failures.join('\n')}`,
  ).toEqual([]);
}

export async function assertSafeAreaViewportMeta(page: Page): Promise<void> {
  const content = await page.evaluate(() => {
    const g = globalThis as unknown as ViewportBrowserGlobal;
    const meta = g.document.querySelector('meta[name="viewport"]');
    return meta?.getAttribute('content') ?? '';
  });

  expect(
    content,
    `Expected <meta name="viewport"> to include "viewport-fit=cover", got "${content}"`,
  ).toMatch(/viewport-fit\s*=\s*cover/i);
}

async function readStageZoom(page: Page): Promise<number> {
  const map = mapLocators(page);
  const raw = await map.stage.getAttribute('data-zoom');
  const parsed = raw !== null ? Number.parseFloat(raw) : 1;
  return Number.isFinite(parsed) ? parsed : 1;
}

export async function performMapPanAndZoom(page: Page): Promise<MapPanZoomResult> {
  const map = mapLocators(page);
  await expect(map.stage).toBeVisible();

  const touchAction = await page.evaluate(() => {
    const g = globalThis as unknown as ViewportBrowserGlobal;
    const stage = g.document.querySelector('[data-testid="map-svg-stage"]');
    return stage ? g.getComputedStyle(stage).touchAction : '';
  });
  expect(
    touchAction,
    `Map SVG stage must enforce CSS touch-action: none, got "${touchAction}"`,
  ).toBe('none');

  const initialZoom = await readStageZoom(page);

  await expect(map.zoomInBtn).toBeVisible();
  await map.zoomInBtn.click();
  const zoomedIn = await readStageZoom(page);
  expect(
    zoomedIn,
    `Zoom-in must strictly increase data-zoom (initial=${initialZoom}, zoomedIn=${zoomedIn})`,
  ).toBeGreaterThan(initialZoom);
  expect(zoomedIn, 'Zoom must stay bounded <= 4.5').toBeLessThanOrEqual(4.5);

  const box = await map.stage.boundingBox();
  expect(box, 'Map SVG stage must have a valid bounding box').not.toBeNull();
  if (box) {
    const startX = box.x + box.width * 0.5;
    const startY = box.y + box.height * 0.5;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + 45, startY + 25, { steps: 6 });
    await page.mouse.up();
  }

  await expect(map.zoomOutBtn).toBeVisible();
  await map.zoomOutBtn.click();
  const zoomedOut = await readStageZoom(page);
  expect(
    zoomedOut,
    `Zoom-out must decrease data-zoom (zoomedIn=${zoomedIn}, zoomedOut=${zoomedOut})`,
  ).toBeLessThan(zoomedIn);

  await expect(map.zoomResetBtn).toBeVisible();
  await map.zoomResetBtn.click();
  const resetZoom = await readStageZoom(page);
  expect(resetZoom, `Zoom reset must restore ~1.0 (got ${resetZoom})`).toBeGreaterThanOrEqual(
    0.95,
  );
  expect(resetZoom, `Zoom reset must restore ~1.0 (got ${resetZoom})`).toBeLessThanOrEqual(1.05);

  return { initialZoom, zoomedIn, zoomedOut, resetZoom };
}
