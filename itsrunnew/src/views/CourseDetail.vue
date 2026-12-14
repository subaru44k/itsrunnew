<template>
  <v-container v-if="course" class="course-detail-page">
    <nav class="breadcrumbs" :aria-label="english ? 'Breadcrumb' : 'パンくずリスト'">
      <CanonicalLink :to="searchPath">{{ english ? 'Find a training place' : '練習場所を探す' }}</CanonicalLink><span aria-hidden="true">/</span><span>{{ course.name[language] }}</span>
    </nav>
    <header class="course-hero">
      <p class="course-type">{{ english ? 'Running course' : 'ランニングコース' }}</p>
      <h1>{{ course.name[language] }}</h1>
      <p>{{ course.location.address }}</p>
    </header>
    <div class="course-layout">
      <div class="course-primary">
        <section class="decision-card" :aria-label="english ? 'Course overview' : 'コースの概要'">
          <p>{{ english ? 'One lap' : '1周の距離' }}</p>
          <h2>{{ courseDistance(course, language) }}</h2>
          <CourseStatus on-dark :course-id="course.id" :date="selectedDate" :english="english" />
          <div class="decision-actions">
            <v-btn variant="flat" :href="course.urls.map" target="_blank" rel="noopener" @click="outbound('official_site_click', 'course_map')">{{ english ? 'Official course map' : '公式のコース図' }}<LinkIcon /></v-btn>
            <v-btn variant="flat" :href="directionsUrl(course)" target="_blank" rel="noopener" @click="outbound('directions_click', 'course_detail')">{{ english ? 'Directions to park' : '公園への経路' }}<LinkIcon /></v-btn>
          </div>
        </section>
        <section class="course-panel course-access">
          <h2>{{ english ? 'Find the entrance' : 'コースへのアクセス' }}</h2>
          <p>{{ english ? 'Directions lead to the park. Check the official course map for where to start.' : '経路は公園までの案内です。走り始める場所は公式のコース図で確認できます。' }}</p>
          <div class="course-actions">
            <a :href="course.urls.official" target="_blank" rel="noopener" @click="outbound('official_site_click', 'course_notices')">{{ english ? 'Official information' : '公式のお知らせ・利用案内' }}<LinkIcon /></a>
            <CanonicalLink :to="mapPath">{{ english ? 'Compare nearby places on map' : '周辺の練習場所を地図で比較する' }}</CanonicalLink>
          </div>
        </section>
      </div>

      <div class="course-secondary">
        <section class="course-panel" aria-labelledby="course-facts-heading">
          <h2 id="course-facts-heading">{{ english ? 'Course information' : 'コース情報' }}</h2>
          <CourseFacts :course="course" :english="english" :show-distance="false" />
        </section>
        <section class="course-panel" aria-labelledby="nearby-tracks-heading">
          <h2 id="nearby-tracks-heading">{{ english ? 'Nearby tracks' : '近くの陸上トラック' }}</h2>
          <CanonicalLink v-for="item in nearbyTracks" :key="item.track.id" class="nearby-track" :to="{ path: placePath(item.track, language), query: { date: route.query.date } }" @click="trackProductEvent('facility_select', { track_id: item.track.id, place_kind: 'track', source: 'course_detail', locale: language })">
            <span><strong>{{ item.track.name[language] }}</strong><small>{{ english ? 'View individual-use schedule' : '個人利用の予定を見る' }}</small></span><small>{{ item.distance.toFixed(1) }} km {{ english ? '(straight line)' : '（直線距離）' }}</small>
          </CanonicalLink>
          <NearbyCourses :origin="course.location" :exclude-id="course.id" :english="english" :date="selectedDate" />
        </section>
        <details class="course-panel course-sources"><summary>{{ english ? 'Sources and checked dates' : '出典・確認日' }}</summary><ul><li v-for="source in course.sources" :key="source.url"><a :href="source.url" target="_blank" rel="noopener">{{ source.label[language] }}<LinkIcon /></a> <small>{{ source.verifiedAt }}</small></li></ul></details>
      </div>
    </div>
  </v-container>
</template>
<script setup lang="ts">
import LinkIcon from '../components/LinkIcon.vue';
import { computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import CanonicalLink from '../components/CanonicalLink.vue';
import CourseFacts from '../components/CourseFacts.vue';
import CourseStatus from '../components/CourseStatus.vue';
import NearbyCourses from '../components/NearbyCourses.vue';
import { courseById, courseDistance, placePath } from '../model/running-courses';
import { localDateKey } from '../model/availability';
import { reviewedClosureFor } from '../model/reviewed-closures';
import { directionsUrl, distanceKm, tracks } from '../model/tracks';
import { trackProductEvent } from '../services/analytics';
const route = useRoute();
const { locale } = useI18n();
const english = computed(() => locale.value === 'en');
const language = computed(() => english.value ? 'en' : 'ja');
const selectedDate = computed(() => typeof route.query.date === 'string' ? route.query.date : undefined);
const course = computed(() => courseById(route.params.courseId));
const searchPath = computed(() => ({ path: english.value ? '/en/' : '/', query: { date: route.query.date, kind: 'course', lat: route.query.lat, lng: route.query.lng } }));
const mapPath = computed(() => ({ path: english.value ? '/en/' : '/', query: { date: route.query.date, track: course.value?.id, lat: course.value?.location.latitude.toFixed(5), lng: course.value?.location.longitude.toFixed(5) }, hash: '#track-map-section' }));
const nearbyTracks = computed(() => !course.value ? [] : tracks.filter(track => !reviewedClosureFor(track.id, selectedDate.value ?? localDateKey())).map(track => ({ track, distance: distanceKm(course.value!.location, track.location) })).sort((a, b) => a.distance - b.distance || a.track.id.localeCompare(b.track.id)).slice(0, 3));
watch(() => course.value?.id, id => { if (id) trackProductEvent('facility_detail_view', { course_id: id, place_kind: 'course', locale: language.value }); }, { immediate: true });
function outbound(name: 'official_site_click' | 'directions_click', source: string) { trackProductEvent(name, { course_id: course.value?.id, place_kind: 'course', source, locale: language.value }); }
</script>
<style scoped>
.course-detail-page { padding-block: 20px 48px; }
.breadcrumbs { display: flex; flex-wrap: wrap; gap: 6px; color: var(--run-muted); font-size: 13px; margin-bottom: 16px; }
.course-hero { margin-bottom: 17px; }
.course-hero h1 { margin: 4px 0 8px; font-size: clamp(25px, 4.4vw, 42px); font-weight: 650; line-height: 1.25; }
.course-hero p { margin: 0; color: var(--run-muted); }
.course-hero .course-type { color: var(--run-blue); font-weight: 600; font-size: 13px; }
.course-layout,.course-primary,.course-secondary { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; align-content: start; min-width: 0; }
.course-panel { padding: clamp(14px, 2.15vw, 21px); border: 1px solid var(--run-line); border-radius: 15px; background: white; }
.course-panel h2 { font-size: 20px; font-weight: 600; }
.course-access p { margin: 6px 0 2px; color: var(--run-muted); }
.course-actions { display: flex; flex-wrap: wrap; gap: 0 12px; }
.course-actions a { display: inline-flex; align-items: center; min-height: 44px; color: var(--run-blue); text-decoration: underline; }
.nearby-track { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 10px 0; border-bottom: 1px solid var(--run-line); }
.nearby-track strong { color: var(--run-ink); font-weight: 600; }
.nearby-track small { display: block; color: var(--run-muted); margin-top: 3px; }
.nearby-track > small { flex-shrink: 0; }
.course-sources summary { cursor: pointer; font-weight: 600; }
.course-sources ul { padding-left: 20px; margin-top: 12px; }
.course-sources li { margin: 8px 0; }
.course-sources a { overflow-wrap: anywhere; }
@media (min-width: 1000px) {
  .course-layout { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; }
}
@media (max-width: 699px) { .course-detail-page { padding: 14px 12px 34px; } }
</style>
