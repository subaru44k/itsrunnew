<template>
  <section class="course-status" :class="[`course-status--${result.status}`, { 'course-status--on-dark': onDark }]" aria-live="polite">
    <div class="course-status-heading">
      <strong>{{ label }}</strong>
      <time :datetime="targetDate">{{ targetDate }}</time>
    </div>
    <p>{{ result.reason[language] }}</p>
    <small v-if="result.checkedAt">{{ english ? 'Official information checked' : '公式情報の確認' }}: {{ checked }}</small>
    <a v-if="result.sourceUrl" :href="result.sourceUrl" target="_blank" rel="noopener">{{ english ? 'Restriction notice' : '利用制限の公式告知' }}<LinkIcon /></a>
  </section>
</template>
<script setup lang="ts">
import LinkIcon from './LinkIcon.vue';
import { computed } from 'vue';
import { localDateKey } from '../model/availability';
import { courseAvailability } from '../model/course-availability';
import { useCourseAvailability } from '../services/course-availability';
const props=defineProps<{ courseId: string; date?: string; english: boolean; onDark?: boolean }>();
const {document,now}=useCourseAvailability();
const language=computed(()=>props.english?'en':'ja');
const targetDate=computed(()=>props.date??localDateKey(now.value));
const result=computed(()=>courseAvailability(props.courseId,targetDate.value,document.value,now.value));
const label=computed(()=>({available:['利用可','Available'],partially_available:['一部利用可','Partly available'],unavailable:['利用不可','Unavailable'],unknown:['要確認','Needs confirmation']})[result.value.status][props.english?1:0]);
const checked=computed(()=>result.value.checkedAt?new Intl.DateTimeFormat(props.english?'en-US':'ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric'}).format(new Date(result.value.checkedAt)):'');
</script>
<style scoped>
.course-status {
  --status-background: #eceff1;
  --status-text: #3b4d65;
  --status-accent: #78909c;
  padding: 12px;
  margin: 12px 0;
  border-left: 4px solid var(--status-accent);
  border-radius: 6px;
  background: var(--status-background);
  color: var(--status-text);
}
.course-status--available {
  --status-background: #e0f2f1;
  --status-text: #00695c;
  --status-accent: #00897b;
}
.course-status--unavailable {
  --status-background: #ffebee;
  --status-text: #8e1717;
  --status-accent: #c62828;
}
.course-status--partially_available {
  --status-background: #fff8e1;
  --status-text: #7a4d00;
  --status-accent: #f9a825;
}
.course-status-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 9px; }
.course-status-heading strong { font-size: 15px; font-weight: 600; }
.course-status time,.course-status p,.course-status a { font-size: 13px; }
.course-status p { margin: 4px 0; }
.course-status small { display: block; }
.course-status a { display: inline-flex; min-height: 36px; align-items: center; }
.course-status--on-dark {
  margin-bottom: 0;
  border: 1px solid #ffffff47;
  border-radius: 10px;
  background: #15399f;
  color: #fff;
}
.course-status--on-dark strong {
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--status-background);
  color: var(--status-text);
}
.course-status--on-dark time,.course-status--on-dark small { color: #e4ecff; }
.course-status--on-dark a { color: #fff; text-decoration: underline; }
</style>
