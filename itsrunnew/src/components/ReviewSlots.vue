<template>
  <span class="review-slots" :class="{ compact }">
    <span v-for="(code, i) in slots" :key="i" :class="code === 'A' ? 'open' : code === '?' ? 'unknown' : 'blocked'">
      <span>{{ (english ? ['Morning', 'Afternoon', 'Evening'] : ['午前', '午後', '夜間'])[i] }}</span>
      <span v-if="!compact">{{ ['09:00–12:00', '13:00–17:00', '18:00–21:00'][i] }}</span>
      <b>{{ labels[code][english ? 1 : 0] }}</b>
    </span>
  </span>
</template>
<script setup lang="ts">
defineProps<{ slots: string; english: boolean; compact?: boolean }>();
const labels: Record<string, string[]> = {
  A: ['一般開放', 'Open'], '?': ['要確認', 'Confirm'], L: ['利用不可（貸切）', 'Unavailable (reserved)'],
  M: ['利用不可（整備）', 'Unavailable (maintenance)'], C: ['利用不可（休場）', 'Closed'],
  P: ['利用不可', 'Unavailable'],
};
</script>
<style scoped>
.review-slots { display:grid; width:100%; gap:4px; margin:8px 0; font-size:13px; font-variant-numeric:tabular-nums; }
.review-slots > span { display:flex; align-items:center; gap:4px 8px; flex-wrap:wrap; padding:6px 8px; border-radius:6px; }
.review-slots b { margin-inline-start:auto; font-weight:600; }
.blocked { background:#fff0ec; color:#922f21 }
.unknown { background:#f0f2f5; color:#445163 }
.open { background:#e2f6ed; color:#075941 }
.compact { grid-column:1/-1; margin:0; gap:2px; font-size:12px; }
.compact > span { padding:3px 7px; }
</style>
