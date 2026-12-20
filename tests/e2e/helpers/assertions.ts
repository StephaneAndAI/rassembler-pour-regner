import { expect } from '@playwright/test';
import type { ConsoleMessage, Page } from '@playwright/test';
import { openMetricsPanel } from './navigation';
import {
  ALL_GAUGE_KEYS,
  TEST_IDS,
  decisionModalLocators,
  feedLocators,
  freeTextModalLocators,
  gaugeLocator,
  hudLocators,
} from './selectors';
import type { DecisionMode, GaugeKey } from './selectors';

export interface ConsoleGuardHandle {
  errors: string[];
  pageErrors: string[];
  assertZeroErrors: () => void;
  detach: () => void;
}

export type GaugeSnapshot = Record<GaugeKey, number>;

export interface RealPoliticianPattern {
  name: string;
  pattern: RegExp;
}

// All real French political figures from Survey 3 (13 candidates + 24 PM/Cabinet pool + sitting/secondary figures).
// Patterns operate on NFD-normalized, accent-stripped lowercase text.
// Common French surnames (Philippe, Bertrand, Faure, Bergé, Amiel) match full names to prevent false positives.
export const REAL_POLITICIAN_LEAK_PATTERNS: readonly RealPoliticianPattern[] = [
  // 13 Presidential Contenders (2027)
  { name: 'Marine Le Pen', pattern: /\ble\s+pen\b/i },
  { name: 'Jean-Luc Mélenchon', pattern: /\bmelenchon\b/i },
  { name: 'David Lisnard', pattern: /\blisnard\b/i },
  { name: 'Raphaël Glucksmann', pattern: /\bglucksmann\b/i },
  { name: 'Édouard Philippe', pattern: /\bedouard\s+philippe\b/i },
  { name: 'Éric Zemmour', pattern: /\bzemmour\b/i },
  { name: 'Bruno Retailleau', pattern: /\bretailleau\b/i },
  { name: 'Gabriel Attal', pattern: /\battal\b/i },
  { name: 'Dominique de Villepin', pattern: /\bvillepin\b/i },
  { name: 'Fabien Roussel', pattern: /\broussel\b/i },
  { name: 'Nicolas Dupont-Aignan', pattern: /\bdupont[-\s]+aignan\b/i },
  { name: 'Philippe Poutou', pattern: /\bpoutou\b/i },
  { name: 'Nathalie Arthaud', pattern: /\barthaud\b/i },

  // PM & Cabinet Pool + Sitting / Secondary Figures
  { name: 'Jordan Bardella', pattern: /\bbardella\b/i },
  { name: 'Jean-Philippe Tanguy', pattern: /\btanguy\b/i },
  { name: 'Sébastien Chenu', pattern: /\bchenu\b/i },
  { name: 'Louis Aliot', pattern: /\baliot\b/i },
  { name: 'Éric Ciotti', pattern: /\bciotti\b/i },
  { name: 'Sarah Knafo', pattern: /\bknafo\b/i },
  { name: 'Laurent Wauquiez', pattern: /\bwauquiez\b/i },
  { name: 'Xavier Bertrand', pattern: /\bxavier\s+bertrand\b/i },
  { name: 'Michel Barnier', pattern: /\bbarnier\b/i },
  { name: 'Rachida Dati', pattern: /\bdati\b/i },
  { name: 'Sébastien Lecornu', pattern: /\blecornu\b/i },
  { name: 'François Bayrou', pattern: /\bbayrou\b/i },
  { name: 'Gérald Darmanin', pattern: /\bdarmanin\b/i },
  { name: 'Roland Lescure', pattern: /\blescure\b/i },
  { name: 'Jean-Noël Barrot', pattern: /\bbarrot\b/i },
  { name: 'Catherine Vautrin', pattern: /\bvautrin\b/i },
  { name: 'Laurent Nuñez', pattern: /\bnunez\b/i },
  { name: 'Bernard Cazeneuve', pattern: /\bcazeneuve\b/i },
  { name: 'Carole Delga', pattern: /\bdelga\b/i },
  { name: 'Boris Vallaud', pattern: /\bvallaud\b/i },
  { name: 'Lucie Castets', pattern: /\bcastets\b/i },
  { name: 'Marine Tondelier', pattern: /\btondelier\b/i },
  { name: 'François Ruffin', pattern: /\bruffin\b/i },
  { name: 'Manuel Bompard', pattern: /\bbompard\b/i },
  { name: 'Mathilde Panot', pattern: /\bpanot\b/i },
  { name: 'Éric Coquerel', pattern: /\bcoquerel\b/i },
  { name: 'Olivier Faure', pattern: /\bolivier\s+faure\b/i },
  { name: 'David Amiel', pattern: /\bdavid\s+amiel\b/i },
  { name: 'Maud Bregeon', pattern: /\bbregeon\b/i },
  { name: 'Laurent Panifous', pattern: /\bpanifous\b/i },
  { name: 'Aurore Bergé', pattern: /\baurore\s+berge\b/i },
  { name: 'Emmanuel Macron', pattern: /\bmacron\b/i },
] as const;

const BANNED_ENGLISH_UI_PATTERNS: readonly { label: string; pattern: RegExp }[] = [
  { label: 'Settings', pattern: /\bSettings\b/ },
  { label: 'New Game', pattern: /\bNew Game\b/i },
  { label: 'Load Game', pattern: /\bLoad Game\b/i },
  { label: 'Save Game', pattern: /\bSave Game\b/i },
  { label: 'Game Over', pattern: /\bGame Over\b/i },
  { label: 'Breaking News', pattern: /\bBreaking News\b/i },
  { label: 'Prime Minister', pattern: /\bPrime Minister\b/i },
  { label: 'Popularity', pattern: /\bPopularity\b/i },
  { label: 'Public Finances', pattern: /\bPublic Finances\b/i },
  { label: 'Social Tension', pattern: /\bSocial Tension\b/i },
  { label: 'Are you sure', pattern: /\bAre you sure\b/i },
  { label: 'Submit', pattern: /\bSubmit\b/ },
  { label: 'Cancel', pattern: /\bCancel\b/ },
  { label: 'Confirm', pattern: /\bConfirm\b/ },
  { label: 'World Map', pattern: /\bWorld Map\b/i },
  { label: 'Export JSON', pattern: /\bExport JSON\b/i },
  { label: 'Import JSON', pattern: /\bImport JSON\b/i },
  { label: 'Unmute', pattern: /\bUnmute\b/i },
  { label: 'Difficulty', pattern: /\bDifficulty\b/ },
];

const BROKEN_ARTIFACT_PATTERNS: readonly { label: string; pattern: RegExp }[] = [
  { label: 'raw {{person:...}} token', pattern: /\{\{person:[^}]*\}\}/i },
  { label: 'raw {{party:...}} token', pattern: /\{\{party:[^}]*\}\}/i },
  { label: 'NaN artifact', pattern: /\bNaN\b/ },
  { label: 'undefined artifact', pattern: /\bundefined\b/ },
  { label: '[object Object] artifact', pattern: /\[object Object\]/ },
];

function stripDiacriticsLower(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function attachConsoleErrorGuard(
  page: Page,
  options?: { allowPatterns?: RegExp[] },
): ConsoleGuardHandle {
  const errors: string[] = [];
  const pageErrors: string[] = [];
  const allowPatterns = options?.allowPatterns ?? [];

  const isAllowed = (text: string): boolean =>
    allowPatterns.some((pattern) => pattern.test(text));

  const onConsole = (msg: ConsoleMessage): void => {
    if (msg.type() !== 'error') {
      return;
    }
    const text = msg.text();
    if (!isAllowed(text)) {
      errors.push(text);
    }
  };

  const onPageError = (err: Error): void => {
    const text = err.stack ?? err.message;
    if (!isAllowed(text)) {
      pageErrors.push(text);
    }
  };

  page.on('console', onConsole);
  page.on('pageerror', onPageError);

  return {
    errors,
    pageErrors,
    assertZeroErrors: () => {
      expect(
        errors,
        `Unexpected console.error messages:\n${errors.join('\n')}`,
      ).toEqual([]);
      expect(
        pageErrors,
        `Unexpected uncaught pageerror exceptions:\n${pageErrors.join('\n')}`,
      ).toEqual([]);
    },
    detach: () => {
      page.off('console', onConsole);
      page.off('pageerror', onPageError);
    },
  };
}

export async function readGauge(page: Page, key: GaugeKey): Promise<number> {
  const gauge = gaugeLocator(page, key);
  await expect(gauge).toBeVisible();

  const rawValue =
    (await gauge.getAttribute('aria-valuenow')) ??
    (await gauge.getAttribute('data-gauge-value'));
  expect(
    rawValue,
    `Gauge "${key}" must expose aria-valuenow or data-gauge-value`,
  ).not.toBeNull();

  const parsed = Number.parseFloat(rawValue ?? '');
  expect(
    Number.isFinite(parsed),
    `Gauge "${key}" has non-numeric value "${String(rawValue)}"`,
  ).toBe(true);
  return parsed;
}

export async function readAllGauges(page: Page): Promise<GaugeSnapshot> {
  const metricsPanel = page.getByTestId(TEST_IDS.metricsPanel);
  if (!(await metricsPanel.isVisible())) {
    await openMetricsPanel(page);
  }

  const snapshot = {} as GaugeSnapshot;
  for (const key of ALL_GAUGE_KEYS) {
    snapshot[key] = await readGauge(page, key);
  }
  return snapshot;
}

export async function assertAllGaugesInBounds(page: Page): Promise<GaugeSnapshot> {
  const snapshot = await readAllGauges(page);
  for (const key of ALL_GAUGE_KEYS) {
    const val = snapshot[key];
    expect(Number.isFinite(val), `Gauge "${key}" must be finite`).toBe(true);
    expect(val, `Gauge "${key}" must be >= 0 (got ${val})`).toBeGreaterThanOrEqual(0);
    expect(val, `Gauge "${key}" must be <= 100 (got ${val})`).toBeLessThanOrEqual(100);
  }
  return snapshot;
}

export async function assertDecisionModeInvariants(
  page: Page,
  expectedMode: DecisionMode,
): Promise<void> {
  const dec = decisionModalLocators(page);
  const ft = freeTextModalLocators(page);
  const hud = hudLocators(page);

  if (expectedMode === 'free_text') {
    const standaloneVisible = await ft.modal.isVisible();
    if (standaloneVisible) {
      await expect(ft.input).toBeVisible();
      await expect(ft.submitBtn).toBeVisible();
      return;
    }
    await expect(dec.modal).toBeVisible();
    await expect(dec.modal).toHaveAttribute('data-decision-mode', 'free_text');
    const textarea = dec.modal.locator('textarea');
    await expect(textarea).toBeVisible();
    return;
  }

  await expect(dec.modal).toBeVisible();
  await expect(dec.modal).toHaveAttribute('data-decision-mode', expectedMode);

  if (expectedMode === 'guided') {
    const count = await dec.choices.count();
    expect(
      count,
      `Guided decision modal must offer between 2 and 4 choices, got ${count}`,
    ).toBeGreaterThanOrEqual(2);
    expect(
      count,
      `Guided decision modal must offer between 2 and 4 choices, got ${count}`,
    ).toBeLessThanOrEqual(4);
    return;
  }

  // expectedMode === 'consequence'
  await expect(dec.modal).toHaveAttribute('data-blocking', 'true');
  const count = await dec.choices.count();
  expect(
    count,
    `Consequence decision modal must offer strictly 1 mandatory choice, got ${count}`,
  ).toBe(1);

  const dismissButtons = dec.modal.getByRole('button', {
    name: /^(Fermer|Annuler|Quitter|×)$/i,
  });
  expect(
    await dismissButtons.count(),
    'Consequence modal must NOT expose a close/cancel button',
  ).toBe(0);

  await expect(hud.speedControls).toHaveAttribute('data-paused', 'true');

  // Escape MUST be a no-op on blocking consequence modals.
  await page.keyboard.press('Escape');
  await expect(dec.modal).toBeVisible();
}

interface Canvas2DContextLike {
  clearRect: (x: number, y: number, w: number, h: number) => void;
  fillStyle: string;
  fillRect: (x: number, y: number, w: number, h: number) => void;
  getImageData: (x: number, y: number, w: number, h: number) => { data: ArrayLike<number> };
}

interface CanvasElementLike {
  width: number;
  height: number;
  getContext: (
    contextId: '2d',
    options?: { willReadFrequently?: boolean },
  ) => Canvas2DContextLike | null;
}

interface ComputedStyleLike {
  backgroundColor: string;
  color: string;
  display: string;
  visibility: string;
  opacity: string;
}

interface DomElementLike {
  tagName: string;
  parentElement: DomElementLike | null;
  innerText?: string;
  textContent: string | null;
  value?: string;
  placeholder?: string;
  getAttribute: (name: string) => string | null;
  getBoundingClientRect: () => { width: number; height: number };
  querySelector: (selector: string) => DomElementLike | null;
  querySelectorAll: (selector: string) => ArrayLike<DomElementLike>;
}

interface ThemeBrowserGlobal {
  document: {
    documentElement: DomElementLike;
    body: DomElementLike;
    createElement: (tag: string) => CanvasElementLike;
    querySelector: (selector: string) => DomElementLike | null;
    querySelectorAll: (selector: string) => ArrayLike<DomElementLike>;
  };
  getComputedStyle: (el: DomElementLike) => ComputedStyleLike;
}

export async function assertDarkCommandCenterTheme(page: Page): Promise<void> {
  const result = await page.evaluate(() => {
    const g = globalThis as unknown as ThemeBrowserGlobal;
    const htmlLang = g.document.documentElement.getAttribute('lang') ?? '';

    const canvas = g.document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Unable to acquire 2D canvas context for CSS Color 4 decoding');
    }

    const decodeColor = (cssColor: string): [number, number, number, number] => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = 'rgba(0, 0, 0, 0)';
      ctx.fillStyle = cssColor;
      ctx.fillRect(0, 0, 1, 1);
      const data = ctx.getImageData(0, 0, 1, 1).data;
      return [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0, data[3] ?? 0];
    };

    const relativeLuminance = (r: number, gr: number, b: number): number => {
      const linearize = (channel: number): number => {
        const s = channel / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * linearize(r) + 0.7152 * linearize(gr) + 0.0722 * linearize(b);
    };

    const rootTarget =
      g.document.querySelector('[data-testid="app-shell"]') ??
      g.document.querySelector('[data-testid="title-screen"]') ??
      g.document.querySelector('[data-testid="new-game-wizard"]') ??
      g.document.body;

    let bgRgba: [number, number, number, number] = [0, 0, 0, 0];
    let bgCss = '';
    let cursor: DomElementLike | null = rootTarget;
    while (cursor) {
      const candidateCss = g.getComputedStyle(cursor).backgroundColor;
      const decoded = decodeColor(candidateCss);
      if (decoded[3] > 200) {
        bgRgba = decoded;
        bgCss = candidateCss;
        break;
      }
      cursor = cursor.parentElement;
    }

    if (bgRgba[3] <= 200) {
      const htmlBg = g.getComputedStyle(g.document.documentElement).backgroundColor;
      bgRgba = decodeColor(htmlBg);
      bgCss = htmlBg;
    }

    const fgTarget =
      g.document.querySelector('h1, h2, [data-testid="hud-player-name"], [data-testid="hud-date"]') ??
      rootTarget;
    const fgCss = g.getComputedStyle(fgTarget).color;
    const fgRgba = decodeColor(fgCss);

    const bgLum = relativeLuminance(bgRgba[0], bgRgba[1], bgRgba[2]);
    const fgLum = relativeLuminance(fgRgba[0], fgRgba[1], fgRgba[2]);
    const lighter = Math.max(bgLum, fgLum);
    const darker = Math.min(bgLum, fgLum);
    const contrast = (lighter + 0.05) / (darker + 0.05);

    return {
      htmlLang,
      bgCss,
      fgCss,
      bgRgba,
      fgRgba,
      bgLum,
      fgLum,
      contrast,
    };
  });

  expect(
    result.htmlLang.toLowerCase().startsWith('fr'),
    `Expected <html lang="fr">, got lang="${result.htmlLang}"`,
  ).toBe(true);
  expect(
    result.bgLum,
    `Expected dark Command Center background luminance < 0.12 (got ${result.bgLum.toFixed(4)} from ${result.bgCss}, rgba=${result.bgRgba.join(',')})`,
  ).toBeLessThan(0.12);
  expect(
    result.fgLum,
    `Expected high-legibility foreground text luminance > 0.50 (got ${result.fgLum.toFixed(4)} from ${result.fgCss}, rgba=${result.fgRgba.join(',')})`,
  ).toBeGreaterThan(0.5);
  expect(
    result.contrast,
    `Expected WCAG 2.1 AA contrast >= 4.5 (got ${result.contrast.toFixed(2)}:1 between ${result.fgCss} and ${result.bgCss})`,
  ).toBeGreaterThanOrEqual(4.5);
}

export async function assertFrenchUiOnly(page: Page): Promise<void> {
  const { htmlLang, bodyText } = await page.evaluate(() => {
    const g = globalThis as unknown as ThemeBrowserGlobal;
    return {
      htmlLang: g.document.documentElement.getAttribute('lang') ?? '',
      bodyText: g.document.body.innerText ?? '',
    };
  });

  expect(
    htmlLang.toLowerCase().startsWith('fr'),
    `Expected <html lang="fr">, got "${htmlLang}"`,
  ).toBe(true);

  const violations: string[] = [];

  for (const item of BANNED_ENGLISH_UI_PATTERNS) {
    if (item.pattern.test(bodyText)) {
      violations.push(`Banned English UI label: "${item.label}"`);
    }
  }

  for (const artifact of BROKEN_ARTIFACT_PATTERNS) {
    if (artifact.pattern.test(bodyText)) {
      violations.push(`Broken template/JS artifact: ${artifact.label}`);
    }
  }

  expect(
    violations,
    `French UI localization/artifact violations found:\n${violations.join('\n')}`,
  ).toEqual([]);
}

export async function assertNoRealPoliticianNamesVisible(
  page: Page,
  options?: { excludeNames?: string[] },
): Promise<void> {
  // Collect strictly user-visible surfaces (innerText, visible SVG text/title, aria-label, title, input values/placeholders).
  // Explicitly ignores data-testid attributes so internal DOM test hooks never trigger false positives.
  const collectedSurface = await page.evaluate(() => {
    const g = globalThis as unknown as ThemeBrowserGlobal;
    const chunks: string[] = [];

    const isElementVisible = (el: DomElementLike): boolean => {
      const style = g.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return false;
      }
      const tag = el.tagName.toLowerCase();
      if (tag === 'title') {
        return el.parentElement ? isElementVisible(el.parentElement) : false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 || rect.height > 0;
    };

    if (g.document.body.innerText) {
      chunks.push(g.document.body.innerText);
    }

    const allElements = g.document.querySelectorAll('*');
    for (let i = 0; i < allElements.length; i += 1) {
      const el = allElements[i];
      if (!el || !isElementVisible(el)) {
        continue;
      }

      const ariaLabel = el.getAttribute('aria-label');
      if (ariaLabel) chunks.push(ariaLabel);

      const titleAttr = el.getAttribute('title');
      if (titleAttr) chunks.push(titleAttr);

      const tag = el.tagName.toLowerCase();
      if (tag === 'text' || tag === 'title') {
        const text = el.textContent?.trim();
        if (text) chunks.push(text);
      }

      if (tag === 'input' || tag === 'textarea') {
        if (typeof el.value === 'string' && el.value.trim()) {
          chunks.push(el.value);
        }
        if (typeof el.placeholder === 'string' && el.placeholder.trim()) {
          chunks.push(el.placeholder);
        }
      }
    }

    return chunks.join('\n');
  });

  // 1. Zero unresolved {{person:...}} / {{party:...}} template tokens.
  const rawTokens = collectedSurface.match(/\{\{(person|party):[^}]+\}\}/gi) ?? [];
  expect(
    rawTokens,
    `Unresolved personRegistry template tokens visible in UI: ${rawTokens.join(', ')}`,
  ).toEqual([]);

  // 2. Zero real politician names visible when personRegistry is in fictional_safe mode.
  const excludedNormalized = new Set(
    (options?.excludeNames ?? []).map((name) => stripDiacriticsLower(name)),
  );
  const normalizedSurface = stripDiacriticsLower(collectedSurface);

  const leakedNames: string[] = [];
  for (const entry of REAL_POLITICIAN_LEAK_PATTERNS) {
    if (excludedNormalized.has(stripDiacriticsLower(entry.name))) {
      continue;
    }
    if (entry.pattern.test(normalizedSurface)) {
      leakedNames.push(entry.name);
    }
  }

  expect(
    leakedNames,
    `Real political figure name(s) leaked in fictional_safe mode: ${leakedNames.join(', ')}`,
  ).toEqual([]);
}

export async function assertCartographicCreditsVisible(page: Page): Promise<void> {
  const feed = feedLocators(page);
  const target = (await feed.creditsCartography.isVisible())
    ? feed.creditsCartography
    : feed.creditsModal;

  await expect(target).toBeVisible();
  const text = await target.innerText();

  expect(text, 'Cartographic credits must cite IGN').toMatch(/\bIGN\b/i);
  expect(
    text,
    'Cartographic credits must cite Licence Ouverte 2.0',
  ).toMatch(/Licence Ouverte\s*2\.0/i);
  expect(
    text,
    'Cartographic credits must cite Natural Earth or world-atlas',
  ).toMatch(/Natural Earth|world-atlas/i);
  expect(text, 'Cartographic credits must cite ISC license').toMatch(/\bISC\b/);
  expect(
    text,
    'Cartographic credits must NEVER include non-commercial CC-BY-NC license',
  ).not.toMatch(/CC-BY-NC/i);
}
