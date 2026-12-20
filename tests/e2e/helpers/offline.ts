import { expect } from '@playwright/test';
import type { Page, Request, Response } from '@playwright/test';

export interface NetworkAuditReport {
  totalRequests: number;
  localRequests: string[];
  externalRequests: string[];
  failedRequests: Array<{ url: string; reason: string }>;
  errorResponses: Array<{ url: string; status: number }>;
}

export interface NetworkAuditHandle {
  getReport: () => NetworkAuditReport;
  assertZeroExternalRequests: () => void;
  assertZeroFailedAssets: () => void;
  assertZeroServerErrors: () => void;
  reset: () => void;
  detach: () => void;
}

export interface NetworkAuditOptions {
  allowedExternalHosts?: string[];
  ignoreFailedUrlPatterns?: RegExp[];
}

interface ManifestBrowserGlobal {
  document: {
    querySelector: (selector: string) => { getAttribute: (name: string) => string | null } | null;
  };
}

interface PwaManifestIcon {
  src?: string;
  sizes?: string;
  type?: string;
}

interface PwaManifestShape {
  name?: string;
  short_name?: string;
  display?: string;
  background_color?: string;
  theme_color?: string;
  icons?: PwaManifestIcon[];
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const LOCAL_PROTOCOLS = new Set(['data:', 'blob:', 'about:']);

function isLocalOrAllowedUrl(rawUrl: string, allowedHosts: ReadonlySet<string>): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (LOCAL_PROTOCOLS.has(parsed.protocol)) {
      return true;
    }
    const hostname = parsed.hostname.toLowerCase();
    return LOCAL_HOSTS.has(hostname) || allowedHosts.has(hostname);
  } catch {
    return rawUrl.startsWith('/');
  }
}

export function attachNetworkAudit(
  page: Page,
  options?: NetworkAuditOptions,
): NetworkAuditHandle {
  const allowedHosts = new Set(
    (options?.allowedExternalHosts ?? []).map((host) => host.toLowerCase()),
  );
  const ignoreFailedUrlPatterns = options?.ignoreFailedUrlPatterns ?? [];

  let totalRequests = 0;
  const localRequests: string[] = [];
  const externalRequests: string[] = [];
  const failedRequests: Array<{ url: string; reason: string }> = [];
  const errorResponses: Array<{ url: string; status: number }> = [];

  const onRequest = (req: Request): void => {
    totalRequests += 1;
    const url = req.url();
    if (isLocalOrAllowedUrl(url, allowedHosts)) {
      localRequests.push(url);
    } else {
      externalRequests.push(url);
    }
  };

  const onRequestFailed = (req: Request): void => {
    const url = req.url();
    if (ignoreFailedUrlPatterns.some((pattern) => pattern.test(url))) {
      return;
    }
    const reason = req.failure()?.errorText ?? 'unknown_failure';
    failedRequests.push({ url, reason });
  };

  const onResponse = (res: Response): void => {
    const status = res.status();
    if (status >= 400) {
      errorResponses.push({ url: res.url(), status });
    }
  };

  page.on('request', onRequest);
  page.on('requestfailed', onRequestFailed);
  page.on('response', onResponse);

  return {
    getReport: (): NetworkAuditReport => ({
      totalRequests,
      localRequests: [...localRequests],
      externalRequests: [...externalRequests],
      failedRequests: [...failedRequests],
      errorResponses: [...errorResponses],
    }),
    assertZeroExternalRequests: () => {
      expect(
        externalRequests,
        `Unexpected external network requests detected (must be 100% offline/local):\n${externalRequests.join('\n')}`,
      ).toEqual([]);
    },
    assertZeroFailedAssets: () => {
      expect(
        failedRequests,
        `Failed network requests detected:\n${failedRequests
          .map((item) => `${item.url} (${item.reason})`)
          .join('\n')}`,
      ).toEqual([]);
    },
    assertZeroServerErrors: () => {
      expect(
        errorResponses,
        `HTTP >= 400 error responses detected:\n${errorResponses
          .map((item) => `${item.status} ${item.url}`)
          .join('\n')}`,
      ).toEqual([]);
    },
    reset: () => {
      totalRequests = 0;
      localRequests.length = 0;
      externalRequests.length = 0;
      failedRequests.length = 0;
      errorResponses.length = 0;
    },
    detach: () => {
      page.off('request', onRequest);
      page.off('requestfailed', onRequestFailed);
      page.off('response', onResponse);
    },
  };
}

export async function enableOfflineMode(page: Page): Promise<void> {
  await page.context().setOffline(true);
}

export async function disableOfflineMode(page: Page): Promise<void> {
  await page.context().setOffline(false);
}

export async function assertPwaManifestValid(page: Page): Promise<void> {
  const href = await page.evaluate(() => {
    const g = globalThis as unknown as ManifestBrowserGlobal;
    const link = g.document.querySelector('link[rel="manifest"]');
    return link?.getAttribute('href') ?? null;
  });

  expect(href, 'Expected <link rel="manifest"> in document <head>').toBeTruthy();

  const manifestUrl = new URL(href ?? '/manifest.webmanifest', page.url()).toString();
  const response = await page.request.get(manifestUrl);
  expect(
    response.status(),
    `Expected PWA manifest ${manifestUrl} to respond 200`,
  ).toBe(200);

  const manifest = (await response.json()) as PwaManifestShape;

  expect(
    Boolean(manifest.name || manifest.short_name),
    'PWA manifest must declare a French name or short_name',
  ).toBe(true);
  expect(
    ['standalone', 'fullscreen', 'minimal-ui'],
    `PWA manifest display should be app-like, got "${String(manifest.display)}"`,
  ).toContain(manifest.display);
  expect(
    manifest.theme_color,
    'PWA manifest must declare a dark theme_color',
  ).toBeTruthy();
  expect(
    manifest.background_color,
    'PWA manifest must declare a dark background_color',
  ).toBeTruthy();

  const icons = manifest.icons ?? [];
  const has192 = icons.some((icon) => (icon.sizes ?? '').includes('192'));
  const has512 = icons.some((icon) => (icon.sizes ?? '').includes('512'));
  expect(has192, 'PWA manifest must include a 192x192 icon').toBe(true);
  expect(has512, 'PWA manifest must include a 512x512 icon').toBe(true);
}
