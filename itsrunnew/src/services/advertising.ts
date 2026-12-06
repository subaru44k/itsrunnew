import { ref } from 'vue';
import type { RouteLocationNormalized } from 'vue-router';

const ADSENSE_CLIENT = 'ca-pub-7941378059940304';

const adsenseEnabled = import.meta.env.VITE_ADSENSE_ENABLED === 'true';
export const advertisingReady = ref(false);

export function isAdvertisingRoute(route: RouteLocationNormalized) {
  return (route.path === '/nozomiantena/index' || route.path === '/en/nozomiantena/index') &&
    Object.keys(route.query).length === 0 && (!route.hash || /^#20\d{2}$/.test(route.hash));
}

export function initializeAdvertising() {
  if (!adsenseEnabled || advertisingReady.value) return;

  if (!document.querySelector('script[data-itsrun-adsense]')) {
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
    script.dataset.itsrunAdsense = 'true';
    document.head.appendChild(script);
  }

  advertisingReady.value = true;
}
