<template>
  <template v-if="isJapaneseConnection || visible">
    <div class="facility-map">
      <iframe :src="src" :title="title" loading="lazy" allowfullscreen referrerpolicy="no-referrer"></iframe>
    </div>
    <v-btn v-if="!isJapaneseConnection" class="map-toggle" variant="text" @click="visible = false">
      {{ english ? 'Hide Google Maps' : 'Google マップを閉じる' }}
    </v-btn>
  </template>
  <div v-else class="map-toggle">
    <p>{{ english ? 'Opening the map shares your IP address and browser information with Google, which may use cookies.' : '地図を表示するとIPアドレスとブラウザ情報がGoogleに送信され、Cookieが使用される場合があります。' }}</p>
    <v-btn variant="outlined" color="indigo" @click="visible = true">
      {{ english ? 'Show Google Maps' : 'Google マップを表示' }}
    </v-btn>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { isJapaneseConnection } from '@/services/privacy-consent';

defineProps<{ src: string; title: string }>();
const { locale } = useI18n();
const english = computed(() => locale.value === 'en');
const visible = ref(false);
</script>

<style scoped>
.facility-map { position: relative; width: 100%; max-width: 800px; padding-top: min(75%, 600px); margin: 0 auto 18px; overflow: hidden; border-radius: 8px; }
.facility-map iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
.map-toggle { margin: 0 0 12px; }
.map-toggle p { margin-bottom: 8px; }
@media (max-width: 700px) { .facility-map { padding-top: 90%; } }
</style>
