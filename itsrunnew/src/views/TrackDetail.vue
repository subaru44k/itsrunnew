<template>
  <v-container v-if="track" class="track-detail-page">
    <nav class="breadcrumbs" :aria-label="isEnglish ? 'Breadcrumb' : 'パンくずリスト'">
      <CanonicalLink :to="searchPath">{{ isEnglish ? 'Track Finder' : 'トラック検索' }}</CanonicalLink><span aria-hidden="true">/</span><span>{{ localizedName(track) }}</span>
    </nav>

    <header class="detail-hero">
      <p class="track-eyebrow">{{ isEnglish ? 'Athletic track' : isOda ? '代々木公園陸上競技場' : '陸上競技場' }}</p>
      <h1>{{ isOda ? $t('oda.heading') : localizedName(track) }}</h1>
      <p>{{ track.location.address }}<template v-if="track.track.lengthMeters"> · {{ track.track.lengthMeters }} m</template><template v-if="track.track.lanes"> · {{ track.track.lanes }}{{ isEnglish ? ' lanes' : 'レーン' }}</template></p>
    </header>

    <div class="detail-layout">
      <div class="detail-primary">
        <section :class="['decision-card', { 'oda-closure': odaClosure, 'today-use': selectedDate === today }]" :aria-busy="selectedLoading" aria-live="polite">
          <p class="decision-date"><span v-if="selectedDate === today">{{ isEnglish ? 'Today' : '本日' }} · </span><time :datetime="selectedDate">{{ selectedDateLabel }}</time></p>
          <span v-if="!selectedLoading" :class="['decision-status', availabilityClass]"><v-icon :icon="statusIcon" size="16" aria-hidden="true" />{{ odaClosure || plannedClosure ? (isEnglish ? 'Closed' : '休場') : statusLabel }}</span>
          <div>
            <h2 v-if="decisionTitle" :class="{ 'hours-heading': decisionSlots.length }">{{ decisionTitle }}</h2>
            <ul v-if="decisionSlots.length" class="decision-slots">
              <li v-for="(slot, index) in decisionSlots" :key="index" :class="{ ended: slot.ended }">
                <span v-if="slot.label">{{ slot.label }}</span>
                <strong>{{ slot.time }}</strong>
                <span v-if="slot.ended">{{ isEnglish ? 'Ended' : '終了' }}</span>
              </li>
            </ul>
            <p v-if="decisionNote">{{ decisionNote }}</p>
          </div>
          <div v-if="!selectedLoading" class="decision-actions">
            <v-btn v-if="odaClosure || plannedClosure" variant="flat" :href="plannedClosure?.url ?? track.urls.schedule ?? track.urls.official" target="_blank" rel="noopener" @click="trackDetailEvent('official_site_click', { source: 'closure_notice' })">
              {{ isEnglish ? 'Official closure notice' : '公式の休場案内' }}<LinkIcon />
            </v-btn>
            <v-btn v-else-if="hasUse && !useEnded" variant="flat" :href="directionsUrl(track)" target="_blank" rel="noopener" @click="trackDetailEvent('directions_click', { source: 'selected_date' })">
              {{ isEnglish ? 'Directions' : '経路を見る' }}<LinkIcon />
            </v-btn>
            <v-btn v-else variant="flat" :href="availabilityUrl || track.urls.official" target="_blank" rel="noopener" @click="trackDetailEvent('availability_source_click', { source: 'selected_date' })">
              {{ isEnglish ? 'Check official information' : '公式情報を確認する' }}<LinkIcon />
            </v-btn>
            <a v-if="!hasUse || useEnded" href="#nearby-facilities" @click.prevent="showNearby">
              {{ isEnglish ? 'See nearby options' : '近くの候補を見る' }}
            </a>
            <a v-else href="#selected-day-details" @click.prevent="showSelectedDetails">
              {{ isEnglish ? 'See use conditions' : '利用条件を見る' }}
            </a>
          </div>
        </section>
        <section :class="['availability-panel', availabilityClass]">
          <FacilitySchedule ref="facilitySchedule" :opening-heading="isOda ? $t('oda.schedule_heading') : undefined" :track-id="track.id" :english="isEnglish" :general-opening="hasGeneralOpening(track)" :selected-date="selectedDate" :selected-availability="availability" :facility-verified-at="latestVerifiedAt" :detail-open="detailOpen" @select="chooseDate($event, 'schedule_list')">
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
          <section v-if="isOda" class="oda-rules">
            <h2>{{ $t('oda.rules_heading') }}</h2>
            <dl>
              <dt>{{ $t('oda.regular_days') }}</dt><dd>09:00–21:00</dd>
              <dt>{{ $t('oda.evenings') }}</dt><dd>18:00–21:00</dd>
            </dl>
            <p>{{ $t('oda.other_hours') }}</p>
            <p>{{ $t('oda.rule_note') }}</p>
          </section>
          <div v-if="availabilityUrl" class="availability-actions">
            <a :href="availabilityUrl" target="_blank" rel="noopener" @click="trackDetailEvent('availability_source_click')">{{ isEnglish ? 'Official schedule / contact information' : '公式の利用予定・問い合わせ先を確認' }}<LinkIcon /></a>
          </div>
        </section>
      </div>

      <aside class="detail-sidebar">
        <details id="nearby-facilities" ref="nearbyElement" :open="!selectedLoading && (availability?.status === 'unavailable' || availability?.status === 'unknown')" :class="['related-section', { 'related-section--urgent': availability?.status === 'unavailable' }]" :data-availability-loaded="dataset.date === selectedDate && dataset.facilities.length > 0">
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

          <NearbyCourses :origin="track.location" :english="isEnglish" :date="selectedDate" />
        </details>
        <section class="info-section access-section">
          <h2>{{ isEnglish ? 'Access' : 'アクセス' }}</h2>
          <p>{{ track.location.address }}</p>
          <ul v-if="isOda"><li>{{ $t('oda.access_1') }}</li><li>{{ $t('oda.access_2') }}</li></ul>
          <p v-else-if="legacyGuide">{{ legacyText('access_1') }}</p>
          <RouterLink class="map-nearby-action" :to="nearbySearchPath" @click="trackDetailEvent('view_on_map_click', { source: 'detail_primary_map' })">
            {{ isEnglish ? 'View this track and nearby tracks on map' : 'この施設と周辺を地図で見る' }}
          </RouterLink>
          <div class="primary-actions">
            <v-btn variant="outlined" class="directions-action" :href="directionsUrl(track)" target="_blank" rel="noopener" @click="trackDetailEvent('directions_click')">{{ isEnglish ? 'Directions' : '経路を見る' }}<LinkIcon /></v-btn>
            <v-btn variant="text" :href="track.urls.official" target="_blank" rel="noopener" @click="trackDetailEvent('official_site_click')">{{ isEnglish ? 'Official site' : '公式サイト' }}<LinkIcon /></v-btn>
          </div>
        </section>
      </aside>

      <div class="detail-content">
        <FieldReports
          :key="`${track.id}|${selectedDate}`"
          :track-id="track.id"
          :selected-date="selectedDate"
          :locale="isEnglish ? 'en' : 'ja'"
          @select-today="selectTodayForReports"
        />
        <section v-if="facilityGuidance" class="facility-guidance" aria-labelledby="facility-guidance-heading">
          <h3 id="facility-guidance-heading">{{ isEnglish ? 'Before you visit' : '利用前の確認事項' }}</h3>
          <p v-for="paragraph in facilityGuidance.paragraphs" :key="paragraph">{{ paragraph }}</p>
          <ul><li v-for="link in facilityGuidance.links" :key="link.url"><a :href="link.url" target="_blank" rel="noopener" @click="trackDetailEvent('official_site_click', { source: 'facility_guidance' })">{{ link.label }}<LinkIcon /></a></li></ul>
          <small>{{ isEnglish ? 'Guidance checked' : '案内の確認日' }}: {{ guidanceVerifiedAt }}</small>
        </section>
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
          <p v-if="hasGeneralOpening(track) && track.urls.individualUse"><a :href="track.urls.individualUse" target="_blank" rel="noopener" @click="trackDetailEvent('official_site_click', { source: 'facility_rules' })">{{ isEnglish ? 'General opening times and facility rules' : '一般開放の時間と利用ルール' }}<LinkIcon /></a></p>
          <p v-if="!isOda && track.individualUse.note" class="track-note">{{ track.individualUse.note }}</p>
        </section>

        <section class="info-section pace-discovery" aria-labelledby="training-pace-heading">
          <h2 id="training-pace-heading">{{ isEnglish ? 'Plan your training pace' : '練習のペースを確認する' }}</h2>
          <p>{{ isEnglish ? 'Use a marathon goal or pace per km to check times for 300 m, 400 m, 1 km and longer runs.' : 'マラソンの目標タイムや1kmペースから、300m・400m・1kmなどの練習での所要時間を確認できます。' }}</p>
          <router-link class="pace-discovery-link" :to="`${isEnglish ? '/en' : ''}/pace/marathon#pace-detail`">{{ isEnglish ? 'Check the marathon pace table' : 'マラソンペース表で確認する' }}</router-link>
        </section>

        <template v-if="isOda">
          <section class="info-section oda-facility-section">
            <h2>{{ $t('oda.info_title') }}</h2>
            <p class="oda-official-name">{{ $t('oda.official_name') }}</p>
            <FacilityGoogleMap :key="track.id" src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3241.4061911644067!2d139.69173161501527!3d35.66699913836023!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x60188cad8ba1d227%3A0x8b5756b02932d0b1!2z5Luj44CF5pyo5YWs5ZySIOmZuOS4iuertuaKgOWgtA!5e0!3m2!1sja!2sjp!4v1526609293873" :title="isEnglish ? 'Oda Field map' : '織田フィールドの地図'" />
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
            <FacilityGoogleMap :key="track.id" :src="legacyGuide.mapUrl" :title="`${localizedName(track)} ${isEnglish ? 'map' : 'の地図'}`" />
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

      </div>
    </div>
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
import { hasGeneralOpening } from '../model/track-search-copy';
import FacilityGoogleMap from '../components/FacilityGoogleMap.vue';
import CanonicalLink from '../components/CanonicalLink.vue';
import { availabilityDataset, availabilityForTrack, localDateKey, type AvailabilityDataset, type AvailabilityStatus } from '../model/availability';
import { availabilitySourceTimestamp, periodTime, tokyoTime, mergedAvailablePeriods, visitorConditions, scheduleWarnings, confirmedPeriodsHaveEnded } from '../model/facility-schedule';
import { availabilityActionUrl } from '../model/availability-link';
import { availabilityManifest, availabilityManifestStatus, loadAvailabilityDate, loadAvailabilityManifest, normalizeSelectedDate } from '../model/availability-range';
import { rankTrackAlternatives } from '../model/track-alternatives';
import { reviewedClosureFor } from '../model/reviewed-closures';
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
const clock = ref(new Date());
const today = computed(() => localDateKey(clock.value));
const clockTimer = setInterval(() => { clock.value = new Date(); }, 60_000);
onScopeDispose(() => clearInterval(clockTimer));
const nearbyElement = ref<HTMLDetailsElement | null>(null);
const facilitySchedule = ref<InstanceType<typeof FacilitySchedule> | null>(null);
let selectionSequence = 0;
onScopeDispose(() => { selectionSequence++; });
watch(() => track.value?.id, () => { selectionSequence++; }, { flush: 'sync' });
const detailOpen = ref(route.query.date != null);
const selectedDate = ref(normalizeSelectedDate(route.query.date, today.value));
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
const availability = computed(() => track.value ? availabilityForTrack(track.value.id, selectedDate.value, clock.value, dataset.value) : null);
const related = computed(() => !track.value ? [] : rankTrackAlternatives(tracks
  .filter(item => item.id !== track.value?.id && !reviewedClosureFor(item.id, selectedDate.value))
  .map(item => ({
    track: item,
    distance: distanceKm(track.value!.location, item.location),
    availability: availabilityForTrack(item.id, selectedDate.value, clock.value, dataset.value),
  }))));
let lastDetailView = '';
let loadSequence = 0;

watch([() => route.query.date, () => availabilityManifest.generatedAt, availabilityManifestStatus, today], async ([value]) => {
  const sequence = ++loadSequence;
  selectedLoading.value = true;
  selectedDate.value = normalizeSelectedDate(value, today.value);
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
  focusSection(document.getElementById('selected-day-details'));
}

function focusSection(section: HTMLElement | null) {
  section?.scrollIntoView({ block: 'start' });
  section?.querySelector('summary')?.focus({ preventScroll: true });
}

function showNearby() {
  const section = nearbyElement.value;
  if (section) section.open = true;
  focusSection(section);
}

async function showSelectedDetails() {
  detailOpen.value = true;
  await nextTick();
  focusSection(document.getElementById('selected-day-details'));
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
  if (availability.value.status === 'unavailable') return isEnglish.value ? 'No individual use on the selected date.' : '選択日は個人利用できません。';
  return isEnglish.value ? 'Official information confirms an individual-use period.' : '公式情報から個人利用枠を確認できています。';
});
const displayWarnings = computed(() => scheduleWarnings(availability.value, isEnglish.value));
const mergedPeriods = computed(() => availability.value ? mergedAvailablePeriods(availability.value) : []);
const availablePeriods = computed(() => mergedPeriods.value.map(period => [period.from && period.to ? `${period.from}〜${period.to}` : (isEnglish.value ? 'During opening hours' : '開場時間内'), period.scope === 'jogging_course_only' ? (isEnglish.value ? 'Jogging course only' : 'ジョギングコースのみ') : period.scope === 'lane_subset' ? (isEnglish.value ? 'Limited lanes' : '一部レーンのみ') : '', period.eligibility === 'local_resident_worker_student' ? (isEnglish.value ? 'Local residents, workers or students only' : '在住・在勤・在学者対象') : '', ...visitorConditions(period.conditions, isEnglish.value)].filter(Boolean).join(' / ')) ?? []);
const relatedHeading = computed(() => availability.value?.status === 'unavailable'
  ? (isEnglish.value ? 'Nearby alternatives for this date' : 'この日の代替候補')
  : availability.value?.status === 'unknown'
    ? (isEnglish.value ? 'Nearby options while availability is unconfirmed' : '利用可否が不明な日の近隣候補')
    : (isEnglish.value ? 'Compare nearby tracks' : '近隣施設を比較する'));
const relatedDescription = computed(() => availability.value?.status === 'unavailable'
  ? (isEnglish.value ? 'Compare alternatives by availability and distance.' : '選択日の利用状況と距離で候補を比較できます。')
  : availability.value?.status === 'unknown'
    ? (isEnglish.value ? 'Options with confirmed hours appear first. Check each option’s availability.' : '近隣で利用枠を確認できる施設を優先しています。')
    : (isEnglish.value ? 'Compare availability and distance for the selected date.' : '選択日の利用状況と距離で候補を比較できます。'));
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
const availabilityUrl = computed(() => {
  if (!track.value) return '';
  return (isOda.value && track.value.urls.individualUse) || availabilityActionUrl(track.value, availability.value);
});
const hasUse = computed(() => availability.value?.status === 'available' || availability.value?.status === 'partially_available');
// The date range comes from the reviewed closure notice. The selected day's
// fresh record must also confirm that closure before it is shown as fact.
const odaClosure = computed(() => isOda.value && availability.value?.status === 'unavailable'
  && selectedDate.value >= '2026-12-11' && selectedDate.value <= '2026-12-17'
  && availability.value.periods.some(period => period.conditions.includes('certification_renewal_construction')));
const plannedClosure = computed(() => availability.value?.status === 'unavailable'
  && availability.value.evidence.collector === 'reviewed-renovation-notice'
  ? reviewedClosureFor(availability.value.trackId, selectedDate.value)
  : null);
const useEnded = computed(() => {
  return !!availability.value && hasUse.value && selectedDate.value === today.value && confirmedPeriodsHaveEnded(availability.value, clock.value);
});
const decisionSlots = computed(() => {
  if (selectedLoading.value || !hasUse.value) return [];
  const time = tokyoTime(clock.value);
  return mergedPeriods.value.map(period => {
    const hours = periodTime(period, isEnglish.value);
    const labels: Record<string, string> = {
      '09:00–12:00': isEnglish.value ? 'Morning' : '午前',
      '13:00–17:00': isEnglish.value ? 'Afternoon' : '午後',
      '18:00–21:00': isEnglish.value ? 'Evening' : '夜間',
    };
    return {
      time: hours,
      label: isOda.value ? labels[hours] : undefined,
      ended: selectedDate.value === today.value && !!period.to && period.to <= time,
    };
  });
});
const decisionTitle = computed(() => {
  if (selectedLoading.value) return isEnglish.value ? 'Checking availability…' : '利用予定を確認中';
  if (plannedClosure.value) return plannedClosure.value.title[isEnglish.value ? 'en' : 'ja'];
  if (odaClosure.value) return isEnglish.value ? 'Closed Dec 11–17' : '12月11〜17日は休場';
  if (availability.value?.status === 'unavailable') {
    return selectedDate.value === today.value
      ? (isEnglish.value ? 'No individual use today' : '本日は個人利用不可')
      : (isEnglish.value ? 'No individual use' : '個人利用不可');
  }
  if (!hasUse.value || !availability.value) return isEnglish.value ? 'Availability unconfirmed' : '利用できるか不明';
  if (useEnded.value) return isEnglish.value ? 'Today’s confirmed hours have ended' : '本日の確認済み枠は終了';
  if (!decisionSlots.value.length) return periodTime(undefined, isEnglish.value);
  if (isOda.value) return '';
  return isEnglish.value ? 'Individual use hours' : '個人利用時間';
});
const decisionNote = computed(() => {
  if (selectedLoading.value) return '';
  if (plannedClosure.value) return plannedClosure.value.reason[isEnglish.value ? 'en' : 'ja'];
  if (odaClosure.value) return isEnglish.value ? 'Certification inspections and repairs.' : '公認更新に伴う検査・改修のため';
  if (!hasUse.value && availability.value?.status !== 'unavailable') {
    if (facilityGuidance.value && 'summary' in facilityGuidance.value) return facilityGuidance.value.summary;
    return availability.value?.unknownReason === 'phone_confirmation_required'
      ? (isEnglish.value ? 'Call the facility to confirm.' : '施設へ電話で確認してください。')
      : (isEnglish.value ? 'Check the official schedule before visiting.' : 'お出かけ前に公式の予定をご確認ください。');
  }
  if (availability.value?.status === 'unavailable') {
    return track.value?.individualUse.status === 'unavailable' ? statusDescription.value : '';
  }
  if (useEnded.value) return '';
  return displayWarnings.value[0] || '';
});
</script>

<style scoped>
.track-detail-page { padding-block: 20px 48px; }
.breadcrumbs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 16px; color: var(--run-muted); font-size: 13px; }
.detail-hero { margin-bottom: 17px; }
.detail-hero h1 { margin: 4px 0 8px; font-size: clamp(25px, 4.4vw, 42px); font-weight: 650; line-height: 1.25; }
.detail-hero p { margin: 0; color: var(--run-muted); }
.detail-hero .track-eyebrow { color: var(--run-blue); font-size: 13px; font-weight: 600; }
.detail-layout,.detail-primary,.detail-sidebar { display: grid; grid-template-columns: minmax(0,1fr); gap: 14px; align-content: start; min-width: 0; }
.detail-layout { grid-template-areas: 'primary' 'sidebar' 'content'; }
.detail-primary { grid-area: primary; }
.detail-sidebar { grid-area: sidebar; }
.detail-content { grid-area: content; min-width: 0; display: grid; gap: 14px; align-content: start; }
@media (min-width: 1000px) {
  .detail-layout { grid-template-areas: 'primary sidebar' 'content sidebar'; grid-template-columns: minmax(0, 1.62fr) minmax(0, 1fr); gap: 16px 20px; }
}
.decision-card h2.hours-heading { font-size: 16px; margin-top: 10px; }
.decision-slots { list-style: none; margin: 4px 0; padding: 0; font-variant-numeric: tabular-nums; }
.decision-slots li { display: flex; align-items: center; flex-wrap: wrap; gap: 0 12px; line-height: 1.45; }
.decision-slots span { font-size: 14px; }
.decision-slots strong { font-size: clamp(21px, 5vw, 30px); font-weight: 600; }
.decision-slots .ended { color: #c4d4ff; }
.decision-slots .ended strong { font-size: 18px; font-weight: 400; }
.oda-rules { margin-top: 18px; border-top: 1px solid var(--run-line); padding-top: 16px; font-size: 14px; }
.oda-rules h2 { font-size: 18px; font-weight: 600; }
.oda-rules dl { display: grid; grid-template-columns: 1fr auto; gap: 8px 16px; margin: 12px 0; }
.oda-rules dd { margin: 0; font-weight: 600; font-variant-numeric: tabular-nums; }
.oda-rules p { margin: 4px 0; }
.decision-date { color: #eaf1ff; font-size: 13px; }
.decision-status { display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 6px; font-size: 13px; font-weight: 600; }
.availability-panel,.info-section,.related-section,.facility-guidance { min-width: 0; padding: clamp(14px, 2.15vw, 21px); border: 1px solid var(--run-line); border-radius: 15px; background: white; }
.availability-panel.availability-panel { color: var(--run-ink); background: white; }
.info-section h2,.facility-guidance h3 { margin: 0 0 8px; font-size: 20px; font-weight: 600; }
.pace-discovery p,.access-section p,.facility-guidance p { margin: 0 0 8px; }
.pace-discovery-link,.map-nearby-action,.availability-actions a { display: inline-flex; align-items: center; min-height: 44px; color: var(--run-blue); text-decoration: underline; }
.facility-guidance ul,.access-section ul { padding-left: 20px; margin-bottom: 8px; }
.facility-guidance a { display: inline-flex; align-items: center; min-height: 38px; }
.facility-guidance small,.access-section p,.access-section ul { color: var(--run-muted); }
.date-panel { scroll-margin-top: 86px; margin-top: 8px; border-top: 1px solid var(--run-line); }
.date-panel summary { cursor: pointer; min-height: 44px; padding: 12px 0; color: var(--run-blue); font-weight: 600; }
.date-picker { display: flex; margin-top: 12px; }
.date-picker label { display: flex; flex-wrap: wrap; gap: 7px; align-items: center; color: var(--run-muted); font-size: 13px; }
.date-picker input { min-height: 44px; max-width: 100%; padding: 5px 9px; color: var(--run-ink); border: 1px solid #9caec9; border-radius: 7px; background: white; }
.availability-source-label { display: block; color: var(--run-muted); font-size: 12px; font-weight: 600; }
.availability-result { padding: 12px; border-radius: 8px; }
.availability-result h2 { display: flex; align-items: center; gap: 6px; margin: 5px 0; font-size: 19px; font-weight: 600; }
.availability-result p { margin: 4px 0 8px; }
.availability-result ul { margin: 6px 0 8px; padding-left: 20px; }
.availability-result small:last-child { display: block; }
.availability-caution { font-size: 13px; line-height: 1.5; }
.availability--available { color: #006154; background: #dff4ec; }
.availability--partially-available { color: #704a02; background: #fff2cb; }
.availability--unknown { color: #3a4d68; background: #e8eef7; }
.availability--unavailable { color: #9a2634; background: #fce8ed; }
.facts { margin: 0 0 8px; }
.facts div { display: grid; grid-template-columns: minmax(80px, .75fr) minmax(0, 2fr); gap: 9px; padding: 8px 0; border-bottom: 1px solid var(--run-line); }
.facts dt { color: var(--run-muted); }
.facts dd { margin: 0; font-weight: 500; }
.track-note { padding: 8px; background: var(--run-bg); border-radius: 6px; }
.primary-actions { display: flex; flex-wrap: wrap; gap: 5px 8px; }
.primary-actions .v-btn { min-height: 44px; max-width: 100%; color: var(--run-blue); letter-spacing: 0; }
.related-section { scroll-margin-top: 75px; }
.related-section summary { cursor: pointer; min-height: 40px; padding-block: 7px; }
.related-section summary h2 { display: inline; font-size: 17px; font-weight: 600; }
.related-date { display: block; margin-bottom: 6px; color: var(--run-muted); font-size: 13px; }
.related-section--urgent { border-color: #e4bdc7; }
.related-intro { margin: 0 0 8px; color: var(--run-muted); font-size: 13px; }
.alternative-link { display: flex; min-height: 53px; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 0; border-bottom: 1px solid var(--run-line); }
.alternative-main { display: flex; min-width: 0; align-items: start; flex-direction: column; gap: 5px; }
.alternative-main strong { color: var(--run-ink); font-weight: 600; line-height: 1.35; }
.availability-badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px; border-radius: 6px; font-size: 12px; font-weight: 600; white-space: nowrap; }
.alternative-distance { color: var(--run-muted); font-size: 13px; white-space: nowrap; }
.oda-official-name { margin: 0 0 10px; font-weight: 600; }
.oda-facility-section h3 { margin: 12px 0 4px; font-size: 16px; font-weight: 600; }
.oda-facility-section h3 + p { margin: 0 0 5px; }
.oda-opinions-section p,.legacy-opinions-section p { margin: 0 0 10px; }
.experience-note { padding: 8px 10px; color: var(--run-muted); background: var(--run-bg); border-radius: 6px; }
@media (max-width: 699px) {
  .track-detail-page { padding: 14px 12px 34px; }
  .detail-hero p { font-size: 13px; }
}
</style>
