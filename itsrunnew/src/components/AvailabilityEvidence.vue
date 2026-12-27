<template>
  <details class="date-panel" @toggle="onToggle">
    <summary>
      <span class="official-information-label">{{ label }}</span>
      <span class="toggle">{{ english ? 'View details' : '詳細を見る' }}</span>
    </summary>
    <div class="availability-result">
      <strong>{{ unknown ? (english ? 'How to check' : '確認方法') : (english ? 'Sources' : '利用情報の根拠') }}</strong>
      <p v-if="unknown">{{ reason }}</p>
      <p v-else-if="hasBoard">{{ english ? 'Includes a reviewed photo of the noticeboard.' : '確認済みの現地掲示板の情報を含みます。' }}</p>
      <p v-else-if="posts.length">{{ english ? 'We supplement the official guidance with the schedule in the linked Instagram posts.' : '公式の利用案内に加え、Instagramの投稿に掲載された予定表で利用可否を確認しています。' }}</p>
      <p v-else-if="fixed">{{ english ? 'Based on the regular public hours in the official guidance.' : '公式の利用案内にある通常の開放ルールに基づいています。' }}</p>
      <p v-else-if="schedule">{{ english ? 'Based on the official schedule for this date.' : '公式の予定表で選択日の利用状況を確認しています。' }}</p>
      <a :href="official" @click="trackEvidence('evidence_official_click')" target="_blank" rel="noopener">{{ linkLabel }}<LinkIcon /></a>
      <a v-for="post in instagramPosts" :key="post.url" :href="post.url" @click="trackEvidence('evidence_instagram_click')" target="_blank" rel="noopener">
        <span>{{ english ? 'Supplementary schedule on Instagram' : '補足の予定表（Instagram）' }}
          <time :datetime="post.publishedAt">{{ english ? 'Posted ' : '' }}{{ post.publishedAt }}{{ english ? '' : ' 投稿' }}</time>
        </span><LinkIcon />
      </a>
      <small v-if="timestamp">{{ timeLabel }}{{ english ? ' (JST)' : '（日本時間）' }} {{ timestamp }}</small>
      <p v-if="!unknown">{{ english ? 'Check for last-minute changes before visiting.' : '当日の変更にご注意ください。' }}</p>
    </div>
  </details>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { TrackAvailability } from '../model/availability';
import { availabilitySourceTimestamp } from '../model/facility-schedule';
import { trackProductEvent } from '../services/analytics';
import LinkIcon from './LinkIcon.vue';

const props = defineProps<{ record: TrackAvailability; english: boolean; fallback: string }>();
const copy = (ja: string, en: string) => props.english ? en : ja;
const unknown = computed(() => props.record.status === 'unknown' && !props.record.reviewSlots);
const format = computed(() => props.record.source.publicationFormat);
const posts = computed(() => {
  const { supplement, additionalSupplements } = props.record.source;
  return unknown.value || !supplement ? [] : [supplement, ...(additionalSupplements ?? [])];
});
const fixed = computed(() => format.value === 'fixed_schedule' && props.record.status !== 'unavailable');
const schedule = computed(() => ['pdf', 'calendar_html', 'calendar_ics', 'calendar_json'].includes(format.value));
function onToggle(event: Event) {
  const panel = event.currentTarget as HTMLDetailsElement;
  if (panel.open && panel.isConnected) {
    trackEvidence(unknown.value ? 'availability_confirmation_open' : 'availability_evidence_open');
  }
}

const instagramPosts = computed(() => posts.value.filter(p => !p.url.includes('#board-')));
const hasBoard = computed(() => instagramPosts.value.length !== posts.value.length);
function trackEvidence(name: 'availability_evidence_open' | 'availability_confirmation_open' | 'evidence_official_click' | 'evidence_instagram_click') {
  const source = unknown.value ? 'confirmation' : instagramPosts.value.length ? 'official_with_instagram'
    : fixed.value ? 'official_rules' : schedule.value ? 'official_schedule' : 'official_guidance';
  trackProductEvent(name, {
    track_id: props.record.trackId,
    selected_date: props.record.date,
    availability_status: props.record.status,
    locale: props.english ? 'en' : 'ja',
    source,
  });
}

const label = computed(() => {
  if (unknown.value) return copy('要確認の理由・確認先', 'Why confirmation is needed');
  if (hasBoard.value) return copy('公式情報・現地掲示板','Official guidance + noticeboard');
  if (posts.value.length) return copy('公式情報・Instagram参照', 'Official guidance + Instagram');
  if (fixed.value) return copy('公式の開放ルール参照', 'Official opening rules');
  if (schedule.value) return copy('公式予定表参照', 'Official schedule');
  return copy('公式サイト参照', 'Official website');
});
const official = computed(() => {
  const { url, landingPageUrl } = props.record.source;
  if (unknown.value) return props.fallback;
  if (format.value === 'calendar_json' || format.value === 'calendar_ics') return landingPageUrl || props.fallback;
  return url || landingPageUrl || props.fallback;
});
const linkLabel = computed(() => {
  if (unknown.value) return copy('公式の確認先', 'Official contact and guidance');
  if (official.value.startsWith('https://x.com/')) return copy('公式Xの投稿', 'Official post on X');
  if (format.value === 'pdf' && /\.pdf(?:[?#]|$)/i.test(official.value)) return copy('公式資料（PDF）', 'Official document (PDF)');
  return schedule.value ? copy('公式の利用予定', 'Official schedule') : copy('公式の利用案内', 'Official guidance');
});
const reason = computed(() => {
  switch (props.record.unknownReason) {
    case 'source_stale': return copy('予定の有効期限が切れています。', 'The schedule has expired.');
    case 'fetch_failed': return copy('公式情報を取得できませんでした。', 'The official source could not be retrieved.');
    case 'phone_confirmation_required': return copy('施設への電話確認が必要です。', 'Call the facility to confirm.');
    case 'source_changed': return copy('公式資料が更新され、内容を確認中です。', 'The updated source needs review.');
    default: return copy('選択日の利用可否を確認できません。公式情報をご確認ください。', 'Check the official source for this date.');
  }
});
const timestamp = computed(() => {
  const value = availabilitySourceTimestamp(props.record);
  return value && new Intl.DateTimeFormat(props.english ? 'en-US' : 'ja-JP', {
    timeZone: 'Asia/Tokyo', dateStyle: 'medium', timeStyle: 'short',
  }).format(new Date(value));
});
const timeLabel = computed(() => props.record.unknownReason === 'fetch_failed'
  ? copy('取得を試みた日時', 'Retrieval attempted') : copy('公式情報の最終確認日時', 'Official source last checked'));
</script>

<style scoped>
.date-panel { border-top: 1px solid #ffffff50; margin-top: 12px; }
summary { cursor: pointer; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 10px; min-height: 44px; font-size: 13px; }
summary::-webkit-details-marker { display: none; }
.toggle { font-weight: 600; }
.toggle::after { content: ''; display: inline-block; border: solid currentColor; border-width: 0 2px 2px 0; width: 7px; height: 7px; margin: 0 4px 3px 9px; transform: rotate(45deg); }
details[open] .toggle::after { transform: rotate(225deg); margin-bottom: 0; }
.availability-result { padding: 14px; background: white; color: var(--run-ink); border-radius: 10px; font-size: 14px; }
a { display: flex; gap: 4px; align-items: center; min-height: 44px; color: var(--run-blue); }
time { display: block; font-size: 12px; }
small { display: block; color: var(--run-muted); }
</style>
