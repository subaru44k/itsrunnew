import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const baseUrl = new URL(process.env.ITSRUN_BASE_URL ?? 'https://itsrun.info');
const assetUrl = process.env.ITSRUN_ASSET_URL;
const enabled = process.env.ITSRUN_EXPECT_ANALYTICS !== 'false';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});

const evidenceId = 'yoyogi-park-athletic-track';
const evidencePath = `/tracks/${evidenceId}`;
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(new Date());

async function session({ region, saved, path = '/' }, run) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  if (saved) await context.addInitScript(value => localStorage.setItem('itsrun.analytics-consent.v1', value), saved);
  const events = [];
  let tags = 0;
  let ads = 0;
  try {
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (/\/(?:g\/)?collect(?:\/|$)/.test(url.pathname)) {
        // Use the real gtag.js while keeping smoke-test events out of the property.
        for (const line of (request.postData() ?? '').split('\n')) {
          const params = new URLSearchParams(url.search);
          for (const [key, value] of new URLSearchParams(line)) params.set(key, value);
          if (params.get('tid') === 'G-YNLS7KQXYW') events.push(Object.fromEntries(params));
        }
        await route.fulfill({ status: 204 });
      } else if (url.hostname === 'www.google.com' && url.pathname.startsWith('/maps/embed')) {
        await route.fulfill({ body: 'Google Maps fixture' });
      } else if (url.hostname === 'www.googletagmanager.com' && url.pathname === '/gtag/js') {
        tags += 1;
        await route.continue();
      } else if (/googlesyndication|doubleclick|googleadservices|fundingchoices/.test(url.hostname)) {
        if (url.pathname.endsWith('/adsbygoogle.js')) ads += 1;
        await route.abort();
      } else if (url.origin === baseUrl.origin && url.pathname === '/privacy-region') {
        if (region === undefined) await route.continue();
        else if (region === 'offline') await route.abort();
        else await route.fulfill({ status: 204, headers: { 'x-itsrun-analytics-region': region } });
      } else if (path === evidencePath && url.pathname.startsWith('/availability/')) {
        // Use the fallback date range and one known day, independent of the live monthly schedule.
        const date = url.pathname.match(/(\d{4}-\d{2}-\d{2})\.json$/)?.[1];
        if (!date) return route.abort();
        const record = {
          trackId: evidenceId, date, status: 'available', warnings: [], periods: [],
          source: { publicationFormat: 'fixed_schedule', url: 'https://official.test/',
            supplement: { url: 'https://instagram.test/post', publishedAt: today } },
          evidence: { collector: 'fixture' }, freshness: { validForDate: date, expiresAt: date + 'T23:59:59+09:00' },
        };
        await route.fulfill({ json: { schemaVersion: 1, timezone: 'Asia/Tokyo', date, generatedAt: new Date().toISOString(), facilities: date === today ? [record] : [] } });
      } else if (url.hostname.endsWith('.test')) {
        await route.abort();
      } else if (assetUrl && url.origin === baseUrl.origin) {
        const response = await route.fetch({ url: new URL(url.pathname + url.search, assetUrl).href });
        await route.fulfill({ response });
      } else {
        await route.continue();
      }
    });
    const page = await context.newPage();
    await page.goto(new URL(path, baseUrl).href, { waitUntil: 'domcontentloaded' });
    const prompt = page.getByRole('dialog', { name: /アクセス解析の設定|Analytics preferences/ });
    await run({ page, prompt, events, counts: () => ({ tags, ads }) });
  } finally {
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
  }
}

async function waitForEvent(page, events, name, path) {
  const matches = () => events.filter(event => event.en === name && event.dl === new URL(path, baseUrl).href);
  for (let attempt = 0; attempt < 80 && matches().length === 0; attempt += 1) await page.waitForTimeout(200);
  assert.equal(matches().length, 1, `${name} sent once for ${path}`);
}

try {
  if (!enabled) {
    await session({ saved: 'granted' }, async ({ page, prompt, counts }) => {
      await page.locator('.track-hero').waitFor();
      assert.equal(await prompt.count(), 0);
      assert.deepEqual(counts(), { tags: 0, ads: 0 });
    });
  } else {
    const actualJapan = process.env.ITSRUN_USE_LIVE_REGION === 'true';
    await session({ region: 'JP', path: evidencePath }, async ({ page, events }) => {
      const summary = page.locator('.decision-card summary');
      await summary.filter({ hasText: 'Instagram' }).waitFor();
      await waitForEvent(page, events, 'page_view', evidencePath);
      assert(!events.some(event => event.en === 'availability_evidence_open'));
      await summary.click();
      await page.locator('.availability-result a[href*="official.test"]').click();
      await page.locator('.availability-result a[href*="instagram.test"]').click();
      await summary.click();
      const names = ['availability_evidence_open', 'evidence_official_click', 'evidence_instagram_click'];
      for (const name of names) await waitForEvent(page, events, name, evidencePath);
      await page.locator('.date-picker input').fill(await page.locator('.date-picker input').getAttribute('max'));
      await summary.filter({ hasText: '要確認' }).click();
      await waitForEvent(page, events, 'availability_confirmation_open', evidencePath);
      const evidence = events.filter(event => names.includes(event.en));
      assert.equal(evidence.length, 3);
      for (const event of evidence) {
        assert.equal(event['ep.track_id'], evidenceId);
        assert.equal(event['ep.selected_date'], today);
        assert.equal(event['ep.source'], 'official_with_instagram');
        assert.equal(event['ep.availability_status'], 'available');
        assert(!JSON.stringify(event).includes('.test'));
      }
    });
    const results = await Promise.allSettled([
      session({ region: actualJapan ? undefined : 'JP', path: '/?lat=35.68&lng=139.76' }, async ({ page, prompt, events, counts }) => {
        await waitForEvent(page, events, 'page_view', '/');
        assert.equal(await prompt.count(), 0, 'Japanese connections see no prompt');
        assert.equal(counts().tags, 1);
        assert.equal(counts().ads, 0, 'coord-bearing search must not load AdSense');
        await page.getByRole('combobox', { name: '場所の種類' }).selectOption('track');
        await waitForEvent(page, events, 'place_filter_change', '/');
        await page.locator('a[href="/privacy"]').last().click();
        await waitForEvent(page, events, 'page_view', '/privacy');
        await page.getByRole('button', { name: 'アクセス解析の設定', exact: true }).click();
        await page.getByRole('button', { name: '同意しない', exact: true }).click();
        await page.locator('.brand-link').click();
        await page.locator('.track-hero').waitFor();
        await page.waitForTimeout(4000);
        const views = events.filter(event => event.en === 'page_view');
        assert.deepEqual(views.map(event => event.dl), [new URL('/', baseUrl).href, new URL('/privacy', baseUrl).href]);
        assert.equal(events.filter(event => event.en === 'place_filter_change').length, 1);
        assert(events.every(event => !event.dl?.includes('?') && !event.dr?.includes('?')));
        assert.equal(await page.evaluate(() => window['ga-disable-G-YNLS7KQXYW']), true);
        assert.deepEqual((await page.context().cookies()).filter(cookie => cookie.name.startsWith('_ga')), []);
      }),
      ...(process.env.ITSRUN_EXPECT_ADS === 'false' ? [] : [
        session({ region: 'JP', path: '/nozomiantena/index' }, async ({ page, counts }) => {
          await page.locator('script[data-itsrun-adsense]').waitFor({ state: 'attached' });
          assert.equal(counts().ads, 1);
          await Promise.all([
            page.waitForEvent('request', request => request.isNavigationRequest() && new URL(request.url()).pathname === '/'),
            page.locator('.brand-link').click(),
          ]);
          await page.locator('.track-hero').waitFor();
          assert.equal(await page.locator('script[data-itsrun-adsense]').count(), 0);
        }),
      ]),
      session({ region: 'JP', saved: 'denied' }, async ({ page, prompt, counts, events }) => {
        await page.locator('.track-hero').waitFor();
        await page.waitForFunction(() => window['ga-disable-G-YNLS7KQXYW'] === true);
        assert.equal(await prompt.count(), 0, 'stored refusal is not treated as unanswered');
        assert.equal(counts().tags, 0);
        assert.equal(events.length, 0);
      }),
      session({ region: 'consent-required', path: '/en/nozomiantena/index' }, async ({ page, prompt, events, counts }) => {
        await prompt.waitFor();
        assert.deepEqual(counts(), { tags: 0, ads: 0 });
        await page.getByRole('button', { name: 'Allow analytics', exact: true }).click();
        await waitForEvent(page, events, 'page_view', '/en/nozomiantena/index');
        assert.deepEqual(counts(), { tags: 1, ads: 0 });
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.querySelector('script[data-itsrun-analytics]'));
        assert.equal(await prompt.count(), 0);
      }),
      session({ region: 'consent-required' }, async ({ page, prompt, counts, events }) => {
        await prompt.waitFor();
        await page.getByRole('button', { name: '同意しない', exact: true }).click();
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window['ga-disable-G-YNLS7KQXYW'] === true);
        assert.equal(await prompt.count(), 0);
        assert.deepEqual(counts(), { tags: 0, ads: 0 });
        assert.equal(events.length, 0);
      }),
      session({ region: 'consent-required', path: '/en/tracks/yoyogi-park-athletic-track' }, async ({ page, prompt, counts }) => {
        await prompt.waitFor();
        const map = page.locator('iframe[src*="/maps/embed"]');
        assert.equal(await map.count(), 0);
        await page.getByRole('button', { name: 'Show Google Maps' }).click();
        await map.waitFor({ state: 'attached' });
        await page.getByRole('button', { name: 'Hide Google Maps' }).click();
        assert.equal(await map.count(), 0);
        assert.deepEqual(counts(), { tags: 0, ads: 0 });
      }),
      session({ region: 'offline' }, async ({ prompt, counts }) => {
        await prompt.waitFor();
        assert.deepEqual(counts(), { tags: 0, ads: 0 });
      }),
    ]);
    for (const result of results) {
      if (result.status === 'rejected') throw result.reason;
    }
  }
  console.log(`Analytics smoke passed for ${baseUrl.origin} (real tag, collection intercepted).`);
} finally {
  await browser.close();
}
