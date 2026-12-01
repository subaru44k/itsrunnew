import facilityGuidance from './data/facility-guidance.json';
import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import i18n from './i18n';
import { useAppStore } from './store';
import About from './views/About.vue';
import Privacy from './views/Privacy.vue';
import NotFound from './views/NotFound.vue';
import TrackDetail from './views/TrackDetail.vue';
import CourseDetail from './views/CourseDetail.vue';
import { courseById } from './model/running-courses';
import TrackGuide from './views/TrackGuide.vue';
import { ODA_TRACK_ID, trackById } from './model/tracks';
import { isPublicProductionRuntime, PUBLIC_SITE_ORIGIN } from './services/deployment';
import pageMetadata from './data/page-metadata.json';

const SITE_ORIGIN = PUBLIC_SITE_ORIGIN;
const SOCIAL_IMAGE = `${SITE_ORIGIN}/img/itsrun-og.jpg`;

const pageComponents = {
  LapTime: () => import('./views/LapTime.vue'),
  NozomiAntena: () => import('./views/NozomiAntena.vue'),
  RyujiMiura: () => import('./views/RyujiMiura.vue'),
  OjiroHonda: () => import('./views/OjiroHonda.vue'),
  YotaMashiko: () => import('./views/YotaMashiko.vue'),
  HarukiNiizuma: () => import('./views/HarukiNiizuma.vue'),
  TrackSearch: () => import('./views/TrackSearch.vue'),
  About,
  TrackGuide,
  Privacy,
} as const;

const pages = Object.entries(pageMetadata).map(([key, page]) => ({
  key,
  ...page,
  component: pageComponents[page.component as keyof typeof pageComponents],
}));

const routes: RouteRecordRaw[] = [];
for (const page of pages) {
  const jaPath = page.path ? `/${page.path}` : '/';
  const enPath = page.path ? `/en/${page.path}` : '/en/';
  routes.push(
    { path: jaPath, name: `${page.key}-ja`, component: page.component, meta: { locale: 'ja', title: page.jaTitle, description: page.jaDescription, canonicalPath: jaPath, alternateJa: jaPath, alternateEn: enPath } },
    { path: enPath, name: `${page.key}-en`, component: page.component, meta: { locale: 'en', title: page.enTitle, description: page.enDescription, canonicalPath: enPath, alternateJa: jaPath, alternateEn: enPath } },
  );
}
routes.push(
  { path: '/courses/:courseId', name: 'course-detail-ja', component: CourseDetail, meta: { locale: 'ja' } },
  { path: '/en/courses/:courseId', name: 'course-detail-en', component: CourseDetail, meta: { locale: 'en' } },
  { path: '/tracks/:trackId', name: 'track-detail-ja', component: TrackDetail, meta: { locale: 'ja' } },
  { path: '/en/tracks/:trackId', name: 'track-detail-en', component: TrackDetail, meta: { locale: 'en' } },
  { path: '/oda-field', redirect: to => ({ path: `/tracks/${ODA_TRACK_ID}`, query: to.query, hash: to.hash }) },
  { path: '/en/oda-field', redirect: to => ({ path: `/en/tracks/${ODA_TRACK_ID}`, query: to.query, hash: to.hash }) },
  { path: '/yumenoshima', redirect: to => ({ path: '/tracks/koto-yumenoshima-athletic-stadium', query: to.query, hash: to.hash }) },
  { path: '/en/yumenoshima', redirect: to => ({ path: '/en/tracks/koto-yumenoshima-athletic-stadium', query: to.query, hash: to.hash }) },
  { path: '/komazawa', redirect: to => ({ path: '/tracks/komazawa-olympic-park-track', query: to.query, hash: to.hash }) },
  { path: '/en/komazawa', redirect: to => ({ path: '/en/tracks/komazawa-olympic-park-track', query: to.query, hash: to.hash }) },
  { path: '/todoroki', redirect: to => ({ path: '/tracks/todoroki-athletic-stadium', query: to.query, hash: to.hash }) },
  { path: '/en/todoroki', redirect: to => ({ path: '/en/tracks/todoroki-athletic-stadium', query: to.query, hash: to.hash }) },
  { path: '/tracks', redirect: to => ({ path: '/', query: to.query, hash: to.hash }) },
  { path: '/en/tracks', redirect: to => ({ path: '/en/', query: to.query, hash: to.hash }) },
  { path: '/index.html', redirect: '/' },
  { path: '/komazawa_olympic', redirect: to => ({ path: '/tracks/komazawa-olympic-park-track', query: to.query, hash: to.hash }) },
  { path: '/en/komazawa_olympic', redirect: to => ({ path: '/en/tracks/komazawa-olympic-park-track', query: to.query, hash: to.hash }) },
  { path: '/manage', redirect: '/' },
  { path: '/en/:pathMatch(.*)*', component: NotFound, meta: { locale: 'en', title: 'Page not found - ItsRun', description: 'The requested page could not be found.', canonicalPath: '/en/', alternateJa: '/', alternateEn: '/en/', noindex: true } },
  { path: '/:pathMatch(.*)*', component: NotFound, meta: { locale: 'ja', title: 'ページが見つかりません - いつラン', description: 'お探しのページは見つかりませんでした。', canonicalPath: '/', alternateJa: '/', alternateEn: '/en/', noindex: true } },
);

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition;
    if (to.hash) {
      return new Promise(resolve => {
        requestAnimationFrame(() => {
          const target = document.getElementById(decodeURIComponent(to.hash.slice(1)));
          resolve(target ? { el: target, top: 64 } : { top: 0 });
        });
      });
    }
    // Query parameters hold the selected date, facility and search origin.
    // Preserve the current position so the initiating component can focus the
    // relevant UI without racing a router-level jump back to the page top.
    if (to.path === from.path) return false;
    return { top: 0 };
  },
});

router.beforeEach((to) => {
  const locale = to.meta.locale === 'en' ? 'en' : 'ja';
  i18n.global.locale.value = locale;
  useAppStore().setLocale(locale);
  document.documentElement.lang = locale;
  const detailCourse = courseById(to.params.courseId);
  if (to.params.courseId && !detailCourse) return locale === 'en' ? '/en/' : '/';
  const detailTrack = trackById(to.params.trackId);
  if (to.params.trackId && !detailTrack) return locale === 'en' ? '/en/' : '/';
  const isOda = detailTrack?.id === ODA_TRACK_ID;
  const guidance = facilityGuidance[detailTrack?.id as keyof typeof facilityGuidance]?.[locale];
  const title = detailCourse
    ? (locale === 'en' ? `${detailCourse.name.en} | Running course - ItsRun` : `${detailCourse.name.ja}の距離・路面・利用条件 - いつラン`)
    : detailTrack
    ? (guidance && 'title' in guidance) ? guidance.title : isOda
      ? (locale === 'en' ? 'Oda Field (Yoyogi Park Athletic Track) closure and nearby tracks - ItsRun' : '織田フィールド（代々木公園陸上競技場）の利用情報｜利用停止と周辺トラック - いつラン')
      : (locale === 'en' ? `${detailTrack.name.en} individual-use schedule and confirmation - ItsRun` : `${detailTrack.name.ja}の個人利用スケジュール・確認方法 - いつラン`)
    : String(to.meta.title ?? 'いつラン');
  const description = detailCourse
    ? (locale === 'en' ? `Compare ${detailCourse.name.en}'s lap distance, surface and usual conditions. View the official map and nearby tracks.` : `${detailCourse.name.ja}の一周距離・路面・通常の利用条件を確認できます。公式コース図や近くの陸上トラックも探せます。`)
    : detailTrack
    ? (guidance && 'description' in guidance) ? guidance.description : isOda
      ? (locale === 'en' ? 'Oda Field resumes individual use in December 2026 and closes for inspections December 11–17. Check the selected date and compare nearby tracks before your workout.' : '織田フィールド（代々木公園陸上競技場）は2026年12月から一般利用を再開し、12月11〜17日は検査・改修のため休場します。指定日の状況と周辺の代替トラックを確認できます。')
      : (locale === 'en' ? `Check ${detailTrack.name.en}'s confirmed individual-use dates, available periods and how to confirm unpublished schedules. Compare nearby tracks for your chosen date.` : `${detailTrack.name.ja}の個人利用について、確認済みの予定・利用可能時間と、予定が分からない場合の確認方法を案内します。指定日の利用状況や周辺施設も確認できます。`)
    : String(to.meta.description ?? 'いつラン');
  const canonicalPath = detailCourse ? `${locale === 'en' ? '/en' : ''}/courses/${detailCourse.id}` : detailTrack ? `${locale === 'en' ? '/en' : ''}/tracks/${detailTrack.id}` : String(to.meta.canonicalPath ?? (locale === 'en' ? '/en/' : '/'));
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;
  const publicProduction = isPublicProductionRuntime();
  document.title = title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  document.querySelector('meta[name="robots"]')?.setAttribute('content', !publicProduction || to.meta.noindex ? 'noindex,nofollow' : 'index,follow');
  document.querySelector('meta[property="og:title"]')?.setAttribute('content', title);
  document.querySelector('meta[property="og:description"]')?.setAttribute('content', description);
  document.querySelector('meta[property="og:locale"]')?.setAttribute('content', locale === 'en' ? 'en_US' : 'ja_JP');
  document.querySelector('meta[property="og:url"]')?.setAttribute('content', canonicalUrl);
  document.querySelector('meta[property="og:image"]')?.setAttribute('content', SOCIAL_IMAGE);
  document.querySelector('meta[name="twitter:title"]')?.setAttribute('content', title);
  document.querySelector('meta[name="twitter:description"]')?.setAttribute('content', description);
  document.querySelector('meta[name="twitter:image"]')?.setAttribute('content', SOCIAL_IMAGE);
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', canonicalUrl);
  const alternateJa = detailCourse ? `/courses/${detailCourse.id}` : detailTrack ? `/tracks/${detailTrack.id}` : String(to.meta.alternateJa ?? '/');
  const alternateEn = detailCourse ? `/en/courses/${detailCourse.id}` : detailTrack ? `/en/tracks/${detailTrack.id}` : String(to.meta.alternateEn ?? '/en/');
  document.querySelector('link[rel="alternate"][hreflang="ja"]')?.setAttribute('href', `${SITE_ORIGIN}${alternateJa}`);
  document.querySelector('link[rel="alternate"][hreflang="en"]')?.setAttribute('href', `${SITE_ORIGIN}${alternateEn}`);
  document.querySelector('link[rel="alternate"][hreflang="x-default"]')?.setAttribute('href', `${SITE_ORIGIN}${alternateJa}`);
  const structuredData = document.getElementById('track-structured-data') as HTMLScriptElement | null;
  const detailPlace = detailCourse ?? detailTrack;
  if (detailPlace) {
    const script = structuredData ?? Object.assign(document.createElement('script'), { id: 'track-structured-data', type: 'application/ld+json' });
    if (!structuredData) document.head.appendChild(script);
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'SportsActivityLocation',
      name: detailPlace.name[locale],
      description,
      address: detailPlace.location.address,
      geo: { '@type': 'GeoCoordinates', latitude: detailPlace.location.latitude, longitude: detailPlace.location.longitude },
      url: canonicalUrl,
      sameAs: detailPlace.urls.official,
    });
  } else {
    structuredData?.remove();
  }
});

export default router;
