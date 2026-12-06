import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('regional analytics privacy', () => {
  const storageKey = 'itsrun.analytics-consent.v1';
  let saved: string | null;
  let onStorage: (event: { key: string | null }) => void;
  let request: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.resetModules();
    saved = null;
    request = vi.fn();
    vi.stubEnv('VITE_DEPLOY_TARGET', 'production');
    vi.stubGlobal('fetch', request);
    vi.stubGlobal('window', {
      location: { origin: 'https://itsrun.info' },
      localStorage: {
        getItem: () => saved,
        setItem: (_key: string, value: string) => { saved = value; },
      },
      addEventListener: (_type: string, listener: typeof onStorage) => { onStorage = listener; },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function response(region: string, status = 204) {
    return new Response(null, { status, headers: { 'x-itsrun-analytics-region': region } });
  }

  it('starts Japanese analytics without a prompt and immediately applies same-tab and cross-tab choices', async () => {
    request.mockResolvedValue(response('JP'));
    const privacy = await import('./privacy-consent');
    expect(privacy.analyticsPermitted.value).toBeUndefined();
    expect(privacy.showAnalyticsPrompt.value).toBe(false);
    await privacy.initializePrivacyRegion();
    expect(request).toHaveBeenCalledWith('/privacy-region', expect.objectContaining({ credentials: 'omit', cache: 'no-store' }));
    expect(privacy.analyticsPermitted.value).toBe(true);
    expect(privacy.isJapaneseConnection.value).toBe(true);

    privacy.saveAnalyticsConsent('denied');
    expect(saved).toBe('denied');
    expect(privacy.analyticsPermitted.value).toBe(false);
    expect(privacy.showAnalyticsPrompt.value).toBe(false);
    saved = 'granted';
    onStorage({ key: storageKey });
    expect(privacy.analyticsPermitted.value).toBe(true);
  });

  it('honors a saved refusal in Japan', async () => {
    request.mockResolvedValue(response('JP'));
    saved = 'denied';
    const privacy = await import('./privacy-consent');
    await privacy.initializePrivacyRegion();
    expect(privacy.analyticsPermitted.value).toBe(false);
    expect(privacy.showAnalyticsPrompt.value).toBe(false);
  });

  it.each(['consent-required', 'wrong-response', 'offline'])('requires a choice for %s', async region => {
    if (region === 'offline') request.mockRejectedValue(new TypeError('offline'));
    else request.mockResolvedValue(region === 'wrong-response' ? response('JP', 200) : response(region));
    const privacy = await import('./privacy-consent');
    await privacy.initializePrivacyRegion();
    expect(privacy.analyticsPermitted.value).toBe(false);
    expect(privacy.showAnalyticsPrompt.value).toBe(true);
    expect(privacy.isJapaneseConnection.value).toBe(false);
    privacy.saveAnalyticsConsent('granted');
    expect(privacy.analyticsPermitted.value).toBe(true);
    expect(privacy.isJapaneseConnection.value).toBe(false);
    expect(privacy.showAnalyticsPrompt.value).toBe(false);
  });

  it('does not auto-enable analytics when prior choices cannot be read', async () => {
    request.mockResolvedValue(response('JP'));
    vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => { throw new Error('storage blocked'); });
    const privacy = await import('./privacy-consent');
    await privacy.initializePrivacyRegion();
    expect(privacy.analyticsPermitted.value).toBe(false);
    expect(privacy.showAnalyticsPrompt.value).toBe(false);
  });
});
