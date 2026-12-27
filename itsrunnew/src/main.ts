import { createApp, watch } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import i18n from './i18n';
import vuetify from './plugins/vuetify';
import './styles.css';
import { flushPendingProductEvents, trackPageView, updateAnalyticsConsent } from './services/analytics';
import { isJapaneseConnection, analyticsPermitted, initializePrivacyRegion } from './services/privacy-consent';
import { advertisingReady, initializeAdvertising, isAdvertisingRoute } from './services/advertising';
import { loadAvailabilityManifest } from './model/availability-range';

// Date availability can load alongside the manifest; it must not delay the app shell.
void loadAvailabilityManifest().catch(() => { /* Date files fail closed to unknown when unavailable. */ });
// Also pick up same-timestamp approval withdrawals in a stationary tab.
function refreshVisibleSchedule() {
  if (document.visibilityState === 'visible' && /^\/(en\/)?(tracks\/[^/]+\/?)?$/.test(location.pathname))
    void loadAvailabilityManifest().catch(() => {});
}
window.setInterval(refreshVisibleSchedule, 5 * 60_000);
document.addEventListener('visibilitychange', refreshVisibleSchedule);
void initializePrivacyRegion();
watch(analyticsPermitted, allowed => {
  updateAnalyticsConsent(allowed);
  if (!allowed) return;
  if (router.currentRoute.value.matched.length) {
    trackPageView(router.currentRoute.value.path, document.title);
    flushPendingProductEvents();
  }
}, { immediate: true, flush: 'sync' });
watch([isJapaneseConnection, router.currentRoute], ([allowed, route]) => {
  if (allowed && isAdvertisingRoute(route) && !location.search && !document.referrer.includes('?')) {
    initializeAdvertising();
  }
}, { immediate: true });
router.beforeEach(to => {
  if (advertisingReady.value && !isAdvertisingRoute(to)) {
    // Leave the document with the ad tag before a route can put location data in its URL.
    location.assign(router.resolve(to).href);
    return false;
  }
});
router.afterEach((to, _from, failure) => {
  if (failure) return;
  trackPageView(to.path, document.title);
  flushPendingProductEvents();
});
createApp(App).use(createPinia()).use(i18n).use(vuetify).use(router).mount('#app');
