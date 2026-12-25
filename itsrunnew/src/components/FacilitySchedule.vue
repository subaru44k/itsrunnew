<template>
  <div class="facility-schedule" :data-schedule-mode="loading ? 'loading' : summary.mode" :aria-busy="loading">
    <div class="schedule-heading">
      <h2>{{ scheduleHeading }}</h2>
      <button v-if="!loading && selectedDate !== today" type="button" class="today-shortcut" @click="$emit('select', today)">{{ english ? 'Back to today' : '今日を見る' }}</button>
    </div>
    <p v-if="loading" role="status">{{ english ? 'Loading the schedule…' : '予定を読み込み中…' }}</p>
    <template v-if="summary.known.length">
      <p class="next-use" v-if="summary.next && !loading">
        <strong>{{ english ? 'Next confirmed use' : '次に使える日' }}</strong>
        <button type="button" @click="$emit('select', summary.next.date)">{{ dateLabel(summary.next.date) }} · {{ scheduleTimes(summary.next, english).join(' / ') }}</button>
      </p>
      <p v-else-if="!loading">{{ english ? 'No upcoming usable period is confirmed within this range.' : 'この範囲では、今後利用できる枠を確認できていません。' }}</p>
    </template>
    <template v-else-if="!loading">
      <h3>{{ english ? 'Confirm before individual use' : '個人利用には事前確認が必要です' }}</h3>
      <p>{{ confirmationText }}</p>
      <p v-if="checked" class="coverage">{{ english ? 'Source fetched / attempted (JST)' : '情報源の最終取得・取得試行（日本時間）' }}: {{ checked }}</p>
      <p v-else-if="facilityVerifiedAt !== '—'" class="coverage">{{ english ? 'Facility information checked' : '施設情報の確認日' }}: {{ facilityVerifiedAt }}</p>
    </template>
    <template v-if="visibleRecords.length">
      <h3 v-if="!openingHeading || !summary.known.length">{{ english ? 'Upcoming dates' : '今後の予定' }}</h3>

      <ul class="schedule-list">
        <li v-for="record in visibleRecords" :key="record.date">
          <button type="button" :aria-pressed="selectedDate === record.date" aria-controls="selected-day-details" @click="$emit('select', record.date)">
            <strong>{{ dateLabel(record.date) }}</strong>
            <span :class="`schedule-status schedule-status--${record.status}`">{{ label(record) }}</span>
            <ReviewSlots v-if="record.reviewSlots" :slots="record.reviewSlots" :english="english" compact />
            <span v-else-if="record.status === 'available' || record.status === 'partially_available'" class="schedule-time"><span v-for="(time, index) in scheduleTimes(record, english)" :key="index">{{ time }}</span></span>
          </button>
        </li>
      </ul>
    </template>
    <button v-if="!loading && !expanded && upcomingRecords.length > defaultDays" type="button" class="expand-schedule" @click="expanded = true">{{ english ? 'Show more dates' : 'さらに日程を見る' }}</button>
    <slot name="date-picker" />
    <p v-if="!loading && failures" class="coverage-gap">{{ english ? 'Some dates could not be loaded. Check the official source.' : '一部の日付情報を取得できませんでした。公式情報をご確認ください。' }}</p>
  </div>
</template>

<script setup lang="ts">
import ReviewSlots from '../components/ReviewSlots.vue';
import { computed, onScopeDispose, ref, watch } from 'vue';
import { availabilityForTrack, localDateKey, unknownAvailability, type TrackAvailability } from '../model/availability';
import { availabilityManifest, availabilityManifestStatus, loadAvailabilityDate, loadAvailabilityTrack } from '../model/availability-range';
import { availabilitySourceTimestamp, scheduleTimes, summarizeFacilitySchedule } from '../model/facility-schedule';
import { trackScheduleHeading } from '../model/track-search-copy';
const props = defineProps<{ trackId: string; openingHeading?: string; english: boolean; generalOpening: boolean; selectedDate: string; selectedAvailability: TrackAvailability | null; facilityVerifiedAt: string }>();
defineEmits<{ select: [date: string] }>();
const records = ref<TrackAvailability[]>([]);
const loading = ref(true);
const failures = ref(0);
const expanded = ref(false);
const clock = ref(new Date());
const timer = setInterval(() => { clock.value = new Date(); }, 60_000);
onScopeDispose(() => clearInterval(timer));
const today = computed(() => localDateKey(clock.value));
const availableDates = computed(() => availabilityManifest.dates.filter(date => date >= today.value));
const dates = computed(() => availableDates.value.slice(0, 31));
const currentRecords = computed(() => records.value.map(record => availabilityForTrack(record.trackId, record.date, clock.value, {
  schemaVersion: 1, date: record.date, timezone: 'Asia/Tokyo', generatedAt: availabilityManifest.generatedAt, facilities: [record],
})));
const summary = computed(() => summarizeFacilitySchedule(currentRecords.value, dates.value, today.value, clock.value));
const defaultDays = 4;
const upcomingRecords = computed(() => {
  if (loading.value && !records.value.length) return [];
  const byDate = new Map(currentRecords.value.map(record => [record.date, record]));
  return dates.value.filter(date => date > today.value).map(date =>
    byDate.get(date) ?? unknownAvailability(props.trackId, date, 'fetch_failed'));
});
const visibleRecords = computed(() => upcomingRecords.value.slice(0, expanded.value ? undefined : defaultDays));
const scheduleHeading = computed(() => {
  const mode = !loading.value && !summary.value.known.length ? 'confirmation' : 'schedule';
  if (mode === 'schedule' && props.openingHeading) return props.openingHeading;
  return trackScheduleHeading(props.english, props.generalOpening, mode);
});
let sequence = 0;
let loadedKey = '';
const readyWaiters = new Set<() => void>();
function finishLoading() {
  loading.value = false;
  for (const resolve of readyWaiters) resolve();
  readyWaiters.clear();
}
function whenReady(): Promise<void> {
  return loading.value ? new Promise(resolve => readyWaiters.add(resolve)) : Promise.resolve();
}
defineExpose({ whenReady });
onScopeDispose(() => { sequence++; finishLoading(); });
watch(() => props.trackId, () => {
  sequence++;
  loadedKey = '';
  records.value = [];
  loading.value = true;
  failures.value = 0;
  expanded.value = false;
});
watch([() => props.trackId, () => availabilityManifest.generatedAt, () => availabilityManifest.generation, availabilityManifestStatus, today], async () => {
  // A background manifest check is not a new schedule. Keep the existing
  // rows and skip another range load when its generation is unchanged.
  if (availabilityManifestStatus.value === 'loading') return;
  const key = `${props.trackId}|${availabilityManifest.generation ?? availabilityManifest.generatedAt}|${dates.value.join(',')}`;
  if (key === loadedKey) {
    // Keep freshness checks even when the published generation is unchanged.
    records.value = records.value.map(record => availabilityForTrack(record.trackId, record.date, new Date(), {
      schemaVersion: 1, date: record.date, timezone: 'Asia/Tokyo',
      generatedAt: availabilityManifest.generatedAt, facilities: [record],
    }));
    return;
  }
  const current = ++sequence;
  loadedKey = key;
  failures.value = 0;
  loading.value = true;
  const id = props.trackId;
  if (availabilityManifest.generation) {
    try {
      const bundle = await loadAvailabilityTrack(id);
      if (current !== sequence) return;
      records.value = bundle.records.filter(record => dates.value.includes(record.date));
    } catch {
      if (current !== sequence) return;
      records.value = [];
      loadedKey = ''; // Retry a transient bundle failure on the next manifest check.
      failures.value = dates.value.length;
    }
    finishLoading();
    return;
  }
  const queue = [...dates.value];
  const loaded: TrackAvailability[] = [];
  let failed = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (queue.length && current === sequence) {
      const date = queue.shift()!;
      try {
        loaded.push(availabilityForTrack(id, date, new Date(), await loadAvailabilityDate(date)));
      }
      catch { failed++; }
    }
  }));
  if (current !== sequence) return;
  records.value = loaded;
  failures.value = failed;
  finishLoading();
}, { immediate: true });
function dateLabel(date: string) { return new Intl.DateTimeFormat(props.english ? 'en-US' : 'ja-JP', { timeZone: 'Asia/Tokyo', month: 'short', day: 'numeric', weekday: 'short' }).format(new Date(`${date}T12:00:00+09:00`)); }
function label(record: TrackAvailability) { return ({ available: ['利用可能', 'Available'], partially_available: ['一部利用可', 'Partial'], unavailable: ['利用不可', 'Unavailable'], unknown: ['要確認', 'Confirm'] })[record.status][props.english ? 1 : 0]; }
const representative = computed(() => currentRecords.value.find(record => record.unknownReason === 'phone_confirmation_required') ?? currentRecords.value[0] ?? props.selectedAvailability);
const confirmationText = computed(() => {
  const reason = representative.value?.unknownReason;
  if (reason === 'phone_confirmation_required') return props.english ? 'Future individual-use dates cannot be confirmed online. Contact the facility by phone before visiting; use the official site for contact details.' : '今後の個人利用予定はWebでは確認できません。訪問前に施設へ電話で確認してください。問い合わせ先は公式サイトで確認できます。';
  if (reason === 'schedule_not_published' || reason === 'web_schedule_unavailable') return props.english ? 'A usable daily schedule is not available online. Check individual-use dates and conditions directly with the facility.' : 'Webで確認できる日別の個人利用予定がありません。利用日と利用条件を施設へ直接ご確認ください。';
  if (reason === 'source_stale') return props.english ? 'The saved schedule is out of date. Future availability cannot currently be confirmed; check the latest official information.' : '保存されている予定情報の有効期限が切れています。現在、今後の利用可否を確認できません。最新の公式情報をご確認ください。';
  return props.english ? 'Check the official schedule or contact the facility to confirm individual-use dates.' : '個人利用できる日は、公式の予定か施設への問い合わせでご確認ください。';
});
const checked = computed(() => {
  const timestamp = availabilitySourceTimestamp(representative.value);
  if (!timestamp) return '';
  return new Intl.DateTimeFormat(props.english ? 'en-US' : 'ja-JP', { timeZone: 'Asia/Tokyo', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(timestamp));
});
</script>
<style scoped>
.schedule-heading { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 4px 12px; }
h2 { margin: 0; font-size: clamp(18px, 2.5vw, 22px); font-weight: 600; }
h3 { margin: 14px 0 6px; font-size: 15px; font-weight: 600; }
p { margin: 8px 0 12px; }
.today-shortcut { min-height: 36px; color: var(--run-blue); text-decoration: underline; text-underline-offset: .18em; }
.next-use { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 10px; padding: 0 10px; background: var(--run-bg); border-radius: 8px; }
.next-use strong { font-size: 13px; font-weight: 600; }
.next-use button { min-height: 44px; color: var(--run-blue); text-align: left; font-weight: 600; }
.coverage,.coverage-gap { font-size: 12px; color: var(--run-muted); }
.schedule-list { display: grid; grid-template-columns: minmax(0,1fr); gap: 6px; padding: 0; margin: 8px 0; list-style: none; }
.schedule-list button { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 8px; width: 100%; min-height: 44px; padding: 7px 9px; color: var(--run-ink); text-align: left; background: white; border: 1px solid var(--run-line); border-radius: 8px; font-size: 13px; }
.schedule-list button strong { font-weight: 600; }
.schedule-time { display: grid; margin-inline-start: auto; color: var(--run-ink); font-variant-numeric: tabular-nums; line-height: 1.55; white-space: nowrap; }
.schedule-list button[aria-pressed=true] { border-color: var(--run-blue); background: var(--run-bg); }
@media (min-width: 700px) {
  .schedule-list { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .schedule-list button { min-height: 53px; }
}
.today-shortcut,.next-use button { padding: 0; border: 0; background: transparent; cursor: pointer; }
button:focus-visible { outline: 2px solid var(--run-blue); outline-offset: 2px; }
.schedule-status { padding: 2px 6px; border-radius: 5px; font-weight: 600; font-size: 12px; }
.schedule-status--unknown { color: var(--run-ink); background: var(--run-bg); }
.schedule-status--available { color: #006154; background: #dff4ec; }
.schedule-status--unavailable { color: #9a2634; background: #fce8ed; }
.schedule-status--partially_available { color: #704a02; background: #fff2cb; }
.expand-schedule { min-height: 44px; padding: 7px 10px; margin-top: 4px; border: 1px solid var(--run-line); border-radius: 8px; color: var(--run-blue); background: white; }
</style>
