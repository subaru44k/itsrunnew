import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { productEventNames, safeProductEventParameters } from './analytics';

const trackSearch = readFileSync(new URL('../views/TrackSearch.vue', import.meta.url), 'utf8');
const trackDetail = readFileSync(new URL('../views/TrackDetail.vue', import.meta.url), 'utf8');

describe('product analytics contract', () => {
  it('uses stable GA4-compatible event names', () => {
    expect(new Set(productEventNames).size).toBe(productEventNames.length);
    for (const name of productEventNames) expect(name).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
  });

  it('keeps evidence and confirmation actions separately countable', () => {
    const evidence = readFileSync(new URL('../components/AvailabilityEvidence.vue', import.meta.url), 'utf8');
    for (const name of ['availability_evidence_open', 'availability_confirmation_open', 'evidence_official_click', 'evidence_instagram_click']) {
      expect(productEventNames).toContain(name);
      expect(evidence).toContain(`'${name}'`);
    }
  });

  it('never sends precise locations or free-form search text', () => {
    expect(safeProductEventParameters({
      track_id: 'oda-field', selected_date: '2026-08-25', locale: 'ja',
      latitude: 35.1, longitude: 139.1, lat: '35.1', lng: '139.1',
      comment: 'private text', clientId: 'anonymous-id', client_id: 'anonymous-id', report_id: 'report', ip: '192.0.2.1', address: 'example', query: 'home address', search_query: 'station name', empty: null,
    })).toEqual({ track_id: 'oda-field', selected_date: '2026-08-25', locale: 'ja' });
  });

  it('instruments the search funnel and facility confirmation actions', () => {
    for (const event of ['date_select', 'facility_select', 'search_origin_select', 'search_origin_clear', 'no_results', 'prefecture_toggle']) {
      expect(trackSearch).toContain(`'${event}'`);
    }
    for (const event of ['facility_detail_view', 'view_on_map_click', 'availability_source_click', 'official_site_click', 'directions_click']) {
      expect(trackDetail).toContain(`'${event}'`);
    }
  });
});


describe('analytics command queue', () => {
  let queue: unknown[];
  let scripts: { src?: string; dataset: Record<string, string> }[];

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('VITE_DEPLOY_TARGET', 'production');
    queue = [];
    scripts = [];
    const location = { origin: 'https://itsrun.info', pathname: '/', search: '?lat=35&lng=139' };
    vi.stubGlobal('window', { location, dataLayer: queue });
    vi.stubGlobal('location', location);
    vi.stubGlobal('document', {
      cookie: '',
      referrer: 'https://itsrun.info/previous?lat=35&lng=139',
      title: 'Home',
      createElement: () => ({ dataset: {} }),
      head: { appendChild: (script: typeof scripts[number]) => scripts.push(script) },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('queues real Arguments commands and processes page views only after consent', async () => {
    const { updateAnalyticsConsent, trackPageView, trackProductEvent } = await import('./analytics');
    trackPageView('/', 'Home');
    updateAnalyticsConsent(false);
    expect(queue).toHaveLength(0);
    expect(scripts).toHaveLength(0);

    updateAnalyticsConsent(true);
    trackPageView('/', 'Home');
    trackPageView('/', 'Home');
    trackPageView('/about', 'About');
    trackProductEvent('facility_select', { track_id: 'test', lat: 35, comment: 'private' });
    expect(scripts.map(script => script.src)).toEqual(['https://www.googletagmanager.com/gtag/js?id=G-YNLS7KQXYW']);
    for (const command of queue) {
      expect(Array.isArray(command)).toBe(false);
      expect(Object.prototype.toString.call(command)).toBe('[object Arguments]');
    }
    const commands = queue.map(command => Array.from(command as IArguments));
    expect(commands.slice(0, 4)).toEqual([
      ['consent', 'default', {
        analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
      }],
      ['consent', 'update', { analytics_storage: 'granted' }],
      ['js', expect.any(Date)],
      ['config', 'G-YNLS7KQXYW', {
        send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
        page_location: 'https://itsrun.info/', page_referrer: 'https://itsrun.info/previous',
      }],
    ]);
    expect(commands.slice(4).map(command => command.slice(0, 2))).toEqual([
      ['event', 'page_view'], ['event', 'page_view'], ['event', 'facility_select'],
    ]);
    expect(commands[4][2]).toMatchObject({ page_location: 'https://itsrun.info/', page_referrer: 'https://itsrun.info/previous' });
    expect(commands[5][2]).toMatchObject({ page_location: 'https://itsrun.info/about', page_referrer: 'https://itsrun.info/' });
    expect(commands[6][2]).toEqual({
      track_id: 'test', send_to: 'G-YNLS7KQXYW', page_location: 'https://itsrun.info/', page_title: 'Home', page_referrer: 'https://itsrun.info/',
    });
    updateAnalyticsConsent(false);
    expect(window).toHaveProperty('ga-disable-G-YNLS7KQXYW', true);
    const count = queue.length;
    trackPageView('/privacy', 'Privacy');
    trackProductEvent('facility_select');
    expect(queue).toHaveLength(count);
  });

  it.each(['http://localhost:4173', 'https://example.cloudfront.net'])('does not enable analytics on %s', async origin => {
    vi.stubGlobal('window', { location: { origin }, dataLayer: queue });
    const { updateAnalyticsConsent, trackPageView } = await import('./analytics');
    updateAnalyticsConsent(true);
    trackPageView('/', 'Home');
    expect(queue).toHaveLength(0);
    expect(scripts).toHaveLength(0);
  });

  it('does not enable analytics in a preview build even on the canonical host', async () => {
    vi.stubEnv('VITE_DEPLOY_TARGET', 'preview');
    const { updateAnalyticsConsent, trackPageView } = await import('./analytics');
    updateAnalyticsConsent(true);
    trackPageView('/', 'Home');
    expect(queue).toHaveLength(0);
    expect(scripts).toHaveLength(0);
  });
});
