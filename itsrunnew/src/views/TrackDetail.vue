<template>
  <v-container v-if="track" class="track-detail-page">
    <nav class="breadcrumbs" :aria-label="isEnglish ? 'Breadcrumb' : 'パンくずリスト'">
      <CanonicalLink :to="searchPath">{{ isEnglish ? 'Track Finder' : 'トラック検索' }}</CanonicalLink><span aria-hidden="true">/</span><span>{{ localizedName(track) }}</span>
    </nav>

    <header class="detail-hero">
      <div>
        <p class="track-eyebrow">{{ isEnglish ? 'AVAILABILITY & FACILITY' : '利用予定・施設情報' }}</p>
        <h1>{{ localizedName(track) }}</h1>
        <p>{{ track.location.address }}</p>
      </div>
    </header>

    <section v-if="isOda" class="oda-closure" aria-labelledby="oda-closure-heading">
      <v-alert type="warning" variant="tonal" icon="mdi-hammer-wrench">
        <h2 id="oda-closure-heading">{{ isEnglish ? 'December reopening and temporary closure' : '12月の一般利用再開と臨時休場' }}</h2>
        <p>{{ isEnglish ? 'Individual use resumes in December 2026. The track closes again from December 11 through 17 for certification inspections and repairs.' : '2026年12月から一般利用を再開します。公認更新に伴う検査・改修のため、12月11〜17日は休場です。' }}</p>
        <p>{{ isEnglish ? 'Check the selected date and the latest official notice before visiting.' : '訪問前に、利用日の開放時間と最新の公式案内をご確認ください。' }}</p>
        <v-btn variant="outlined" color="deep-orange-darken-3" :href="odaNoticeUrl" target="_blank" rel="noopener" @click="trackDetailEvent('official_site_click', { source: 'closure_notice' })">
          {{ isEnglish ? 'View official closure notice' : '公式の利用停止案内を見る' }}<LinkIcon />
        </v-btn>
      </v-alert>
    </section>

    <main class="detail-layout">
      <section :class="['availability-panel', availabilityClass]">
        <FacilitySchedule ref="facilitySchedule" :track-id="track.id" :english="isEnglish" :selected-date="selectedDate" :selected-availability="availability" :facility-verified-at="latestVerifiedAt" :detail-open="detailOpen" @select="chooseDate($event, 'schedule_list')">
          <template #guidance>
            <section v-if="facilityGuidance" class="facility-guidance" aria-labelledby="facility-guidance-heading">
              <h3 id="facility-guidance-heading">{{ isEnglish ? 'Before you visit' : '利用前の確認事項' }}</h3>
              <p v-for="paragraph in facilityGuidance.paragraphs" :key="paragraph">{{ paragraph }}</p>
              <ul><li v-for="link in facilityGuidance.links" :key="link.url"><a :href="link.url" target="_blank" rel="noopener" @click="trackDetailEvent('official_site_click', { source: 'facility_guidance' })">{{ link.label }}<LinkIcon /></a></li></ul>
              <small>{{ isEnglish ? 'Guidance checked' : '案内の確認日' }}: {{ guidanceVerifiedAt }}</small>
            </section>
          </template>
          <template #date-picker>
            <div class="date-picker">
              <label><span>{{ isEnglish ? 'Choose another date' : '別の日付を選ぶ' }}</span><input :value="selectedDate" type="date" :min="availabilityManifest.startDate" :max="availabilityManifest.endDate" @change="onDateInput" /></label>
            </div>
          </template>
          <template #default>
            <details id="selected-day-details" class="date-panel" :open="detailOpen" @toggle="detailOpen = ($event.target as HTMLDetailsElement).open">
              <summary>{{ detailOpen ? selectedDateLabel : (isEnglish ? 'View times and conditions' : '利用時間・条件を見る') }}</summary>
              <div v-if="detailOpen" :class="['availability-result', availabilityClass]" aria-live="polite">
                <small class="official-information-label availability-source-label">{{ scheduleSupplements.length ? (isEnglish ? 'Official schedule and Instagram' : '公式予定・Instagram補足') : (isEnglish ? 'Official information' : '公式情報') }}</small>
                <h2><v-icon :icon="statusIcon" size="22" /> {{ statusLabel }}</h2>
                <p>{{ statusDescription }}</p>
                <ul v-if="availablePeriods.length"><li v-for="period in availablePeriods" :key="period">{{ period }}</li></ul>
                <p v-if="displayWarnings.length" class="availability-caution">{{ displayWarnings.join(' / ') }}</p>
                <p v-for="source in scheduleSupplements" :key="source.url"><a :href="source.url" target="_blank" rel="noopener">{{ isEnglish ? 'Supplementary schedule (Instagram)' : '補足の利用予定（Instagram）' }}<LinkIcon /></a></p>
                <small>{{ freshnessLabel }}</small>
              </div>
            </details>
          </template>
        </FacilitySchedule>
        <div class="availability-actions">
          <v-btn v-if="availabilityUrl" color="amber-lighten-4" class="schedule-action" variant="flat" prepend-icon="mdi-calendar-check" :href="availabilityUrl" target="_blank" rel="noopener" @click="trackDetailEvent('availability_source_click')">{{ isEnglish ? 'Official schedule / contact information' : '公式の利用予定・問い合わせ先を確認' }}</v-btn>
          <v-btn color="indigo" class="white-text map-nearby-action" variant="flat" prepend-icon="mdi-map-search" :to="nearbySearchPath" @click="trackDetailEvent('view_on_map_click', { source: 'detail_primary_map' })">
            {{ isEnglish ? 'View this track and nearby tracks on map' : 'この施設と周辺を地図で見る' }}
          </v-btn>
        </div>
        <p class="availability-caution">{{ isEnglish ? 'Schedules can change. Check the official information before visiting.' : '予定は変更されることがあります。訪問前に公式情報をご確認ください。' }}</p>
      </section>

      <details :open="!selectedLoading && (availability?.status === 'unavailable' || availability?.status === 'unknown')" :class="['related-section', { 'related-section--urgent': availability?.status === 'unavailable' }]" :data-availability-loaded="dataset.date === selectedDate && dataset.facilities.length > 0">
        <summary><h2>{{ relatedHeading }}</h2></summary>
        <time class="related-date" :datetime="selectedDate">{{ selectedDateLabel }}</time>
        <p class="related-intro">{{ relatedDescription }}</p>
        <CanonicalLink v-for="item in related" :key="item.track.id" class="alternative-link" :to="candidateDetailPath(item.track)" @click="trackRelatedFacility(item.track)">
          <span class="alternative-main">
            <strong>{{ localizedName(item.track) }}</strong>
            <span :class="['availability-badge', `availability--${item.availability.status.replace('_', '-')}`]">
              <v-icon :icon="statusIconFor(item.availability.status)" size="14" />{{ statusLabelFor(item.availability.status) }}
            </span>
          </span>
          <span class="alternative-distance">{{ formatDistance(item.distance) }}</span>
        </CanonicalLink>
        <p class="related-note">{{ isEnglish ? '“Needs confirmation” is not the same as unavailable. Check the official information before visiting.' : '「要確認」は利用不可ではありません。訪問前に公式情報をご確認ください。' }}</p>
        <NearbyCourses :origin="track.location" :english="isEnglish" :date="selectedDate" />
      </details>

      <div class="detail-content">
        <FieldReports
          :key="`${track.id}|${selectedDate}`"
          :track-id="track.id"
          :selected-date="selectedDate"
          :locale="isEnglish ? 'en' : 'ja'"
          @select-today="selectTodayForReports"
        />
        <section class="info-section">
          <h2>{{ isOda ? (isEnglish ? 'Facility and track information' : '施設・トラック情報') : (isEnglish ? 'Track information' : 'トラック情報') }}</h2>
          <dl class="facts">
            <div><dt>{{ isEnglish ? 'Length' : '距離' }}</dt><dd>{{ value(track.track.lengthMeters, 'm') }}</dd></div>
            <div><dt>{{ isEnglish ? 'Lanes' : 'レーン数' }}</dt><dd>{{ value(track.track.lanes) }}</dd></div>
            <div><dt>{{ isEnglish ? 'Surface' : '路面' }}</dt><dd>{{ surfaceLabel }}</dd></div>
            <div><dt>JAAF</dt><dd>{{ certificationLabel }}</dd></div>
            <div><dt>{{ isEnglish ? 'Individual use' : '個人利用' }}</dt><dd>{{ individualUseLabel }}</dd></div>
            <div><dt>{{ isEnglish ? 'Spikes' : 'スパイク' }}</dt><dd>{{ spikesLabel }}</dd></div>
            <div><dt>{{ isEnglish ? 'Fee' : '料金' }}</dt><dd>{{ feeLabel }}</dd></div>
            <div><dt>{{ isEnglish ? 'Facility info checked' : '施設情報の確認日' }}</dt><dd>{{ latestVerifiedAt }}</dd></div>
          </dl>
          <p v-if="track.individualUse.note" class="track-note">{{ track.individualUse.note }}</p>
        </section>

        <section class="info-section pace-discovery" aria-labelledby="training-pace-heading">
          <h2 id="training-pace-heading">{{ isEnglish ? 'Plan your training pace' : '練習のペースを確認する' }}</h2>
          <p>{{ isEnglish ? 'Use a marathon goal or pace per km to check times for 300 m, 400 m, 1 km and longer runs.' : 'マラソンの目標タイムや1kmペースから、300m・400m・1kmなどの練習での所要時間を確認できます。' }}</p>
          <router-link class="pace-discovery-link" :to="`${isEnglish ? '/en' : ''}/pace/marathon#pace-detail`">{{ isEnglish ? 'Check the marathon pace table' : 'マラソンペース表で確認する' }}<LinkIcon kind="next" /></router-link>
        </section>

        <template v-if="isOda">
          <section class="info-section oda-facility-section">
            <h2>{{ $t('oda.info_title') }}</h2>
            <p class="oda-official-name">{{ $t('oda.official_name') }}</p>
            <div class="oda-map-wrap">
              <iframe src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3241.4061911644067!2d139.69173161501527!3d35.66699913836023!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x60188cad8ba1d227%3A0x8b5756b02932d0b1!2z5Luj44CF5pyo5YWs5ZySIOmZuOS4iuertuaKgOWgtA!5e0!3m2!1sja!2sjp!4v1526609293873" :title="isEnglish ? 'Oda Field map' : '織田フィールドの地図'" loading="lazy" allowfullscreen></iframe>
            </div>
            <h3>{{ $t('oda.access_title') }}</h3>
            <p>{{ $t('oda.access_1') }}</p>
            <p>{{ $t('oda.access_2') }}</p>
            <h3>{{ $t('oda.contact') }}</h3>
            <p>{{ $t('oda.contact_1') }}</p>
            <p>{{ $t('oda.tel') }}</p>
          </section>

          <section class="info-section oda-opinions-section">
            <h2>{{ isEnglish ? 'Runner perspective before the construction' : '平常時の使用感（工事前）' }}</h2>
            <p class="experience-note">{{ isEnglish ? 'The following is a first-hand impression written about normal operation before the current construction. It does not describe current availability.' : '以下は、現在の工事に入る前の平常利用時に書かれた体験談です。現在の開放状況を示すものではありません。' }}</p>
            <p v-for="index in opinionIndexes" :key="index">{{ $t(`oda.opinion_${index}`) }}</p>
          </section>
        </template>

        <template v-if="legacyGuide">
          <section class="info-section oda-facility-section legacy-facility-section">
            <h2>{{ isEnglish ? 'Facility and access' : '施設・アクセス' }}</h2>
            <p class="oda-official-name">{{ legacyText('official_name') }}</p>
            <div class="oda-map-wrap">
              <iframe :src="legacyGuide.mapUrl" :title="`${localizedName(track)} ${isEnglish ? 'map' : 'の地図'}`" loading="lazy" allowfullscreen></iframe>
            </div>
            <h3>{{ legacyText('access_title') }}</h3>
            <p>{{ legacyText('access_1') }}</p>
            <template v-if="legacyGuide.localeKey !== 'todoroki'">
              <h3>{{ legacyText('contact') }}</h3>
              <p>{{ legacyText('contact_1') }}</p>
              <p>{{ legacyText('tel') }}</p>
            </template>
          </section>
          <section v-if="legacyOpinionIndexes.length" class="info-section legacy-opinions-section">
            <h2>{{ isEnglish ? 'Past runner impressions' : '過去の使用感' }}</h2>
            <p class="experience-note">{{ isEnglish ? 'These impressions were written for the former facility page. They do not describe current availability or conditions; check the latest official information before visiting.' : '以下は旧施設ページに掲載していた体験談です。現在の利用状況や設備・混雑を示すものではありません。訪問前に最新の公式情報をご確認ください。' }}</p>
            <p v-for="index in legacyOpinionIndexes" :key="index">{{ legacyText(`opinion_${index}`) }}</p>
          </section>
        </template>

        <section class="source-section">
          <h2>{{ isEnglish ? 'Official site and directions' : '公式サイト・経路' }}</h2>
          <p>{{ isEnglish ? 'Check the facility rules and directions before visiting.' : '施設の利用条件や行き方を確認できます。' }}</p>
          <div class="primary-actions">
            <v-btn color="indigo" variant="flat" class="white-text" :href="track.urls.official" target="_blank" rel="noopener" @click="trackDetailEvent('official_site_click')">{{ isEnglish ? 'Official site' : '公式サイト' }}<LinkIcon /></v-btn>
            <v-btn color="teal-darken-2" variant="outlined" class="directions-action" prepend-icon="mdi-directions" :href="directionsUrl(track)" target="_blank" rel="noopener" @click="trackDetailEvent('directions_click')">{{ isEnglish ? 'Directions' : '経路を見る' }}</v-btn>
          </div>
        </section>
      </div>
    </main>
  </v-container>
</template>

<script setup lang="ts">
import LinkIcon from '../components/LinkIcon.vue';
import { computed, nextTick, onScopeDispose, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import legacyFacilityGuides from '../data/legacy-facility-guides.json';
import guidance from '../data/facility-guidance.json';
import NearbyCourses from '../components/NearbyCourses.vue';
import FieldReports from '../components/FieldReports.vue';
import FacilitySchedule from '../components/FacilitySchedule.vue';
import CanonicalLink from '../components/CanonicalLink.vue';
import { availabilityDataset, availabilityForTrack, localDateKey, type AvailabilityDataset, type AvailabilityStatus } from '../model/availability';
import { availabilitySourceTimestamp, mergedAvailablePeriods, visitorConditions, scheduleWarnings } from '../model/facility-schedule';
import { availabilityActionUrl } from '../model/availability-link';
import { availabilityManifest, availabilityManifestStatus, loadAvailabilityDate, loadAvailabilityManifest, normalizeSelectedDate } from '../model/availability-range';
import { rankTrackAlternatives } from '../model/track-alternatives';
import { ODA_TRACK_ID, directionsUrl, distanceKm, trackById, trackDetailPath, tracks, type TrackFacility } from '../model/tracks';
import { trackProductEvent, type ProductEventName, type ProductEventParameters } from '../services/analytics';

const route = useRoute();
const router = useRouter();
const { locale, t } = useI18n();
const isEnglish = computed(() => locale.value === 'en');
const track = computed(() => trackById(route.params.trackId));
const guidanceEntry = computed(() => guidance[track.value?.id as keyof typeof guidance]);
const facilityGuidance = computed(() => guidanceEntry.value?.[isEnglish.value ? 'en' : 'ja']);
const guidanceVerifiedAt = computed(() => guidanceEntry.value?.verifiedAt);
const isOda = computed(() => track.value?.id === ODA_TRACK_ID);
const legacyGuide = computed(() => legacyFacilityGuides[track.value?.id as keyof typeof legacyFacilityGuides]);
const legacyText = (key: string) => t(`${legacyGuide.value?.localeKey}.${key}`);
const legacyOpinionIndexes = computed(() => legacyGuide.value?.localeKey === 'yume' ? [1, 2, 3] : legacyGuide.value?.localeKey === 'todoroki' ? [1, 2] : []);
const today = localDateKey();
const facilitySchedule = ref<InstanceType<typeof FacilitySchedule> | null>(null);
let selectionSequence = 0;
onScopeDispose(() => { selectionSequence++; });
watch(() => track.value?.id, () => { selectionSequence++; }, { flush: 'sync' });
const detailOpen = ref(route.query.date != null);
const selectedDate = ref(normalizeSelectedDate(route.query.date, today));
const selectedLoading = ref(true);
const dataset = ref<AvailabilityDataset>(availabilityDataset);
const mapSectionHash = '#track-map-section';
const opinionIndexes = computed(() => [1, 2, 3, 4].filter(index => String(t(`oda.opinion_${index}`)).trim()));
function trackFinderRoute(query: Record<string, string | undefined>, hash?: string) {
  return {
    path: isEnglish.value ? '/en/' : '/',
    query,
    ...(hash ? { hash } : {}),
  };
}
const searchPath = computed(() => trackFinderRoute({ date: route.query.date == null ? undefined : selectedDate.value }));
const nearbySearchPath = computed(() => trackFinderRoute({
  date: selectedDate.value,
  track: track.value?.id,
  lat: track.value?.location.latitude.toFixed(4),
  lng: track.value?.location.longitude.toFixed(4),
}, mapSectionHash));
const availability = computed(() => track.value ? availabilityForTrack(track.value.id, selectedDate.value, new Date(), dataset.value) : null);
const related = computed(() => !track.value ? [] : rankTrackAlternatives(tracks
  .filter(item => item.id !== track.value?.id)
  .map(item => ({
    track: item,
    distance: distanceKm(track.value!.location, item.location),
    availability: availabilityForTrack(item.id, selectedDate.value, new Date(), dataset.value),
  }))));
let lastDetailView = '';
let loadSequence = 0;

watch([() => route.query.date, () => availabilityManifest.generatedAt, availabilityManifestStatus], async ([value]) => {
  const sequence = ++loadSequence;
  selectedLoading.value = true;
  selectedDate.value = normalizeSelectedDate(value, today);
  const date = selectedDate.value;
  try {
    const loaded = await loadAvailabilityDate(date);
    if (sequence === loadSequence) dataset.value = loaded;
  } catch {
    if (sequence === loadSequence) dataset.value = availabilityDataset;
  } finally {
    if (sequence === loadSequence) selectedLoading.value = false;
  }
}, { immediate: true });
watch([() => track.value?.id, selectedDate, () => dataset.value.date, () => availability.value?.status], ([trackId, date, datasetDate, status]) => {
  if (!trackId || !status || datasetDate !== date) return;
  const key = `${trackId}|${date}`;
  if (key === lastDetailView) return;
  lastDetailView = key;
  trackDetailEvent('facility_detail_view', { availability_status: status });
}, { immediate: true });

function localizedName(item: TrackFacility) { return isEnglish.value ? item.name.en : item.name.ja; }
function candidateDetailPath(item: TrackFacility) { return { path: trackDetailPath(item, locale.value), query: { date: route.query.date == null ? undefined : selectedDate.value } }; }
function formatDistance(distance: number) { return distance < 1 ? `${Math.round(distance * 1000)} m` : `${distance.toFixed(1)} km`; }
function statusIconFor(status: AvailabilityStatus) { return ({ available: 'mdi-check-circle', partially_available: 'mdi-clock-outline', unknown: 'mdi-help-circle-outline', unavailable: 'mdi-close-circle' })[status]; }
function statusLabelFor(status: AvailabilityStatus) {
  const labels: Record<AvailabilityStatus, [string, string]> = {
    available: ['利用可能', 'Available'],
    partially_available: ['一部利用可能', 'Partly available'],
    unknown: ['要確認', 'Needs confirmation'],
    unavailable: ['利用不可', 'Unavailable'],
  };
  return labels[status][isEnglish.value ? 1 : 0];
}
async function chooseDate(date: string, source = 'native_date_input') {
  const selection = ++selectionSequence;
  detailOpen.value = true;
  trackDetailEvent('date_select', { source, selected_date: date });
  await router.replace({ query: { ...route.query, date }, hash: '' });
  // Field reports have their own today action; keep that report in view.
  if (source === 'today') return;
  // Date-cache expiry can start a background manifest refresh. Wait for that
  // generation and the resulting range layout before scrolling to the detail.
  try {
    await loadAvailabilityDate(selectedDate.value);
    if (availabilityManifestStatus.value === 'loading') await loadAvailabilityManifest();
    const loaded = await loadAvailabilityDate(selectedDate.value);
    if (selection === selectionSequence) dataset.value = loaded;
  } catch { /* The existing availability watcher renders the safe unknown state. */ }
  await nextTick();
  await facilitySchedule.value?.whenReady();
  await nextTick();
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  if (selection !== selectionSequence || !detailOpen.value) return;
  const detail = document.getElementById('selected-day-details');
  detail?.scrollIntoView({ block: 'start' });
  detail?.querySelector('summary')?.focus({ preventScroll: true });
}

function onDateInput(event: Event) { chooseDate((event.target as HTMLInputElement).value); }
function selectTodayForReports(date: string) { chooseDate(date || localDateKey(), 'today'); }
function trackDetailEvent(name: ProductEventName, parameters: ProductEventParameters = {}) {
  trackProductEvent(name, {
    locale: isEnglish.value ? 'en' : 'ja',
    selected_date: selectedDate.value,
    track_id: track.value?.id,
    ...parameters,
  });
}
function trackRelatedFacility(item: TrackFacility) {
  trackProductEvent('facility_select', {
    locale: isEnglish.value ? 'en' : 'ja',
    selected_date: selectedDate.value,
    track_id: item.id,
    source: 'related_facility',
  });
}
function value(input: number | null, suffix = '') { return input == null ? (isEnglish.value ? 'Not confirmed' : '未確認') : `${input}${suffix}`; }
const selectedDateLabel = computed(() => new Intl.DateTimeFormat(isEnglish.value ? 'en-US' : 'ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }).format(new Date(`${selectedDate.value}T12:00:00+09:00`)));
const availabilityClass = computed(() => `availability--${availability.value?.status.replace('_', '-') ?? 'unknown'}`);
const statusIcon = computed(() => statusIconFor(availability.value?.status ?? 'unknown'));
const statusLabel = computed(() => statusLabelFor(availability.value?.status ?? 'unknown'));
const scheduleSupplements = computed(() => {
  if (!availability.value || availability.value.status === 'unknown') return [];
  const { supplement, additionalSupplements } = availability.value.source;
  return supplement ? [supplement, ...(additionalSupplements ?? [])] : [];
});
const statusDescription = computed(() => {
  if (!availability.value || availability.value.status === 'unknown') return isEnglish.value ? 'The selected date cannot be confirmed online. Check the official source.' : '選択日の状況をWebだけでは確定できません。公式情報をご確認ください。';
  if (scheduleSupplements.value.length) return isEnglish.value ? 'The periods below include information from reviewed Instagram posts. Check the official source before visiting.' : 'Instagramの投稿で確認した開放枠を含みます。利用前に公式情報をご確認ください。';
  if (availability.value.status === 'partially_available') return isEnglish.value ? 'Only the periods below are confirmed.' : '下記の時間帯のみ利用可能と確認できています。';
  if (availability.value.status === 'unavailable' && track.value?.individualUse.status === 'unavailable') return isEnglish.value ? 'Official facility rules do not accept individual use.' : '公式の施設規則で個人利用を受け付けていません。';
  if (availability.value.status === 'unavailable') return isEnglish.value ? 'An official closure or unavailable notice applies.' : '公式情報で休場・利用休止を確認しています。';
  return isEnglish.value ? 'Official information confirms an individual-use period.' : '公式情報から個人利用枠を確認できています。';
});
const displayWarnings = computed(() => scheduleWarnings(availability.value, isEnglish.value));
const availablePeriods = computed(() => (availability.value ? mergedAvailablePeriods(availability.value) : []).map(period => [period.from && period.to ? `${period.from}〜${period.to}` : (isEnglish.value ? 'During opening hours' : '開場時間内'), period.scope === 'jogging_course_only' ? (isEnglish.value ? 'Jogging course only' : 'ジョギングコースのみ') : period.scope === 'lane_subset' ? (isEnglish.value ? 'Limited lanes' : '一部レーンのみ') : '', period.eligibility === 'local_resident_worker_student' ? (isEnglish.value ? 'Local residents, workers or students only' : '在住・在勤・在学者対象') : '', ...visitorConditions(period.conditions, isEnglish.value)].filter(Boolean).join(' / ')) ?? []);
const relatedHeading = computed(() => availability.value?.status === 'unavailable'
  ? (isEnglish.value ? 'Nearby alternatives for this date' : 'この日の代替候補')
  : availability.value?.status === 'unknown'
    ? (isEnglish.value ? 'Nearby options while availability is unconfirmed' : '利用可否が不明な日の近隣候補')
    : (isEnglish.value ? 'Compare nearby tracks' : '近隣施設を比較する'));
const relatedDescription = computed(() => availability.value?.status === 'unavailable'
  ? (isEnglish.value ? 'This facility is unavailable on the selected date. Alternatives are ranked using both availability and distance.' : 'この競技場は選択日に利用できません。利用状況と距離を組み合わせ、役に立つ順に候補を表示しています。')
  : availability.value?.status === 'unknown'
    ? (isEnglish.value ? 'This facility’s availability is unconfirmed, not unavailable. Confirmed use is prioritized alongside distance; check each candidate’s status.' : 'この施設は利用可否が不明で、利用不可ではありません。近隣で利用枠を確認できる施設を優先しています。各候補の状態をご確認ください。')
    : (isEnglish.value ? 'Compare nearby facilities ranked using both availability and distance for the selected date.' : '選択日の利用状況と距離を組み合わせ、周辺施設を役に立つ順に表示しています。'));
const freshnessLabel = computed(() => {
  const timestamp = availabilitySourceTimestamp(availability.value);
  if (!timestamp) return '';
  return `${isEnglish.value ? 'Source fetched / attempted (JST)' : '情報源の最終取得・取得試行（日本時間）'}: ${new Intl.DateTimeFormat(isEnglish.value ? 'en-US' : 'ja-JP', { timeZone: 'Asia/Tokyo', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(timestamp))}`;
});
const surfaceLabel = computed(() => {
  const labels: Record<string, [string, string]> = { 'all-weather': ['全天候', 'All-weather'], dirt: ['土', 'Dirt'], clay: ['クレー', 'Clay'] };
  return labels[track.value?.track.surface ?? '']?.[isEnglish.value ? 1 : 0] ?? (isEnglish.value ? 'Not confirmed' : '未確認');
});
const certificationLabel = computed(() => track.value?.certification.jaafCertified === true ? `${track.value.certification.jaafClass}${isEnglish.value ? ' class' : '種公認'}` : track.value?.certification.jaafCertified === false ? (isEnglish.value ? 'Not certified' : '非公認') : (isEnglish.value ? 'Not confirmed' : '未確認'));
const individualUseLabel = computed(() => {
  if (track.value?.individualUse.status === 'available') return isEnglish.value ? 'Individual use offered; check dated schedule' : '個人利用制度あり（日別予定を確認）';
  if (track.value?.individualUse.status === 'unavailable') return isEnglish.value ? 'Not available' : '利用不可';
  if (track.value?.individualUse.status === 'temporarily-unavailable') return isEnglish.value ? 'Temporarily closed' : '一時休止中';
  return isEnglish.value ? 'Needs confirmation' : '要確認';
});
const spikesLabel = computed(() => track.value?.individualUse.spikesAllowed === true ? (isEnglish.value ? 'Allowed' : '利用可') : track.value?.individualUse.spikesAllowed === false ? (isEnglish.value ? 'Not allowed' : '利用不可') : (isEnglish.value ? 'Not confirmed' : '未確認'));
const feeLabel = computed(() => track.value?.individualUse.feeYen == null ? (isEnglish.value ? 'Check official site' : '公式サイトで確認') : track.value.individualUse.feeYen === 0 ? (isEnglish.value ? 'Free' : '無料') : `¥${track.value.individualUse.feeYen.toLocaleString()}${track.value.individualUse.feeUnit ? ` / ${track.value.individualUse.feeUnit}` : ''}`);
const latestVerifiedAt = computed(() => track.value ? track.value.sources.map(source => source.verifiedAt).sort().at(-1) ?? '—' : '—');
const availabilityUrl = computed(() => track.value ? availabilityActionUrl(track.value, availability.value) : '');
const odaNoticeUrl = computed(() => track.value?.urls.schedule ?? track.value?.urls.official ?? '');
</script>

<style scoped>
.facility-guidance { margin: 12px 0; padding: 12px; border-left: 3px solid #607d8b; background: #f6f8fa; font-size: 13px; }
.facility-guidance h3 { font-size: 16px; margin-bottom: 8px; }
.facility-guidance p { margin: 6px 0; }
.facility-guidance ul { padding-left: 20px; }
.facility-guidance a { display: inline-flex; align-items: center; min-height: 44px; color: #283593; }
.facility-guidance small { color: #45505d; }

.track-detail-page { max-width: 1080px; padding-block: 24px 56px; }
.pace-discovery { background: #f4f6fc; }
.pace-discovery-link { display: inline-flex; align-items: center; gap: 12px; min-height: 44px; color: #304397; font-weight: 700; }
.pace-discovery-link:focus-visible { outline: 3px solid #5576d8; outline-offset: 3px; }
.breadcrumbs { display: flex; gap: 8px; margin-bottom: 12px; color: #666; font-size: 13px; }
.detail-hero { padding: 20px 24px; color: white; background: linear-gradient(135deg,#283593,#00897b); border-radius: 12px; }
.detail-hero h1 { margin: 3px 0 8px; font-size: clamp(27px,5vw,40px); }
.detail-hero p { margin: 0; }
.track-eyebrow { font-size: 12px; font-weight: 800; letter-spacing: .08em; }
.oda-closure { margin-top: 16px; }
.oda-closure .v-alert { padding: 18px; color: #6d3e00!important; }
.oda-closure .v-alert :deep(.v-alert__content), .oda-closure .v-alert :deep(.v-alert-title) { color: #6d3e00!important; }
.oda-closure h2 { margin: 0 0 8px; font-size: 22px; }
.oda-closure p { margin: 0 0 10px; }
.oda-closure .v-btn { min-height: 44px; }
.detail-layout { display: grid; grid-template-areas: 'availability' 'related' 'content'; grid-template-columns: minmax(0,1fr); margin-top: 14px; }
.availability-panel,.info-section,.source-section,.related-section { padding: 20px; margin-bottom: 16px; border: 1px solid #d9dce8; border-radius: 12px; background: white; }
.availability-panel.availability-panel { grid-area: availability; border-left: 4px solid #283593; background: white; }
.date-panel { scroll-margin-top: 85px; margin-top: 14px; border-top: 1px solid #cbd3dc; }
.date-panel summary { cursor: pointer; min-height: 44px; padding: 12px 0; font-weight: 700; font-size: 14px; }
.date-panel[open] summary { color: #283593; }
.date-picker { display: flex; justify-content: flex-end; margin-top: 12px; }
.date-picker label { display: flex; gap: 8px; align-items: center; color: #46505b; font-size: 13px; }
.date-picker input { min-height: 44px; padding: 5px 9px; border: 1px solid #7c8799; border-radius: 5px; background: white; }
.availability-source-label { display: block; margin-bottom: 4px; color: #4e5668; font-size: 12px; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; }
.availability-result { padding: 12px; margin-top: 12px; border-radius: 8px; }
.availability-result h2 { display: flex; align-items: center; gap: 6px; margin: 5px 0; }
.availability-result p { margin: 4px 0 8px; }
.availability-result ul { margin: 6px 0 8px; padding-left: 22px; }
.availability-result small:last-child { display: block; }
.availability-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.availability-actions .v-btn { min-height: 44px; height: auto!important; padding-block: 8px; white-space: normal; }
.availability-actions :deep(.v-btn__content) { white-space: normal; text-align: center; }
.schedule-action { color: #4e342e!important; border: 1px solid #d99000; }
.availability-caution { margin: 10px 0 0; color: #45505d; font-size: 12px; line-height: 1.5; }
.map-nearby-action { min-width: 220px; }
.detail-content { grid-area: content; }
.availability--available { border-left-color:#00897b; background:#e0f2f1; }
.availability--partially-available { border-left-color:#f9a825; background:#fff8e1; }
.availability--unknown { border-left-color:#78909c; background:#eceff1; }
.availability--unavailable { border-left-color:#c62828; background:#ffebee; }
.facts { margin: 0; }
.facts div { display: grid; grid-template-columns: 130px 1fr; gap: 12px; padding: 9px 0; border-bottom: 1px solid #eceef3; }
.facts dt { color: #666; }
.facts dd { margin: 0; font-weight: 600; }
.track-note { padding: 10px; background: #fff8e1; border-radius: 6px; }
.primary-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.primary-actions .v-btn { min-height: 44px; }
.white-text { color: white!important; }
.directions-action { color: #00695c!important; }
.related-section { grid-area: related; }
.related-section summary { cursor: pointer; min-height: 44px; padding-block: 8px; }
.related-section:not([open]) { padding-block: 4px; }
.related-section summary h2 { display: inline; font-size: 16px; }
.related-date { display: block; margin-bottom: 8px; color: #45505d; font-size: 13px; font-weight: 700; }
.related-section--urgent { border: 2px solid #c62828; background: #fff8f7; box-shadow: 0 4px 16px rgba(120,20,20,.12); }
.related-section h2 { margin: 0 0 8px; font-size: 21px; }
.related-intro { margin: 0 0 10px; color: #555; }
.alternative-link { display: flex; min-height: 64px; align-items: flex-start; justify-content: space-between; gap: 10px; padding: 12px 2px; border-bottom: 1px solid #dfe2eb; text-decoration: none; }
.alternative-main { display: flex; min-width: 0; align-items: flex-start; flex-direction: column; gap: 6px; }
.alternative-main strong { color: #283593; line-height: 1.35; }
.availability-badge { display: inline-flex; align-items: center; gap: 4px; padding: 3px 7px; border-radius: 999px; font-size: 12px; font-weight: 800; white-space: nowrap; }
.availability-badge.availability--available { color: #00695c; background: #e0f2f1; }
.availability-badge.availability--partially-available { color: #7a4d00; background: #fff3cd; }
.availability-badge.availability--unknown { color: #455a64; background: #eceff1; }
.availability-badge.availability--unavailable { color: #8e1717; background: #ffebee; }
.alternative-distance { color: #555; white-space: nowrap; }
.related-note { margin: 10px 0 0; color: #666; font-size: 12px; line-height: 1.5; }
.oda-official-name { margin: 0 0 12px; font-weight: 700; }
.oda-map-wrap { position: relative; width: 100%; max-width: 800px; padding-top: min(75%,600px); margin: 0 auto 18px; overflow: hidden; border-radius: 8px; }
.oda-map-wrap iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
.oda-facility-section h3 { margin: 14px 0 4px; font-size: 17px; }
.oda-facility-section h3 + p { margin: 0 0 5px; }
.oda-opinions-section p,.legacy-opinions-section p { margin: 0 0 12px; }
.oda-opinions-section .experience-note,.legacy-opinions-section .experience-note { padding: 10px 12px; color: #5d4037; background: #fff8e1; border-radius: 6px; }
@media(max-width:700px) {
  .track-detail-page { padding: 12px 10px 40px; }
  .detail-hero { padding: 12px 16px; }
  .detail-hero h1 { font-size: 26px; margin-bottom: 4px; }
  .detail-hero p { font-size: 12px; }
  .track-eyebrow { display: none; }
  .detail-layout { grid-template-areas: 'availability' 'related' 'content'; grid-template-columns: 1fr; }
  .availability-panel,.related-section { padding: 12px; }
  .availability-actions { flex-direction: column; }
  .availability-actions .v-btn { width: 100%; }
  .facts div { grid-template-columns: 110px 1fr; }
  .oda-map-wrap { padding-top: 90%; }
}
</style>
