import { computed, ref } from 'vue';
import { isPublicProductionRuntime } from './deployment';

export type AnalyticsConsent = 'granted' | 'denied' | null;

const STORAGE_KEY = 'itsrun.analytics-consent.v1';

function storedConsent(): AnalyticsConsent | undefined {
  if (typeof window === 'undefined') return null;
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === 'granted' || value === 'denied' ? value : null;
  } catch {
    return undefined;
  }
}

export const analyticsConsent = ref(storedConsent());
const japan = ref<boolean>();
export const privacyControlsEnabled = isPublicProductionRuntime();
export const showAnalyticsPrompt = computed(() =>
  privacyControlsEnabled && japan.value === false && analyticsConsent.value === null);
export const analyticsPermitted = computed(() => {
  if (!privacyControlsEnabled) return false;
  if (analyticsConsent.value === 'granted') return true;
  if (analyticsConsent.value !== null) return false;
  return japan.value;
});
// AdSense can be expanded after the corresponding Google CMP messages are verified.
export const advertisingMayStart = computed(() => privacyControlsEnabled && japan.value === true);

export async function initializePrivacyRegion() {
  if (!privacyControlsEnabled) return;
  window.addEventListener('storage', event => {
    if (event.key === STORAGE_KEY || event.key === null) analyticsConsent.value = storedConsent();
  });
  try {
    const response = await fetch('/privacy-region', {
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(2500),
    });
    japan.value = response.status === 204 && response.headers.get('x-itsrun-analytics-region') === 'JP';
  } catch {
    japan.value = false;
  }
}
export const privacySettingsOpen = ref(false);

export function saveAnalyticsConsent(value: Exclude<AnalyticsConsent, null>) {
  analyticsConsent.value = value;
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // A blocked storage API must not prevent the user from using the site.
  }
  privacySettingsOpen.value = false;
}

export function openPrivacySettings() {
  privacySettingsOpen.value = true;
}

export function closePrivacySettings() {
  privacySettingsOpen.value = false;
}
