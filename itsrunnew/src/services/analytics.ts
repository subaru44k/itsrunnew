import { isPublicProductionRuntime } from './deployment';

const MEASUREMENT_ID = 'G-YNLS7KQXYW';
const DISABLE_KEY = `ga-disable-${MEASUREMENT_ID}` as const;

export const productEventNames = [
  'date_select',
  'place_filter_change',
  'facility_select',
  'facility_detail_view',
  'view_on_map_click',
  'use_location',
  'use_location_result',
  'search_origin_select',
  'search_origin_clear',
  'show_unavailable_change',
  'prefecture_toggle',
  'no_results',
  'availability_source_click',
  'availability_evidence_open',
  'availability_confirmation_open',
  'evidence_official_click',
  'evidence_instagram_click',
  'official_site_click',
  'directions_click',
  'field_report_ui_view',
  'field_report_start',
  'field_report_complete',
] as const;

export type ProductEventName = typeof productEventNames[number];
export type ProductEventParameters = Record<string, string | number | boolean | null | undefined>;

type Gtag = (...args: unknown[]) => void;
type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: Gtag;
  [DISABLE_KEY]?: boolean;
};

let analyticsLoaded = false;
let analyticsAllowed: boolean | undefined;
let lastPageLocation = '';
let pageReferrer = '';
const pendingProductEvents: PendingProductEvent[] = [];

function analyticsWindow() {
  return window as AnalyticsWindow;
}

function ensureGtag() {
  const target = analyticsWindow();
  target.dataLayer ??= [];
  target.gtag ??= function () {
    // gtag.js recognizes commands queued as Arguments objects, not arrays.
    target.dataLayer?.push(arguments);
  };
  return target.gtag;
}

function sanitizedReferrer() {
  try {
    const referrer = new URL(document.referrer);
    if (referrer.origin === location.origin) return referrer.origin + referrer.pathname;
    return /^https?:$/.test(referrer.protocol) ? referrer.origin : '';
  } catch {
    return '';
  }
}

function analyticsLocation(path: string) {
  const canonicalPath = path === '/tracks' ? '/' : path === '/en/tracks' ? '/en/' : path;
  return location.origin + canonicalPath;
}

function loadAnalytics(gtag: Gtag) {
  gtag('js', new Date());
  gtag('config', MEASUREMENT_ID, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: analyticsLocation(location.pathname),
    page_referrer: sanitizedReferrer(),
  });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
  script.dataset.itsrunAnalytics = 'true';
  document.head.appendChild(script);
  analyticsLoaded = true;
}

function clearAnalyticsCookies() {
  for (const cookie of document.cookie.split(';')) {
    const name = cookie.split('=')[0]?.trim();
    if (!name?.startsWith('_ga')) continue;
    document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax`;
    document.cookie = `${name}=; Max-Age=0; Path=/; Domain=.itsrun.info; SameSite=Lax`;
  }
}

export function updateAnalyticsConsent(allowed: boolean | undefined) {
  if (!isPublicProductionRuntime()) {
    analyticsAllowed = false;
    return;
  }
  if (allowed === undefined) return;
  analyticsAllowed = allowed;
  analyticsWindow()[DISABLE_KEY] = !allowed;
  if (!allowed) {
    pendingProductEvents.length = 0;
    if (analyticsLoaded) ensureGtag()('consent', 'update', { analytics_storage: 'denied' });
    clearAnalyticsCookies();
    return;
  }

  const gtag = ensureGtag();
  if (!analyticsLoaded) {
    gtag('consent', 'default', {
      analytics_storage: 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
  }
  gtag('consent', 'update', { analytics_storage: 'granted' });
  if (!analyticsLoaded) loadAnalytics(gtag);
}

export function trackPageView(path: string, title: string) {
  if (!analyticsAllowed) return;
  const pageLocation = analyticsLocation(path);
  if (pageLocation === lastPageLocation) return;
  pageReferrer = lastPageLocation || sanitizedReferrer();
  lastPageLocation = pageLocation;
  ensureGtag()('event', 'page_view', {
    send_to: MEASUREMENT_ID,
    page_location: pageLocation,
    page_path: new URL(pageLocation).pathname,
    page_title: title,
    page_referrer: pageReferrer,
  });
}

const privateParameterNames = /^(?:lat|lng|latitude|longitude|address|query|search_query|comment|client_?id|report_?id|ip)$/i;

export function safeProductEventParameters(parameters: ProductEventParameters) {
  return Object.fromEntries(Object.entries(parameters).filter(([name, value]) => !privateParameterNames.test(name) && value != null));
}

type PendingProductEvent = { name: ProductEventName; parameters: ProductEventParameters };

export function trackProductEvent(name: ProductEventName, parameters: ProductEventParameters = {}) {
  if (analyticsAllowed === false) return;
  const payload = {
    ...safeProductEventParameters(parameters),
    send_to: MEASUREMENT_ID,
    page_location: analyticsLocation(window.location.pathname),
    page_title: document.title,
  };
  if (analyticsAllowed === undefined) {
    // Preserve early views during the bounded region lookup. Discard if consent is needed.
    if (pendingProductEvents.length < 20) pendingProductEvents.push({ name, parameters: payload });
    return;
  }
  ensureGtag()('event', name, { ...payload, page_referrer: pageReferrer });
}

export function flushPendingProductEvents() {
  if (!analyticsAllowed) return;
  for (const { name, parameters } of pendingProductEvents.splice(0)) {
    ensureGtag()('event', name, { ...parameters, page_referrer: pageReferrer });
  }
}
