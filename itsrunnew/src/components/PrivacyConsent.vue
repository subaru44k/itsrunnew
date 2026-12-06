<template>
  <section v-if="showPrompt" ref="prompt" class="privacy-consent" tabindex="-1" role="dialog" aria-labelledby="privacy-consent-title" aria-live="polite">
    <div class="privacy-consent-inner">
      <div>
        <strong id="privacy-consent-title">{{ copy.title }}</strong>
        <p>{{ copy.message }} <router-link :to="privacyPath">{{ copy.details }}</router-link></p>
      </div>
      <div class="privacy-consent-actions">
        <v-btn color="indigo" variant="flat" @click="choose('granted')">{{ copy.accept }}</v-btn>
        <v-btn color="indigo" variant="outlined" @click="choose('denied')">{{ copy.decline }}</v-btn>
        <v-btn v-if="privacySettingsOpen && !showAnalyticsPrompt" variant="text" @click="closePrivacySettings">{{ copy.close }}</v-btn>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { closePrivacySettings, privacySettingsOpen, saveAnalyticsConsent, showAnalyticsPrompt } from '@/services/privacy-consent';

const { locale } = useI18n();
const isEnglish = computed(() => locale.value === 'en');
const prompt = ref<HTMLElement>();
const showPrompt = computed(() => showAnalyticsPrompt.value || privacySettingsOpen.value);
watch(privacySettingsOpen, open => {
  if (open) prompt.value?.focus();
}, { flush: 'post' });
const privacyPath = computed(() => isEnglish.value ? '/en/privacy' : '/privacy');
const copy = computed(() => isEnglish.value ? {
  title: 'Analytics preferences',
  message: 'Choose whether ItsRun may measure site usage with Google Analytics. You can change your choice anytime.',
  details: 'Privacy details', accept: 'Allow analytics', decline: 'Decline', close: 'Close',
} : {
  title: 'アクセス解析の設定',
  message: 'サイト改善のためにGoogle Analyticsで利用状況を計測するか選べます。設定はいつでも変更できます。',
  details: 'プライバシー詳細', accept: '解析に同意する', decline: '同意しない', close: '閉じる',
});

function choose(value: 'granted' | 'denied') {
  saveAnalyticsConsent(value);
}
</script>

<style scoped>
.privacy-consent { width: 100%; color: #212121; border-bottom: 1px solid #c5cae9; background: #f7f8ff; box-shadow: 0 3px 12px rgba(20, 30, 70, .1); }
.privacy-consent-inner { display: flex; width: min(100%, 1185px); padding: 12px 24px; margin-inline: auto; align-items: center; justify-content: space-between; gap: 16px; }
.privacy-consent p { margin: 4px 0 0; }
.privacy-consent-actions { display: flex; flex: 0 0 auto; flex-wrap: wrap; gap: 8px; }
@media (max-width: 699px) {
  .privacy-consent-inner { padding: 12px 10px; align-items: stretch; flex-direction: column; }
  .privacy-consent-actions .v-btn { flex: 1 1 auto; min-height: 44px; }
}
</style>
