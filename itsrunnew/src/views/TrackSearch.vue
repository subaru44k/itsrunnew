<template>
  <v-container class="track-search-page">
    <header class="track-hero">
      <div>
        <h1>{{ isEnglish ? 'Find a training place near you' : '近くの陸上競技場を探す' }}</h1>
        <p>{{ isEnglish ? 'Search for athletic tracks and running courses on the map. Check individual-use dates and hours before you go.' : '陸上トラック・ランニングコースを地図で検索。個人利用の開放日や時間を確認できます。' }}</p>
      </div>
    </header>

    <section class="search-tools" :aria-label="isEnglish ? 'Search settings' : '検索条件'">
      <div class="track-hero-actions">
        <v-btn class="hero-location-action" prepend-icon="mdi-crosshairs-gps" :loading="locating" aria-describedby="location-privacy" @click="requestLocation">
          {{ isEnglish ? 'Find near me' : '現在地から探す' }}
        </v-btn>
        <v-btn class="hero-map-action" variant="outlined" prepend-icon="mdi-map-marker-plus" @click="startPointSelection">
          {{ isEnglish ? 'Choose on the map' : '地図で場所を選ぶ' }}
        </v-btn>
      </div>
      <p id="location-privacy" class="location-privacy">{{ isEnglish ? 'Distances are calculated on your device. The map provider receives requests for the area you view.' : '距離は端末内で計算します。地図の配信元には表示範囲のリクエストが届きます。' }}</p>

      <section class="date-controls" :aria-label="isEnglish ? 'Use date' : '利用日'">
        <div class="date-control-heading">
          <strong>{{ isEnglish ? 'Use date' : '利用日' }}</strong>
          <span>{{ dateRangeLabel }}</span>
        </div>
        <div class="date-shortcuts">
          <v-btn size="small" :aria-pressed="selectedDate === today" :variant="selectedDate === today ? 'flat' : 'outlined'" color="indigo" @click="chooseDate(today, 'today')">{{ isEnglish ? 'Today' : '今日' }}</v-btn>
          <v-btn size="small" :aria-pressed="selectedDate === tomorrow" :variant="selectedDate === tomorrow ? 'flat' : 'outlined'" color="indigo" @click="chooseDate(tomorrow, 'tomorrow')">{{ isEnglish ? 'Tomorrow' : '明日' }}</v-btn>
          <v-btn size="small" :aria-pressed="selectedDate === saturday" :variant="selectedDate === saturday ? 'flat' : 'outlined'" color="indigo" @click="chooseDate(saturday, 'saturday')">{{ isEnglish ? 'Sat' : '土曜' }}</v-btn>
          <v-btn size="small" :aria-pressed="selectedDate === sunday" :variant="selectedDate === sunday ? 'flat' : 'outlined'" color="indigo" @click="chooseDate(sunday, 'sunday')">{{ isEnglish ? 'Sun' : '日曜' }}</v-btn>
          <label class="native-date-field">
            <span>{{ isEnglish ? 'Choose a date' : '日付を選ぶ' }}</span>
            <input :value="selectedDate" type="date" :min="availabilityManifest.startDate" :max="availabilityManifest.endDate"
              :aria-label="isEnglish ? 'Choose availability date' : '利用日を選ぶ'" @change="onDateInput" />
          </label>
        </div>
        <v-progress-linear v-if="availabilityLoading" indeterminate color="indigo" aria-label="availability loading" />
        <p v-if="dateMessage" class="date-message" role="status">{{ dateMessage }}</p>
      </section>

      <section class="place-filters" :aria-label="isEnglish ? 'Training place filters' : '練習場所の絞り込み'">
        <label><span>{{ isEnglish ? 'Place type' : '場所の種類' }}</span><select :aria-label="isEnglish ? 'Place type' : '場所の種類'" :value="placeKind" @change="changePlaceFilter('kind', ($event.target as HTMLSelectElement).value)"><option value="all">{{ isEnglish ? 'All places' : 'すべて' }}</option><option value="track">{{ isEnglish ? 'Athletic tracks' : '陸上トラック' }}</option><option value="course">{{ isEnglish ? 'Running courses' : 'ランニングコース' }}</option></select></label>
      </section>

      <label class="unavailable-filter">
        <input v-model="showUnavailable" type="checkbox" role="switch" />
        {{ showUnavailableLabel }}
      </label>
    </section>

    <v-alert v-if="locationMessage && locationError" type="warning" variant="tonal" class="mb-3" closable @update:model-value="locationMessage = ''">
      {{ locationMessage }}
    </v-alert>

    <div :class="['track-layout', { 'has-origin': distanceOrigin, 'has-detail': selectedTrack }]">
      <section ref="mapPanelElement" id="track-map-section" tabindex="-1" class="map-panel" :aria-label="isEnglish ? 'Training places map' : '練習場所の地図'">
        <div class="map-tools">
          <h2>{{ isEnglish ? 'Training places map' : '練習場所の地図' }}</h2>
          <a class="jump-to-results" href="#facility-results" @click.prevent="focusResults">{{ isEnglish ? 'View list' : '一覧へ' }}</a>
        </div>
        <div class="map-context">
          <span v-if="distanceOrigin" class="reference-status" role="status">{{ referencePointLabel }}</span>
          <span v-else-if="showingExampleView" class="example-map-label">{{ isEnglish ? 'Map example · Shinjuku area' : '地図の表示例　新宿周辺' }}</span>
          <span v-else>{{ isEnglish ? 'Search origin not set' : '検索地点は未設定' }}</span>
          <button v-if="distanceOrigin" type="button" class="text-action" @click="clearReferencePoint">{{ isEnglish ? 'Clear reference point' : '基準地点を解除' }}</button>
          <button type="button" class="text-action" @click="showCoverageMap">{{ isEnglish ? 'View all coverage areas' : '掲載エリア全体を見る' }}</button>
        </div>
        <div v-if="selectingPoint" class="map-selection">
          <p role="status">{{ isEnglish ? 'Tap a point on the map or use its center.' : '地図上の地点をタップするか、地図の中央を指定してください。' }}</p>
          <button type="button" class="text-action" @click="map?.chooseCenter()">{{ isEnglish ? 'Use map center' : '地図の中央で探す' }}</button>
          <button type="button" class="text-action" @click="cancelPointSelection">{{ isEnglish ? 'Cancel' : 'キャンセル' }}</button>
        </div>
        <TrackMap ref="map" :state="mapState" @select="selectMapTrack" @point="point => setReferencePoint(point, true)" />
        <div class="track-controls" :aria-label="isEnglish ? 'Availability legend' : '利用状況の凡例'">
          <span class="marker-legend"><i class="legend-dot today-available" />{{ availabilityStatusName('available') }}</span>
          <span class="marker-legend"><i class="legend-dot today-partial" />{{ availabilityStatusName('partially_available') }}</span>
          <span class="marker-legend"><i class="legend-dot today-unknown" />{{ availabilityStatusName('unknown') }}</span>
          <span class="marker-legend"><i class="legend-dot today-unavailable" />{{ availabilityStatusName('unavailable') }}</span>
          <span v-if="placeKind !== 'track'" class="marker-legend"><i class="legend-dot course-dot" aria-hidden="true" />{{ isEnglish ? 'Running course' : 'ランニングコース' }}</span>
        </div>
      </section>

      <aside v-if="selectedTrack" ref="detailElement" class="detail-card" aria-live="polite">
        <template v-if="!isRunningCourse(selectedTrack)">
          <div class="detail-heading">
            <div>
              <span :class="['status-badge', statusClass(selectedTrack)]"><v-icon :icon="statusIcon(selectedAvailability.status)" size="14" aria-hidden="true" />{{ statusLabel(selectedTrack) }}</span>
              <h2>{{ localizedName(selectedTrack) }}</h2>
            </div>
            <v-btn icon="mdi-close" variant="text" size="small" :aria-label="isEnglish ? 'Close details' : '詳細を閉じる'" @click="closeSelectedTrack" />
          </div>
          <p class="track-address">{{ selectedTrack.location.address }}</p>
          <section :class="['today-availability', availabilityClass(selectedAvailability)]">
            <span class="availability-date">{{ selectedDateLongLabel }}</span>
            <strong>{{ availabilityLabel(selectedAvailability) }}</strong>
            <p>{{ availabilityDescription(selectedAvailability) }}</p>
            <ul v-if="availablePeriodLabels(selectedAvailability).length" class="availability-periods">
              <li v-for="period in availablePeriodLabels(selectedAvailability)" :key="period">{{ period }}</li>
            </ul>
            <p v-for="source in scheduleSupplements(selectedAvailability)" :key="source.url"><span v-if="source.url.includes('#board-')">{{ isEnglish ? 'Reviewed noticeboard' : '確認済みの現地掲示板' }}</span><a v-else :href="source.url" target="_blank" rel="noopener">{{ isEnglish ? 'Supplementary schedule (Instagram)' : '補足の利用予定（Instagram）' }}<LinkIcon /></a></p>
            <small>{{ freshnessLabel(selectedAvailability) }}</small>
          </section>
          <dl class="track-facts">
            <div v-if="selectedDistance != null"><dt>{{ isEnglish ? 'Distance' : '直線距離' }}</dt><dd>{{ formatDistance(selectedDistance) }}</dd></div>
            <div><dt>JAAF</dt><dd>{{ certificationLabel(selectedTrack) }}</dd></div>
            <div v-if="selectedTrack.track.lengthMeters"><dt>{{ isEnglish ? 'Length' : 'トラック' }}</dt><dd>{{ selectedTrack.track.lengthMeters }}m</dd></div>
            <div v-if="selectedTrack.track.lanes"><dt>{{ isEnglish ? 'Lanes' : 'レーン数' }}</dt><dd>{{ selectedTrack.track.lanes }}</dd></div>
            <div v-if="selectedTrack.track.surface"><dt>{{ isEnglish ? 'Surface' : '路面' }}</dt><dd>{{ surfaceLabel(selectedTrack.track.surface) }}</dd></div>
            <div v-if="selectedTrack.individualUse.feeYen != null"><dt>{{ isEnglish ? 'Fee' : '個人料金' }}</dt><dd>{{ feeLabel(selectedTrack) }}</dd></div>
            <div v-if="selectedTrack.individualUse.openingHours"><dt>{{ isEnglish ? 'Hours' : '利用条件' }}</dt><dd>{{ selectedTrack.individualUse.openingHours }}</dd></div>
            <div><dt>{{ isEnglish ? 'Facility info checked' : '施設情報の確認日' }}</dt><dd>{{ latestVerifiedAt(selectedTrack) }}</dd></div>
          </dl>
          <p v-if="selectedTrack.individualUse.note" class="track-note">{{ selectedTrack.individualUse.note }}</p>
          <p class="official-warning">{{ isEnglish ? 'Conditions may change. Check the official website before visiting.' : '利用条件は変わることがあります。お出かけ前に公式サイトをご確認ください。' }}</p>
          <div class="detail-actions">
            <CanonicalLink button class="detail-action action-detail" color="blue-grey-darken-3" variant="flat" prepend-icon="mdi-information-outline" :to="detailRoute(selectedTrack)">{{ isEnglish ? 'Facility page' : '施設ページ' }}</CanonicalLink>
            <v-btn v-if="availabilityActionUrl(selectedTrack)" class="detail-action action-schedule" variant="outlined" :href="availabilityActionUrl(selectedTrack)" target="_blank" rel="noopener" @click="trackOutbound('availability_source_click', selectedTrack)">{{ availabilityActionLabel(selectedAvailability) }}<LinkIcon /></v-btn>
            <v-btn class="detail-action action-official" color="indigo" variant="flat" :href="selectedTrack.urls.official" target="_blank" rel="noopener" @click="trackOutbound('official_site_click', selectedTrack)">{{ isEnglish ? 'Official site' : '公式サイト' }}<LinkIcon /></v-btn>
            <v-btn class="detail-action action-directions" color="teal-darken-2" variant="outlined" :href="directionsUrl(selectedTrack, distanceOrigin)" target="_blank" rel="noopener" @click="trackOutbound('directions_click', selectedTrack)">{{ isEnglish ? 'Directions' : '経路を見る' }}<LinkIcon /></v-btn>
          </div>
        </template>
        <template v-else>
          <div class="detail-heading"><div><span class="course-badge">{{ isEnglish ? 'Running course' : 'ランニングコース' }}</span><h2>{{ localizedName(selectedTrack) }}</h2></div><v-btn icon="mdi-close" variant="text" size="small" :aria-label="isEnglish ? 'Close details' : '詳細を閉じる'" @click="closeSelectedTrack" /></div>
          <p class="track-address">{{ selectedTrack.location.address }}<span v-if="selectedDistance != null"> · {{ formatDistance(selectedDistance) }} {{ isEnglish ? '(straight line)' : '（直線距離）' }}</span></p>
          <CourseStatus :course-id="selectedTrack.id" :date="selectedDate" :english="isEnglish" />
          <CourseFacts :course="selectedTrack" :english="isEnglish" />
          <p class="official-warning">{{ isEnglish ? 'Check official notices before visiting.' : 'お出かけ前に公式のお知らせもご確認ください。' }}</p>
          <div class="detail-actions">
            <CanonicalLink button class="detail-action action-detail" color="blue-grey-darken-3" variant="flat" :to="detailRoute(selectedTrack)">{{ isEnglish ? 'Course page' : 'コース詳細' }}</CanonicalLink>
            <v-btn class="detail-action action-official" color="indigo" variant="flat" :href="selectedTrack.urls.map" target="_blank" rel="noopener" @click="courseOutbound('official_site_click', selectedTrack)">{{ isEnglish ? 'Official course map' : '公式のコース図' }}<LinkIcon /></v-btn>
            <v-btn class="detail-action" color="teal-darken-2" variant="outlined" :href="directionsUrl(selectedTrack, distanceOrigin)" target="_blank" rel="noopener" @click="courseOutbound('directions_click', selectedTrack)">{{ isEnglish ? 'Directions to park' : '公園への経路' }}<LinkIcon /></v-btn>
          </div>
        </template>
      </aside>

      <section id="facility-results" ref="resultsElement" tabindex="-1" class="facility-section">
        <div class="facility-heading">
          <div>
            <h2>{{ distanceOrigin ? (isEnglish ? 'Nearby facilities' : '近くの候補') : (isEnglish ? 'Facilities' : '施設一覧') }}</h2>
            <p>{{ distanceOrigin ? referencePointLabel : (isEnglish ? 'Grouped by prefecture' : '都道府県別に表示') }}</p>
          </div>
          <strong>{{ visibleTracks.length }}{{ isEnglish ? ' facilities' : '施設' }}</strong>
        </div>
        <p class="dataset-note">{{ datasetNote }}</p>
        <div v-if="facilityGroups.length" :class="distanceOrigin ? 'distance-results' : 'prefecture-groups'">
          <div v-for="group in facilityGroups" :key="group.prefecture ?? 'by-distance'" :class="{ 'prefecture-group': group.prefecture }">
            <button v-if="group.prefecture" type="button" class="prefecture-toggle" :aria-expanded="expandedPrefectures.includes(group.prefecture)" @click="togglePrefecture(group)">
              <strong>{{ localizedPrefecture(group.prefecture) }}</strong>
              <small>{{ group.items.length }}{{ isEnglish ? ' facilities' : '施設' }}</small>
              <v-icon :icon="expandedPrefectures.includes(group.prefecture) ? 'mdi-chevron-up' : 'mdi-chevron-down'" size="20" aria-hidden="true" />
            </button>
            <div v-if="!group.prefecture || expandedPrefectures.includes(group.prefecture)" class="facility-rows">
              <article v-for="item in visibleGroupItems(group)" :key="item.track.id" :data-place-id="item.track.id" :class="['facility-row', { 'is-selected': selectedTrack?.id === item.track.id }]">
                <button type="button" :aria-pressed="selectedTrack?.id === item.track.id" :aria-label="facilityCardAriaLabel(item.track, item.availability)" @click="selectTrack(item.track, 'list')">
                  <span v-if="item.availability" :class="['availability-badge', availabilityClass(item.availability)]"><v-icon :icon="statusIcon(item.availability.status)" size="14" />{{ availabilityLabel(item.availability) }}</span>
                  <span v-else :class="['course-badge', `course-badge--${courseResult(item.track).status}`]">{{ courseLabel(item.track) }}</span>
                  <span class="facility-main">
                    <strong>{{ localizedName(item.track) }}</strong>
                    <template v-if="item.track.id === ODA_TRACK_ID && item.availability">
                      <small v-for="time in scheduleTimes(item.availability, isEnglish)" :key="time">{{ time }}</small>
                    </template>
                    <small>{{ compactSummary(item.track) }}</small>
                    <small v-if="isRunningCourse(item.track) && item.track.rules.length" class="course-rule-preview">{{ item.track.rules[0][isEnglish ? 'en' : 'ja'] }}</small>
                  </span>
                  <strong v-if="item.distance != null" class="facility-distance">{{ formatDistance(item.distance) }}</strong>
                  <span class="map-action"><v-icon icon="mdi-map-marker" size="18" />{{ isEnglish ? 'Map' : '地図' }}</span>
                </button>
                <CanonicalLink :to="detailRoute(item.track)">{{ isEnglish ? 'Details' : '詳細' }}</CanonicalLink>
              </article>
              <v-btn v-if="groupLimit(group) < group.items.length" class="load-more" variant="outlined" color="indigo" @click="showMoreFacilities(group)">
                {{ group.prefecture
                  ? (isEnglish ? 'Show more in this prefecture' : 'この都道府県をさらに表示')
                  : (isEnglish ? 'Show more facilities' : 'さらに施設を表示') }}
              </v-btn>
            </div>
          </div>
        </div>
        <div v-else class="no-results" role="status">
          <strong>{{ isEnglish ? 'No places match these conditions.' : '条件に合う練習場所が見つかりませんでした。' }}</strong>
          <p>{{ isEnglish ? 'Change the place type or try another date.' : '場所の種類・日付を変えてみてください。' }}</p>
          <v-btn color="indigo" variant="outlined" @click="resetPlaceFilters">
            {{ isEnglish ? 'Show all facilities' : '全施設を表示' }}
          </v-btn>
        </div>
      </section>
    </div>

    <nav class="search-links" :aria-label="isEnglish ? 'Track finder resources' : 'トラック検索の関連情報'">
      <CanonicalLink data-oda-discovery-link :to="odaDiscoveryPath">{{ isEnglish ? 'Oda Field closure and facility information' : '織田フィールドの利用情報' }}</CanonicalLink>
      <router-link :to="isEnglish ? '/en/tracks/guide' : '/tracks/guide'">{{ isEnglish ? 'How to use availability and choose a track' : '利用状況の見方・トラック選びのヒント' }}</router-link>
    </nav>
  </v-container>
</template>

<script setup lang="ts">
import LinkIcon from '../components/LinkIcon.vue';
import TrackMap from '../components/TrackMap.vue';
import CourseFacts from '../components/CourseFacts.vue';
import CourseStatus from '../components/CourseStatus.vue';
import { courseAvailability } from '../model/course-availability';
import { useCourseAvailability } from '../services/course-availability';
import { courseDistance, courseSurface, isRunningCourse, matchesPlaceFilters, placeById, placePath, trainingPlaces, type TrainingPlace, type RunningCourse, type PlaceKind } from '../model/running-courses';
import CanonicalLink from '../components/CanonicalLink.vue';
import type { MapState } from '../components/map/types';
import { computed, nextTick, onMounted, onScopeDispose, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router';
import { ODA_TRACK_ID, directionsUrl, distanceKm, trackById, trackDetailPath, tracks, type TrackFacility } from '../model/tracks';
import {
  availabilityDataset,
  availabilityForTrack,
  isAvailabilityCandidate,
  localDateKey,
  type AvailabilityDataset,
  type AvailabilityStatus,
  type TrackAvailability,
  type UnknownReason,
} from '../model/availability';
import { confirmedPeriodsHaveEnded, mergedAvailablePeriods, scheduleTimes, visitorConditions } from '../model/facility-schedule';
import { availabilityActionUrl as resolveAvailabilityActionUrl } from '../model/availability-link';
import {
  addDateOnlyDays,
  availabilityManifest,
  availabilityManifestStatus,
  isGeneratedDate,
  loadAvailabilityDate,
  nextWeekdayDate,
  normalizeSelectedDate,
} from '../model/availability-range';
import { trackProductEvent, type ProductEventName, type ProductEventParameters } from '../services/analytics';

const { locale } = useI18n();
const route = useRoute();
const router = useRouter();
const isEnglish = computed(() => locale.value === 'en');
const showUnavailable = ref(false);
const {document:courseDocument,now:courseNow}=useCourseAvailability();
const courseResult = (place:TrainingPlace) => courseAvailability(place.id,selectedDate.value,courseDocument.value,courseNow.value);
const courseLabel = (place:TrainingPlace) => ({available:['利用可','Available'],unavailable:['利用不可','Unavailable'],partially_available:['一部利用可','Partly available'],unknown:['要確認','Needs confirmation']})[courseResult(place).status][isEnglish.value?1:0];
const today = computed(() => localDateKey(courseNow.value));
const tomorrow = computed(() => addDateOnlyDays(today.value, 1));
const saturday = computed(() => nextWeekdayDate(today.value, 6));
const sunday = computed(() => nextWeekdayDate(today.value, 0));
const selectedDate = ref(normalizeSelectedDate(route.query.date, today.value));
const odaDiscoveryPath = computed(() => ({
  path: trackDetailPath(trackById(ODA_TRACK_ID)!, locale.value),
  query: { date: route.query.date == null ? undefined : selectedDate.value },
}));
const selectedDataset = ref<AvailabilityDataset>(availabilityDataset);
const availabilityLoading = ref(false);
const dateMessage = ref('');
const locating = ref(false);
const locationMessage = ref('');
const locationError = ref(false);
const distanceOrigin = ref<{ latitude: number; longitude: number } | null>(null);
const referencePointSource = ref<'current' | 'map' | null>(null);
const selectingPoint = ref(false);
const selectedTrack = ref<TrainingPlace | null>(null);
const placeKind = computed<PlaceKind>(() => route.query.kind === 'track' || route.query.kind === 'course' ? route.query.kind : 'all');
const pageSize = 12;
const distanceListLimit = ref(pageSize);
const expandedPrefectures = ref(['東京都']);
const prefectureListLimits = ref<Record<string, number>>({});
const map = ref<InstanceType<typeof TrackMap> | null>(null);
const mapPanelElement = ref<HTMLElement | null>(null);
const detailElement = ref<HTMLElement | null>(null);
const resultsElement = ref<HTMLElement | null>(null);
const examplePoint = { latitude: 35.6896, longitude: 139.6917 };
const initialCoordinates = parseCoordinates(route.query.lat, route.query.lng);
const showingExampleView = ref(!initialCoordinates && !placeById(route.query.track));
let loadSequence = 0;
let locationSequence = 0;
onScopeDispose(cancelLocationRequest);

const availabilityByTrack = computed(() => new Map(tracks.map(track => [track.id, availabilityForTrack(track.id, selectedDate.value, courseNow.value, selectedDataset.value)])));
const selectedDateAvailability = (track: TrackFacility) => availabilityByTrack.value.get(track.id) ?? availabilityForTrack(track.id, selectedDate.value, courseNow.value, selectedDataset.value);
const visibleTracks = computed(() => trainingPlaces.filter(place => matchesPlaceFilters(place, placeKind.value) && isAvailabilityCandidate(isRunningCourse(place) ? courseResult(place).status : selectedDateAvailability(place).status, showUnavailable.value)));
const sortedTracks = computed(() => visibleTracks.value
  .map(track => ({ track, availability: isRunningCourse(track) ? null : selectedDateAvailability(track), distance: distanceOrigin.value ? distanceKm(distanceOrigin.value, track.location) : null }))
  .sort((a, b) => a.distance == null || b.distance == null ? a.track.name.ja.localeCompare(b.track.name.ja, 'ja') : a.distance - b.distance));
const selectedDistance = computed(() => selectedTrack.value && distanceOrigin.value
  ? distanceKm(distanceOrigin.value, selectedTrack.value.location)
  : null);
type FacilityListItem = (typeof sortedTracks.value)[number];
type FacilityGroup = { prefecture: string | null; items: FacilityListItem[] };

const facilityGroups = computed<FacilityGroup[]>(() => {
  if (!sortedTracks.value.length) return [];
  if (distanceOrigin.value) return [{ prefecture: null, items: sortedTracks.value }];

  const groups = new Map<string, FacilityListItem[]>();
  for (const item of sortedTracks.value) {
    const prefecture = prefectureName(item.track);
    const group = groups.get(prefecture);
    if (group) group.push(item);
    else groups.set(prefecture, [item]);
  }

  const firstPrefectures = ['東京都', '埼玉県', '神奈川県', '千葉県'];
  return [...groups].sort(([a], [b]) => {
    const firstRank = firstPrefectures.indexOf(a);
    const secondRank = firstPrefectures.indexOf(b);
    return (firstRank < 0 ? 99 : firstRank) - (secondRank < 0 ? 99 : secondRank) || a.localeCompare(b, 'ja');
  }).map(([prefecture, items]) => ({ prefecture, items }));
});
const selectedAvailability = computed(() => selectedTrack.value && !isRunningCourse(selectedTrack.value) ? selectedDateAvailability(selectedTrack.value) : availabilityForTrack('', selectedDate.value, courseNow.value, selectedDataset.value));
const selectedDateShortLabel = computed(() => {
  if (selectedDate.value === today.value) return isEnglish.value ? 'Today' : '本日';
  if (selectedDate.value === tomorrow.value) return isEnglish.value ? 'Tomorrow' : '明日';
  const [, month, day] = selectedDate.value.split('-').map(Number);
  return isEnglish.value ? `${month}/${day}` : `${month}月${day}日`;
});
const selectedDateLongLabel = computed(() => {
  const date = new Date(`${selectedDate.value}T12:00:00+09:00`);
  return new Intl.DateTimeFormat(isEnglish.value ? 'en-US' : 'ja-JP', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: 'long', day: 'numeric', weekday: 'short',
  }).format(date);
});
const dateRangeLabel = computed(() => isEnglish.value
  ? `Searchable: ${availabilityManifest.startDate} – ${availabilityManifest.endDate}`
  : `検索可能期間：${availabilityManifest.startDate.replaceAll('-', '/')}〜${availabilityManifest.endDate.replaceAll('-', '/')}`);
const showUnavailableLabel = computed(() => isEnglish.value
  ? `Show facilities unavailable on ${selectedDateShortLabel.value.toLowerCase()}`
  : `${selectedDateShortLabel.value}利用不可の施設も表示`);
const datasetNote = computed(() => {
  const confirmation = isEnglish.value ? 'Check official sources for facilities marked “Needs confirmation.”' : '「要確認」の施設は公式情報をご確認ください。';
  if (!distanceOrigin.value) return confirmation;
  return (isEnglish.value ? 'Distances are straight-line. ' : '距離は直線距離です。') + confirmation;
});
const referencePointLabel = computed(() => referencePointSource.value === 'current'
  ? (isEnglish.value ? 'Sorted from your current location' : '現在地から近い順')
  : (isEnglish.value ? 'Sorted from the selected map point' : '選択地点から近い順'));
if (initialCoordinates) {
  distanceOrigin.value = initialCoordinates;
  referencePointSource.value = 'map';
}

watch([() => route.query.date, () => availabilityManifest.generatedAt, () => availabilityManifest.generation, availabilityManifestStatus, today], async ([value]) => {
  const normalized = normalizeSelectedDate(value, today.value);
  if (availabilityManifestStatus.value !== 'loading' && value != null && value !== normalized) {
    await router.replace({ path: route.path, query: { ...route.query, date: normalized } });
    return;
  }
  await loadDate(normalized);
}, { immediate: true });

const mapState = computed<MapState>(() => {
  const facilities = [...visibleTracks.value];
  if (selectedTrack.value && !facilities.some(track => track.id === selectedTrack.value?.id)) facilities.push(selectedTrack.value);
  return {
    facilities: facilities.map(track => ({ id: track.id, name: localizedName(track), ...track.location, status: isRunningCourse(track) ? courseResult(track).status : ended(selectedDateAvailability(track)) ? 'unavailable' as const : selectedDateAvailability(track).status, ...(isRunningCourse(track) ? { kind: 'course' as const } : {}), selected: selectedTrack.value?.id === track.id })),
    reference: distanceOrigin.value,
    referenceLabel: referencePointSource.value === 'map' ? (isEnglish.value ? 'Selected point' : '選択地点') : (isEnglish.value ? 'Current location' : '現在地'),
    english: isEnglish.value, selecting: selectingPoint.value,
  };
});
function selectMapTrack(id: string) { const track = placeById(id); if (track) void selectTrack(track, 'map'); }
onMounted(() => {
  if (initialCoordinates) {
    setReferencePoint(initialCoordinates, false);
    map.value?.setView(initialCoordinates, 13);
  }
  const focused = placeById(route.query.track);
  if (focused) void selectTrack(focused, 'map', false, false);
  void nextTick(focusMapSection);
});

watch(() => route.hash, focusMapSection);
watch([() => route.query.lat, () => route.query.lng], ([latitude, longitude]) => {
  const point = parseCoordinates(latitude, longitude);
  if (!point) {
    if (referencePointSource.value === 'map') resetReferencePoint();
    return;
  }
  const origin = distanceOrigin.value;
  if (referencePointSource.value === 'map' && origin?.latitude.toFixed(5) === point.latitude.toFixed(5)
    && origin?.longitude.toFixed(5) === point.longitude.toFixed(5)) return;
  setReferencePoint(point, false);
  if (!selectedTrack.value) map.value?.setView(point, 13);
});
watch(visibleTracks, tracksNow => {
  const explicitlyFocused = selectedTrack.value?.id === route.query.track;
  if (selectedTrack.value && !explicitlyFocused && !tracksNow.some(track => track.id === selectedTrack.value?.id)) closeSelectedTrack();
});
watch(() => route.query.track, value => {
  const focused = placeById(value);
  if (focused && focused.id !== selectedTrack.value?.id) void selectTrack(focused, 'map', false, false);
  if (!focused && selectedTrack.value) selectedTrack.value = null;
});
watch(showUnavailable, value => trackSearchEvent('show_unavailable_change', { enabled: value }));
let lastNoResultsKey = '';
watch([availabilityLoading, () => visibleTracks.value.length, selectedDate, showUnavailable], ([loading, count, date, includeUnavailable]) => {
  if (loading || count !== 0) return;
  const key = `${date}|${includeUnavailable}`;
  if (key === lastNoResultsKey) return;
  lastNoResultsKey = key;
  trackSearchEvent('no_results', { include_unavailable: includeUnavailable });
});

function focusMapSection() {
  if (route.hash !== '#track-map-section') return;
  void nextTick(() => mapPanelElement.value?.focus({ preventScroll: true }));
}

function prefectureName(place: TrainingPlace) {
  return place.location.address.match(/^(東京都|北海道|大阪府|京都府|.{2,3}県)/)?.[1] ?? 'その他';
}

function localizedPrefecture(name: string) {
  if (!isEnglish.value) return name;
  const names: Record<string, string> = {
    東京都: 'Tokyo', 埼玉県: 'Saitama', 神奈川県: 'Kanagawa', 千葉県: 'Chiba',
    北海道: 'Hokkaido', 愛知県: 'Aichi', 京都府: 'Kyoto', 大阪府: 'Osaka', 兵庫県: 'Hyogo',
    広島県: 'Hiroshima', 山口県: 'Yamaguchi', 福岡県: 'Fukuoka', その他: 'Other',
  };
  return names[name] ?? name;
}

function togglePrefecture({ prefecture, items }: FacilityGroup) {
  if (!prefecture) return;
  const expanded = expandedPrefectures.value.includes(prefecture);
  if (expanded) {
    expandedPrefectures.value = expandedPrefectures.value.filter(name => name !== prefecture);
  } else {
    expandedPrefectures.value.push(prefecture);
    showingExampleView.value = false;
    map.value?.fitBounds(items.map(({ track }) => track.location), 28, 12);
  }
  trackSearchEvent('prefecture_toggle', { prefecture, expanded: !expanded });
}

function revealPrefecture(place: TrainingPlace) {
  const prefecture = prefectureName(place);
  if (!expandedPrefectures.value.includes(prefecture)) expandedPrefectures.value.push(prefecture);
}

function groupLimit({ prefecture }: FacilityGroup) {
  return prefecture ? (prefectureListLimits.value[prefecture] ?? pageSize) : distanceListLimit.value;
}

function visibleGroupItems(group: FacilityGroup) {
  const items = group.items.slice(0, groupLimit(group));
  const selected = group.items.find(item => item.track.id === selectedTrack.value?.id);
  return selected && !items.includes(selected) ? [...items, selected] : items;
}

function showMoreFacilities(group: FacilityGroup) {
  if (group.prefecture) prefectureListLimits.value[group.prefecture] = groupLimit(group) + pageSize;
  else distanceListLimit.value += pageSize;
}

function fitDefaultTrackBounds() {
  map.value?.fitBounds(visibleTracks.value.map(track => track.location), window.innerWidth < 800 ? 20 : 40, 7);
}

function showCoverageMap() {
  showingExampleView.value = false;
  fitDefaultTrackBounds();
}

async function loadDate(date: string) {
  const sequence = ++loadSequence;
  selectedDate.value = date;
  availabilityLoading.value = true;
  dateMessage.value = '';
  try {
    const dataset = await loadAvailabilityDate(date);
    if (sequence !== loadSequence) return;
    selectedDataset.value = dataset;
  } catch {
    if (sequence !== loadSequence) return;
    selectedDataset.value = { schemaVersion: 1, date, timezone: 'Asia/Tokyo', generatedAt: new Date().toISOString(), facilities: [] };
    dateMessage.value = isEnglish.value ? 'This date could not be loaded. Check the official sources.' : 'この日のデータを読み込めませんでした。公式情報をご確認ください。';
  } finally {
    if (sequence === loadSequence) availabilityLoading.value = false;
  }
}

function chooseDate(date: string, source = 'date_input') {
  if (!isGeneratedDate(date)) {
    dateMessage.value = isEnglish.value ? 'Choose a date in the searchable range.' : '検索可能期間内の日付を選んでください。';
    return;
  }
  trackSearchEvent('date_select', { source, selected_date: date });
  router.replace({ path: route.path, query: { ...route.query, date } });
}

function onDateInput(event: Event) {
  chooseDate((event.target as HTMLInputElement).value, 'native_date_input');
}

async function selectTrack(track: TrainingPlace, source: 'map' | 'list', updateUrl = true, scroll = true) {
  showingExampleView.value = false;
  selectedTrack.value = track;
  if (!distanceOrigin.value) revealPrefecture(track);
  trackSearchEvent('facility_select', isRunningCourse(track) ? { course_id: track.id, place_kind: 'course', source } : { track_id: track.id, place_kind: 'track', source, availability_status: selectedDateAvailability(track).status });
  map.value?.setView(track.location, Math.max(map.value.getZoom(), 14), !prefersReducedMotion());
  if (updateUrl) await router.replace({ path: route.path, query: { ...route.query, track: track.id } });
  await nextTick();
  if (scroll) detailElement.value?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
}

function closeSelectedTrack() {
  selectedTrack.value = null;
  const query = { ...route.query }; delete query.track;
  void router.replace({ path: route.path, query });
}

function requestLocation() {
  const request = ++locationSequence;
  trackSearchEvent('use_location', { action: 'request' });
  if (!navigator.geolocation) {
    trackSearchEvent('use_location_result', { result: 'unsupported' });
    showLocationError(isEnglish.value ? 'Geolocation is unavailable. You can choose a reference point on the map.' : 'このブラウザでは現在地を取得できません。地図から基準地点を選択できます。');
    return;
  }
  locating.value = true;
  locationMessage.value = '';
  navigator.geolocation.getCurrentPosition(position => {
    if (request !== locationSequence) return;
    locating.value = false;
    locationError.value = false;
    distanceOrigin.value = { latitude: position.coords.latitude, longitude: position.coords.longitude };
    referencePointSource.value = 'current';
    showingExampleView.value = false;
    distanceListLimit.value = pageSize;
    trackSearchEvent('use_location_result', { result: 'success' });
    trackSearchEvent('search_origin_select', { origin_type: 'current' });
    selectingPoint.value = false;
    map.value?.setView(distanceOrigin.value, 13);
    const query = { ...route.query }; delete query.lat; delete query.lng;
    void router.replace({ path: route.path, query });
    revealMapResults();
  }, error => {
    if (request !== locationSequence) return;
    locating.value = false;
    const messages: Record<number, string> = {
      1: isEnglish.value ? 'Location permission was denied. You can choose a reference point on the map.' : '現在地の利用が許可されませんでした。地図から基準地点を選択できます。',
      2: isEnglish.value ? 'Your location is unavailable. You can choose a reference point on the map.' : '現在地を取得できません。地図から基準地点を選択できます。',
      3: isEnglish.value ? 'Location request timed out. You can choose a reference point on the map.' : '現在地の取得がタイムアウトしました。地図から基準地点を選択できます。',
    };
    showLocationError(messages[error.code] ?? messages[2]);
    trackSearchEvent('use_location_result', { result: error.code === 1 ? 'denied' : error.code === 3 ? 'timeout' : 'unavailable' });
  }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
}

function parseCoordinates(latitude: unknown, longitude: unknown) {
  const lat = typeof latitude === 'string' && latitude.trim() ? Number(latitude) : NaN;
  const lng = typeof longitude === 'string' && longitude.trim() ? Number(longitude) : NaN;
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
    ? { latitude: lat, longitude: lng } : null;
}

function detailRoute(track: TrainingPlace) {
  return {
    path: placePath(track, locale.value),
    query: { date: route.query.date == null ? undefined : selectedDate.value, lat: route.query.lat, lng: route.query.lng },
  };
}

function cancelPointSelection() {
  selectingPoint.value = false;
}

function startPointSelection() {
  cancelLocationRequest();
  selectingPoint.value = true;
  locationMessage.value = '';
  locationError.value = false;
  void nextTick(() => {
    mapPanelElement.value?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    mapPanelElement.value?.focus({ preventScroll: true });
  });
}

function setReferencePoint(point: { latitude: number; longitude: number }, updateUrl: boolean) {
  cancelLocationRequest();
  distanceOrigin.value = point;
  referencePointSource.value = 'map';
  showingExampleView.value = false;
  distanceListLimit.value = pageSize;
  selectingPoint.value = false;
  locationMessage.value = '';
  locationError.value = false;
  if (updateUrl) trackSearchEvent('search_origin_select', { origin_type: 'map' });
  if (updateUrl) void router.replace({ path: route.path, query: { ...route.query, lat: point.latitude.toFixed(5), lng: point.longitude.toFixed(5) } });
}

function revealMapResults() {
  void nextTick(() => {
    mapPanelElement.value?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    mapPanelElement.value?.focus({ preventScroll: true });
  });
}

function focusResults() {
  resultsElement.value?.focus({ preventScroll: true });
  resultsElement.value?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
}

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function cancelLocationRequest() {
  locationSequence++;
  locating.value = false;
}

function resetReferencePoint() {
  cancelLocationRequest();
  distanceOrigin.value = null;
  referencePointSource.value = null;
  selectingPoint.value = false;
  locationMessage.value = '';
  showingExampleView.value = !selectedTrack.value;
  if (selectedTrack.value) revealPrefecture(selectedTrack.value);
  if (showingExampleView.value) map.value?.setView(examplePoint, 13);
}

function clearReferencePoint() {
  if (referencePointSource.value) trackSearchEvent('search_origin_clear', { origin_type: referencePointSource.value });
  resetReferencePoint();
  mapPanelElement.value?.focus({ preventScroll: true });
  const query = { ...route.query };
  delete query.lat;
  delete query.lng;
  void router.replace({ path: route.path, query });
}

function showLocationError(message: string) {
  locationError.value = true;
  locationMessage.value = message;
}

function localizedName(track: TrainingPlace) { return isEnglish.value ? track.name.en : track.name.ja; }
function statusClass(track: TrackFacility) { return track.individualUse.status === 'available' ? 'is-available' : 'is-other'; }
function statusLabel(track: TrackFacility) {
  if (track.individualUse.status === 'available') return isEnglish.value ? 'Individual use' : '個人利用可';
  if (track.individualUse.status === 'temporarily-unavailable') return isEnglish.value ? 'Temporarily closed' : '一時休止中';
  if (track.individualUse.status === 'unavailable') return isEnglish.value ? 'No individual use' : '個人利用不可';
  return isEnglish.value ? 'Check status' : '利用要確認';
}
function certificationLabel(track: TrackFacility) {
  if (track.certification.jaafCertified === true) return `${isEnglish.value ? 'Certified' : '公認'} ${track.certification.jaafClass}${isEnglish.value ? ' class' : '種'}`;
  if (track.certification.jaafCertified === false) return isEnglish.value ? 'Not JAAF-certified' : '非公認';
  return isEnglish.value ? 'Current status unverified' : '現況未確認';
}
function surfaceLabel(surface: string) {
  const labels: Record<string, [string, string]> = { 'all-weather': ['全天候', 'All-weather'], dirt: ['土', 'Dirt'], clay: ['クレー', 'Clay'] };
  return labels[surface]?.[isEnglish.value ? 1 : 0] ?? surface;
}
function feeLabel(track: TrackFacility) {
  const fee = track.individualUse.feeYen;
  if (fee == null) return isEnglish.value ? 'Check official site' : '公式サイトで確認';
  return fee === 0
    ? (isEnglish.value ? `Free (${track.individualUse.feeUnit ?? ''})` : `無料（${track.individualUse.feeUnit ?? ''}）`)
    : `¥${fee.toLocaleString()}${track.individualUse.feeUnit ? ` / ${track.individualUse.feeUnit}` : ''}`;
}
function formatDistance(distance: number) { return distance < 1 ? `${Math.round(distance * 1000)} m` : `${distance.toFixed(1)} km`; }
function latestVerifiedAt(track: TrackFacility) { return [...track.sources].map(source => source.verifiedAt).sort().at(-1) ?? '—'; }
function summary(track: TrackFacility) {
  return [track.track.lengthMeters ? `${track.track.lengthMeters}m` : null, track.track.surface ? surfaceLabel(track.track.surface) : null, statusLabel(track), track.individualUse.spikesAllowed === true ? (isEnglish.value ? 'Spikes allowed' : 'スパイク可') : null, track.individualUse.feeYen === 0 ? (isEnglish.value ? 'Free' : '無料') : null].filter(Boolean).join('・');
}
function compactSummary(track: TrainingPlace) {
  if (isRunningCourse(track)) return `${courseDistance(track, locale.value)}・${courseSurface(track, locale.value)}`;
  return [
    track.track.lengthMeters ? `${track.track.lengthMeters}m` : null,
    track.track.surface ? surfaceLabel(track.track.surface) : null,
    track.individualUse.spikesAllowed === true ? (isEnglish.value ? 'Spikes allowed' : 'スパイク可') : null,
    track.individualUse.spikesAllowed == null ? (isEnglish.value ? 'Spikes unconfirmed' : 'スパイク未確認') : null,
  ].filter(Boolean).join('・');
}

function statusIcon(status: AvailabilityStatus) {
  return {
    available: 'mdi-check-circle', partially_available: 'mdi-clock-outline',
    unknown: 'mdi-help-circle-outline', unavailable: 'mdi-close-circle',
  }[status];
}

function availabilityClass(availability: TrackAvailability) { return `availability--${availability.status.replace('_', '-')}`; }
function availabilityLabelForStatus(status: AvailabilityStatus) {
  const statusText: Record<AvailabilityStatus, [string, string]> = {
    available: ['利用可能', 'available'], partially_available: ['一部利用可能', 'partly available'],
    unknown: ['要確認', 'needs confirmation'], unavailable: ['利用不可', 'unavailable'],
  };
  return isEnglish.value
    ? `${selectedDateShortLabel.value} ${statusText[status][1]}`
    : status === 'unknown' ? `${selectedDateShortLabel.value}は要確認` : `${selectedDateShortLabel.value}${statusText[status][0]}`;
}
function ended(row: TrackAvailability) {
  return row.date === localDateKey(courseNow.value) && confirmedPeriodsHaveEnded(row, courseNow.value);
}
function availabilityLabel(availability: TrackAvailability) {
  if (ended(availability)) return isEnglish.value ? "Today's confirmed periods have ended" : '本日の確認済み枠は終了';
  return availabilityLabelForStatus(availability.status);
}
function availabilityStatusName(status: AvailabilityStatus) {
  const labels: Record<AvailabilityStatus, [string, string]> = {
    available: ['利用可能', 'Available'], partially_available: ['一部利用可能', 'Partly available'],
    unknown: ['要確認', 'Needs confirmation'], unavailable: ['利用不可', 'Unavailable'],
  };
  return labels[status][isEnglish.value ? 1 : 0];
}
function unknownReasonLabel(reason: UnknownReason | null) {
  const labels: Record<UnknownReason, [string, string]> = {
    web_schedule_unavailable: [`${selectedDateShortLabel.value}の予定はWebでは公開されていません。`, `The schedule for ${selectedDateShortLabel.value.toLowerCase()} is not published online.`],
    source_stale: ['最新の予定データではないため、公式情報をご確認ください。', 'The saved schedule is stale. Check the official source.'],
    fetch_failed: ['最新予定を取得できませんでした。公式情報をご確認ください。', 'The latest schedule could not be fetched.'],
    parse_failed: ['公式ページの予定を読み取れませんでした。', 'The official schedule could not be read.'],
    extraction_failed: ['公式PDFから予定を読み取れませんでした。', 'The official PDF text could not be extracted.'],
    invalid_content_type: ['公式予定表がPDFとして取得できませんでした。', 'The official schedule was not returned as a PDF.'],
    source_changed: ['公式ページの形式が変わった可能性があります。', 'The official page may have changed.'],
    outside_published_period: ['対象日の予定は公開範囲外です。', 'The date is outside the published schedule.'],
    schedule_not_published: ['対象月の公式予定表はまだ公開されていません。', 'The official schedule for this month has not been published.'],
    unsupported_pdf_graphics: ['予定表の記号を安全に自動判定できません。公式予定表をご確認ください。', 'Graphical schedule symbols cannot yet be interpreted safely.'],
    phone_confirmation_required: [`${selectedDateShortLabel.value}の予定はWebでは公開されていません。施設へご確認ください。`, `The status for ${selectedDateShortLabel.value.toLowerCase()} is available only from the facility.`],
    reservation_system_unsupported: ['予約状況と個人利用可否を自動判定できません。', 'Booking availability cannot yet be equated with individual use.'],
    unsupported_source_type: [`${selectedDateShortLabel.value}の予定表は現在自動取得の対象外です。`, 'This schedule format is not collected yet.'],
    insufficient_information: [`個人利用可能な施設ですが、${selectedDateShortLabel.value}の開放状況はWeb情報だけでは確定できません。`, `Individual use is allowed, but the opening for ${selectedDateShortLabel.value.toLowerCase()} cannot be confirmed online.`],
  };
  return reason ? labels[reason][isEnglish.value ? 1 : 0] : '';
}
function scheduleSupplements(availability: TrackAvailability) {
  const { supplement, additionalSupplements } = availability.source;
  return (availability.status !== 'unknown' || availability.reviewSlots) && supplement ? [supplement, ...(additionalSupplements ?? [])] : [];
}
function availabilityDescription(availability: TrackAvailability) {
  if (ended(availability)) return availabilityLabel(availability);
  if (availability.status === 'unknown') return unknownReasonLabel(availability.unknownReason);
  if (scheduleSupplements(availability).some(p=>p.url.includes('#board-'))) return isEnglish.value ? 'Includes a reviewed noticeboard schedule.' : '確認済みの現地掲示板の情報を含みます。';
  if (availability.source.supplement && availability.status === 'unavailable') return isEnglish.value ? 'No individual use on the reviewed Instagram schedule.' : 'Instagramの予定表で個人利用不可を確認しています。';
  if (availability.source.supplement) return isEnglish.value ? 'Includes opening hours from reviewed Instagram posts. Check the official source before visiting.' : 'Instagramの投稿で確認した開放枠を含みます。利用前に公式情報をご確認ください。';
  if (availability.status === 'partially_available') return isEnglish.value ? 'Only the official periods or areas below are confirmed.' : '下記の時間帯・利用範囲のみ公式情報で確認できています。';
  if (availability.status === 'unavailable') return isEnglish.value ? `An official closure or unavailable notice applies on ${selectedDateShortLabel.value.toLowerCase()}.` : `公式情報で${selectedDateShortLabel.value}の休場・利用休止を確認しています。`;
  return isEnglish.value ? `Official information confirms individual use on ${selectedDateShortLabel.value.toLowerCase()}.` : `公式情報から${selectedDateShortLabel.value}の個人利用枠を確認できています。`;
}
function availabilityCardHint(availability: TrackAvailability) {
  const reason = availability.unknownReason;
  if (reason === 'web_schedule_unavailable' || reason === 'phone_confirmation_required') return isEnglish.value ? 'Schedule not published online' : '予定はWeb未公開';
  if (reason === 'outside_published_period' || reason === 'schedule_not_published') return isEnglish.value ? 'Schedule not published yet' : '予定はまだ未公開';
  if (reason === 'reservation_system_unsupported') return isEnglish.value ? 'Check the booking system' : '予約システムで要確認';
  if (reason === 'unsupported_pdf_graphics' || reason === 'unsupported_source_type') return isEnglish.value ? 'Check the official schedule' : '公式予定表で要確認';
  if (reason === 'source_stale' || reason === 'fetch_failed' || reason === 'parse_failed' || reason === 'extraction_failed' || reason === 'invalid_content_type' || reason === 'source_changed') return isEnglish.value ? 'Latest schedule unavailable' : '最新予定を確認できません';
  return isEnglish.value ? 'Opening needs confirmation' : '開放状況は要確認';
}
function facilityCardAriaLabel(track: TrainingPlace, availability: TrackAvailability | null) {
  const times = track.id === ODA_TRACK_ID && availability ? scheduleTimes(availability, isEnglish.value) : [];
  return `${localizedName(track)}、${availability ? availabilityLabel(availability) : courseLabel(track)}、${times.length ? times.join(' / ') + '、' : ''}${isEnglish.value ? 'open details and directions' : '詳細と行き方を表示'}`;
}
function scopeLabel(scope: TrackAvailability['periods'][number]['scope']) {
  const labels = {
    full_track: ['トラック', 'Track'], track_and_jogging_course: ['トラック・外周', 'Track and jogging course'],
    jogging_course_only: ['外周のみ', 'Jogging course only'], lane_subset: ['一部コース', 'Selected courses'], unknown: ['利用範囲要確認', 'Scope unconfirmed'],
  } as const;
  return labels[scope][isEnglish.value ? 1 : 0];
}
function availablePeriodLabels(availability: TrackAvailability) {
  const merged = mergedAvailablePeriods(availability);
  return merged.map(period => {
    const time = period.from && period.to ? `${period.from}〜${period.to}` : (isEnglish.value ? 'During opening hours' : '開場時間内');
    const eligibility = period.eligibility === 'local_resident_worker_student' ? (isEnglish.value ? ' / Eligible local users only' : '・市内在住・在勤・在学者のみ') : '';
    const conditions = availability.evidence.collector.startsWith('official-schedule-') ||      ['misato-three-slot-reservation', 'ageo-individual-use-list'].includes(availability.evidence.collector)
      ? visitorConditions(period.conditions, isEnglish.value) : [];
    return [`${time}（${scopeLabel(period.scope)}）${eligibility}`, ...conditions].join(' / ');
  });
}
function freshnessLabel(availability: TrackAvailability) {
  const checked = new Date(availability.freshness.fetchedAt ?? availability.freshness.checkedAt);
  const formatted = new Intl.DateTimeFormat(isEnglish.value ? 'en-US' : 'ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(checked);
  return availability.freshness.fetchedAt
    ? (isEnglish.value ? `Official source checked: ${formatted}` : `公式情報の最終確認：${formatted}`)
    : (isEnglish.value ? `Status prepared: ${formatted}` : `要確認情報の生成：${formatted}`);
}
function availabilityActionUrl(track: TrackFacility) { return resolveAvailabilityActionUrl(track, selectedDateAvailability(track)); }
function availabilityActionLabel(availability: TrackAvailability) {
  if (availability.status === 'unknown') return isEnglish.value ? 'How to confirm' : '確認方法を見る';
  return isEnglish.value ? `${selectedDateShortLabel.value} schedule` : `${selectedDateShortLabel.value}の予定`;
}
function trackOutbound(eventName: 'availability_source_click' | 'official_site_click' | 'directions_click', track: TrackFacility) {
  trackSearchEvent(eventName, { track_id: track.id, availability_status: selectedDateAvailability(track).status });
}

function courseOutbound(name: 'official_site_click' | 'directions_click', course: RunningCourse) {
  trackSearchEvent(name, { course_id: course.id, place_kind: 'course', source: 'search_course' });
}
function changePlaceFilter(name: 'kind', value: string) {
  distanceListLimit.value = pageSize;
  // Clear the selected card when changing search conditions.
  const query: LocationQueryRaw = { ...route.query, [name]: value === 'all' ? undefined : value };
  delete query.track;
  void router.replace({ path: route.path, query });
  trackSearchEvent('place_filter_change', { filter: name, value });
}
function resetPlaceFilters() {
  showUnavailable.value = true;
  const query = { ...route.query }; delete query.kind; delete query.minLap;
  void router.replace({ path: route.path, query });
}

function trackSearchEvent(name: ProductEventName, parameters: ProductEventParameters = {}) {
  trackProductEvent(name, {
    locale: isEnglish.value ? 'en' : 'ja',
    selected_date: selectedDate.value,
    ...parameters,
  });
}
</script>

<style scoped>
.course-badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background: #f0e8f7; color: #623580; font-size: 12px; font-weight: 700; }
.course-badge--available {background:#e0f2f1;color:#00695c}.course-badge--unavailable {background:#ffebee;color:#8e1717}.course-badge--partially_available {background:#fff8e1;color:#7a4d00}.course-badge--unknown {background:#eceff1;color:#455a64}
.legend-dot.course-dot { background: #78909c; transform: rotate(45deg); border-radius: 3px; }
.course-rule-preview { color: #6a3e8a !important; }

.track-search-page { max-width: 1212px; padding-block: 26px 48px; }
.track-hero {
  display: flex;
  min-height: clamp(196px, 21vw, 250px);
  align-items: center;
  padding: clamp(22px, 4vw, 46px);
  margin-bottom: 18px;
  border: 1px solid var(--run-line);
  border-radius: 22px;
  background: linear-gradient(90deg, #e9f2ff 38%, #e9f2ffdf 51%, #e9f2ff00 78%),
    url('../assets/runners-hero.jpg') right 12% / 57% auto no-repeat, #e9f2ff;
}
.track-hero h1 { margin: 0 0 12px; font-size: clamp(28px, 4vw, 48px); font-weight: 650; line-height: 1.23; }
.track-hero > div { max-width: min(59%, 530px); }
.track-hero p { margin: 0; color: #344967; font-size: clamp(14px, 1.55vw, 17px); line-height: 1.7; }
.search-tools {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 9px 16px;
  padding: 14px 16px;
  margin-bottom: 16px;
  border: 1px solid var(--run-line);
  border-radius: 16px;
  background: #fff;
}
.track-hero-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.track-hero-actions .v-btn { min-height: 44px; letter-spacing: 0; }
.hero-location-action { color: white; background: var(--run-blue); }
.hero-map-action { color: var(--run-blue); }
.location-privacy { margin: 0; color: var(--run-muted); font-size: 12px; line-height: 1.5; }
.place-filters label { display: grid; gap: 4px; color: var(--run-muted); font-size: 13px; }
.place-filters select { width: 100%; min-height: 40px; padding: 6px 8px; color: var(--run-ink); border: 1px solid #9caec9; border-radius: 8px; background: white; font: inherit; }
.unavailable-filter { display: flex; gap: 8px; align-items: center; width: fit-content; min-height: 40px; font-size: 13px; cursor: pointer; }
.unavailable-filter input { flex: 0 0 auto; width: 17px; height: 17px; accent-color: var(--run-blue); }
.track-controls { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 13px; padding: 10px 13px; background: white; }
.date-control-heading { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; margin-bottom: 6px; }
.date-control-heading strong { font-weight: 600; }
.date-control-heading span { color: var(--run-muted); font-size: 12px; }
.date-shortcuts { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 8px; }
.date-shortcuts .v-btn { min-height: 40px; letter-spacing: 0; }
.native-date-field { display: flex; min-width: 180px; color: #555; font-size: 12px; flex-direction: column; gap: 2px; }
.native-date-field input { min-height: 36px; padding: 5px 9px; color: #222; border: 1px solid #9da3b4; border-radius: 5px; background: white; font: inherit; font-size: 14px; }
.native-date-field input:focus-visible { border-color: #3f51b5; outline: 3px solid rgba(63, 81, 181, .22); outline-offset: 1px; }
.date-message { margin: 8px 0 0; color: #8a4b00; }
.marker-legend { display: inline-flex; align-items: center; gap: 6px; color: #555; font-size: 13px; }
.legend-dot { flex-shrink: 0; width: 12px; height: 12px; border-radius: 50%; }
.legend-dot.today-available { background: #00897b; }.legend-dot.today-partial { background: #f9a825; }.legend-dot.today-unknown { background: #78909c; }.legend-dot.today-unavailable { background: #c62828; }
.track-layout { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-areas: 'map' 'detail' 'results'; gap: 16px; align-items: start; }
.map-panel { grid-area: map; }
.facility-section { grid-area: results; }
.detail-card { grid-area: detail; }
.map-panel,.facility-section { overflow: hidden; scroll-margin-top: 76px; border: 1px solid var(--run-line); border-radius: 16px; background: white; }
.map-tools,.map-context,.map-selection { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; padding: 4px 14px; background: white; }
.map-tools { justify-content: space-between; padding-block: 10px 2px; }
.map-tools h2 { margin: 0; font-size: 18px; font-weight: 600; }
.map-context { color: var(--run-muted); font-size: 13px; }
.map-context span { margin-inline-end: auto; }
.reference-status { color: var(--run-blue); }
.example-map-label { padding: 3px 7px; border-radius: 6px; background: #eef4ff; }
.map-selection { background: #eef4ff; }
.map-selection p { margin: 0; font-size: 13px; }
.text-action { padding: 0; border: 0; background: transparent; cursor: pointer; font: inherit; }
.text-action,.jump-to-results { display: inline-flex; align-items: center; min-height: 36px; color: var(--run-blue); text-decoration: underline; text-underline-offset: .19em; }
.map-panel :deep(.track-map) { height: clamp(250px, 39vh, 420px); min-height: 0; }
.detail-card { padding: 20px; scroll-margin-top: 64px; border: 1px solid #d9dce8; border-radius: 12px; background: white; box-shadow: 0 6px 24px rgba(24, 39, 90, .09); }
.detail-heading { display: flex; justify-content: space-between; gap: 12px; }
.detail-card h2 { margin: 8px 0; font-size: 22px; line-height: 1.35; }
.track-address { color: #666; }
.today-availability { padding: 12px; margin: 12px 0 14px; border-left: 5px solid; border-radius: 7px; background: #f5f7fa; }
.today-availability strong { display: block; font-size: 17px; }.today-availability p { margin: 5px 0; }.today-availability small { color: #555; }
.availability-date { display: block; margin-bottom: 3px; color: #555; font-size: 12px; }
.availability-periods { padding-left: 20px; margin: 7px 0; }
.availability-badge { display: inline-flex; width: fit-content; align-items: center; gap: 4px; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 800; }
.availability--available { color: #00695c; border-color: #00897b; background: #e0f2f1; }
.availability--partially-available { color: #7a4d00; border-color: #f9a825; background: #fff8e1; }
.availability--unknown { color: #455a64; border-color: #78909c; background: #eceff1; }
.availability--unavailable { color: #8e1717; border-color: #c62828; background: #ffebee; }
.status-badge { display: inline-flex; width: fit-content; align-items: center; gap: 4px; padding: 3px 9px; border-radius: 999px; font-size: 12px; font-weight: 700; }
.status-badge.is-available { color: #00695c; background: #e0f2f1; }.status-badge.is-other { color: #9a4b00; background: #fff3e0; }
.track-facts { margin: 0; border-top: 1px solid #eceef3; }
.track-facts div { display: grid; grid-template-columns: 92px 1fr; gap: 8px; padding: 9px 0; border-bottom: 1px solid #eceef3; }
.track-facts dt { color: #666; }.track-facts dd { margin: 0; font-weight: 500; }
.track-note { padding: 10px; margin: 12px 0; color: #8a4b00; background: #fff8e1; border-radius: 6px; }
.official-warning { margin: 14px 0; color: #555; font-size: 13px; }
.detail-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.detail-actions .v-btn { min-height: 44px; flex: 1 1 100%; }
.detail-actions .action-schedule { color: #4e342e !important; border: 1px solid #d99000; }
.detail-actions .action-official { color: #fff !important; }
.detail-actions .action-directions { color: #00695c !important; border-color: #00695c !important; }
.detail-actions .action-detail { color: #fff !important; }
.facility-section { min-width: 0; padding: 14px; }
.facility-section h2 { margin: 0; font-size: 20px; font-weight: 600; }
.facility-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.facility-heading p,.dataset-note { color: var(--run-muted); font-size: 12px; }
.facility-heading p { margin: 3px 0 0; }
.facility-heading > strong { white-space: nowrap; font-size: 13px; font-weight: 600; }
.dataset-note { margin: 6px 0 12px; }
.prefecture-groups,.facility-rows { display: flex; flex-direction: column; gap: 7px; }
.prefecture-group { border: 1px solid var(--run-line); border-radius: 10px; background: var(--run-bg); }
.prefecture-toggle { display: flex; width: 100%; align-items: center; gap: 8px; min-height: 44px; padding: 8px 10px; border: 0; border-radius: inherit; color: var(--run-ink); background: transparent; text-align: start; cursor: pointer; }
.prefecture-toggle strong { font-weight: 600; }
.prefecture-toggle small { color: var(--run-muted); }
.prefecture-toggle .v-icon { margin-inline-start: auto; color: var(--run-blue); }
.prefecture-group .facility-rows { padding: 0 7px 7px; }
.facility-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; border: 1px solid var(--run-line); border-radius: 10px; background: #fff; }
.facility-row > button { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 5px 9px; min-width: 0; padding: 8px 10px; color: inherit; text-align: left; border: 0; background: transparent; cursor: pointer; }
.facility-row .availability-badge,.facility-row .course-badge { grid-column: 1 / -1; justify-self: start; font-weight: 600; }
.facility-row > a { display: flex; min-width: 52px; align-items: center; justify-content: center; padding: 8px; color: var(--run-blue); border-left: 1px solid var(--run-line); font-size: 13px; font-weight: 600; text-decoration: none; }
.facility-row > a:hover { text-decoration: underline; }
.facility-row:hover,.facility-row:focus-within,.facility-row.is-selected { border-color: var(--run-blue); }
.facility-row.is-selected { background: #eef4ff; }
.facility-main { display: flex; min-width: 0; flex-direction: column; gap: 2px; }
.facility-main strong { color: var(--run-ink); font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
.facility-main small { color: var(--run-muted); overflow-wrap: anywhere; }
.facility-distance { color: var(--run-ink); white-space: nowrap; font-size: 13px; font-weight: 600; }
.map-action { grid-column: 1 / -1; display: inline-flex; align-items: center; gap: 2px; color: var(--run-blue); font-size: 12px; }
.load-more { align-self: center; min-height: 44px; margin-top: 8px; }
.no-results { padding: 28px 20px; text-align: center; border: 1px dashed #9da3b4; border-radius: 10px; background: #fafbff; }
.no-results p { margin: 6px 0 14px; color: #555; }
:global(.track-marker-shell), :global(.current-location-shell), :global(.track-cluster-shell) { background: transparent; border: 0; }
:global(.muted-map-tiles) { filter: grayscale(.1) saturate(.82) contrast(.96) brightness(1.03); }
:global(.track-marker) { display: block; width: 26px; height: 26px; border: 3px solid white; border-radius: 50%; box-shadow: 0 2px 7px rgba(0,0,0,.42); }
:global(.track-marker--available) { background: #00897b; }:global(.track-marker--partially_available) { background: #f9a825; }:global(.track-marker--unknown) { background: #78909c; }:global(.track-marker--unavailable) { background: #c62828; }
:global(.track-marker--selected) { width: 32px; height: 32px; border-width: 5px; box-shadow: 0 0 0 3px #283593,0 3px 10px rgba(0,0,0,.45); }
:global(.search-origin-dot) { display: block; width: 22px; height: 22px; border: 5px solid white; border-radius: 50%; background: #3949ab; box-shadow: 0 0 0 3px #3949ab,0 2px 8px rgba(0,0,0,.4); }
:global(.track-cluster) { display: flex; width: 38px; height: 38px; align-items: center; justify-content: center; color: white; border: 4px solid white; border-radius: 50%; background: #37474f; box-shadow: 0 2px 9px rgba(0,0,0,.4); font-size: 13px; font-weight: 800; }
.search-links { display: flex; flex-wrap: wrap; gap: 10px 20px; margin-top: 16px; font-size: 13px; }
@media (min-width: 700px) {
  .search-tools { grid-template-columns: auto minmax(0, 1fr); align-items: end; }
  .place-filters { grid-row: 3; grid-column: 2; }
  .date-controls { grid-row: 3; grid-column: 1; }
  .location-privacy { grid-column: 1 / -1; }
  .unavailable-filter { grid-column: 1 / -1; }
}
@media (min-width: 1000px) {
  .search-tools { grid-template-columns: 185px minmax(0, 1fr) minmax(140px, auto); gap: 6px 18px; align-items: end; }
  .date-controls { grid-row: 1; grid-column: 2; }
  .place-filters { grid-row: 1; grid-column: 3; }
  .unavailable-filter { grid-row: 2; grid-column: 3; }
  .location-privacy { grid-row: 2; grid-column: 1 / 3; }
  .track-hero-actions { grid-row: 1; grid-column: 1; flex-direction: column; }
  .track-layout { grid-template-columns: minmax(0, 1.42fr) minmax(0, 1fr); grid-template-areas: 'map results' 'detail results'; grid-template-rows: auto 1fr; }
  .track-layout:not(.has-detail) .map-panel { position: sticky; top: 70px; }
  .has-origin .map-panel :deep(.track-map) { height: clamp(260px, 49vh, 460px); }
  .jump-to-results { display: none; }
}
@media (max-width: 699px) {
  .track-search-page { padding: 14px 12px 34px; }
  .track-hero {
    min-height: 148px;
    padding: 16px 18px;
    margin-bottom: 12px;
    background: linear-gradient(90deg, #e9f2ff 30%, #e9f2ffdf 59%, #e9f2ff37 100%),
      url('../assets/runners-hero.jpg') 73% 20% / cover no-repeat, #e9f2ff;
  }
  .track-hero > div { max-width: 100%; }
  .track-hero h1 { margin-bottom: 7px; }
  .track-hero p { max-width: 24em; }
  .search-tools { grid-template-columns: minmax(0, .85fr) minmax(0, 1fr); gap: 6px 10px; padding: 11px 12px; }
  .track-hero-actions,.location-privacy,.date-controls { grid-column: 1 / -1; }
  .date-controls { grid-row: 3; }
  .unavailable-filter { align-self: end; font-size: 12px; }
  .place-filters select,.native-date-field input { min-height: 36px; }
  .track-hero-actions .v-btn { flex: 1 1 auto; padding-inline: 10px; }
  .date-shortcuts .v-btn { flex: 1 1 15%; }
  .native-date-field { width: 100%; min-width: 0; }
  .map-tools,.map-context,.map-selection { padding-inline: 10px; }
  .map-context { gap: 0 8px; padding-block: 1px; font-size: 12px; }
  .map-context .text-action { min-height: 33px; }
  .facility-section,.detail-card { padding: 12px; }
}
</style>
