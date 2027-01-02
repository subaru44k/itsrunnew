<template>
  <v-app :class="{ 'run-redesign': redesignedPage }">
    <v-navigation-drawer v-model="drawer" class="run-menu" temporary>
      <v-list class="pt-3 pa-0">
        <v-list-item :prepend-avatar="siteMark" :title="t('title')" />
      </v-list>
      <v-list density="compact">
        <v-list-group v-for="group in menuGroups" :key="group.title" :value="group.title">
          <template #activator="{ props }">
            <v-list-item v-bind="props" :title="group.title" />
          </template>
          <v-list-item
            v-for="item in group.items"
            :key="item.path"
            :title="item.title"
            @click="navigate(item.path)"
          />
        </v-list-group>
      </v-list>
    </v-navigation-drawer>

    <v-app-bar color="white" density="compact" flat class="run-header">
      <v-app-bar-nav-icon
        class="run-menu-toggle"
        :aria-label="locale === 'ja' ? 'メニュー' : 'Menu'"
        :aria-expanded="drawer"
        @click="drawer = !drawer"
      />
      <v-toolbar-title class="site-title">
        <a class="brand-link" :href="localizedPath('')" @click.prevent="navigate('')">
          <img :src="siteMark" width="32" height="32" alt="" />
          {{ t('title') }}
        </a>
      </v-toolbar-title>
      <v-spacer />
      <nav class="run-links" :aria-label="locale === 'ja' ? 'サイト内ナビゲーション' : 'Site navigation'">
        <RouterLink :to="localizedPath('')">{{ t('menu.find') }}</RouterLink>
        <v-menu v-for="group in desktopMenuGroups" :key="group.title">
          <template #activator="{ props }">
            <v-btn v-bind="props" variant="text" append-icon="mdi-chevron-down">{{ group.title }}</v-btn>
          </template>
          <v-list>
            <v-list-item v-for="item in group.items" :key="item.path" :title="item.title" :href="localizedPath(item.path)" @click.prevent="navigate(item.path)" />
          </v-list>
        </v-menu>
        <RouterLink :to="localizedPath('pace/marathon')">{{ locale === 'ja' ? 'マラソンペース表' : 'Marathon pace table' }}</RouterLink>
      </nav>
      <v-btn variant="outlined" class="language-button" @click="changeLanguage">
        {{ locale === 'ja' ? 'English' : '日本語' }}
      </v-btn>
    </v-app-bar>

    <v-main>
      <PrivacyConsent />
      <router-view />
    </v-main>

    <footer class="site-footer">
      <div class="footer-request">
        <strong class="subheading">{{ t('footer_1') }}<a href="https://twitter.com/itsrun_page">{{ t('footer_2') }}</a>{{ t('footer_3') }}</strong>
        <nav class="footer-links" :aria-label="t('footer_links.label')">
          <router-link :to="localizedPath('about')">{{ t('footer_links.about') }}</router-link>
          <router-link :to="localizedPath('privacy')">{{ t('footer_links.privacy') }}</router-link>
          <button v-if="privacyControlsEnabled" type="button" @click="openPrivacySettings">{{ t('footer_links.analytics') }}</button>
        </nav>
      </div>
      <div class="footer-copyright">&copy; 2019–{{ currentYear }} <strong>{{ t('title') }}</strong></div>
    </footer>
  </v-app>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import PrivacyConsent from '@/components/PrivacyConsent.vue';
import siteMark from '@/assets/site-mark.png';
import { openPrivacySettings, privacyControlsEnabled } from '@/services/privacy-consent';
import { ODA_TRACK_ID } from '@/model/tracks';

const drawer = ref(false);
const route = useRoute();
const router = useRouter();
const { t, locale } = useI18n();
const currentYear = new Date().getFullYear();
const redesignedPage = computed(() => /^(tracks|track-detail|course-detail)-(ja|en)$/.test(String(route.name)));

const menuGroups = computed(() => [
  { title: t('menu.tokyo'), items: [
    { title: t('menu.oda'), path: `tracks/${ODA_TRACK_ID}` },
    { title: t('menu.yume'), path: 'tracks/koto-yumenoshima-athletic-stadium' },
    { title: t('menu.komazawa'), path: 'tracks/komazawa-olympic-park-track' },
  ] },
  { title: t('menu.kanagawa'), items: [{ title: t('menu.todoroki'), path: 'tracks/todoroki-athletic-stadium' }] },
  { title: t('menu.find'), items: [{ title: t('menu.tracks'), path: '' }] },
  { title: t('menu.laptime'), items: [{ title: t('menu.marathon'), path: 'pace/marathon' }] },
  { title: t('menu.records'), items: [
    { title: t('menu.tanaka'), path: 'nozomiantena/index' },
    { title: t('menu.miura'), path: 'ryuji-miura/index' },
    { title: t('menu.ojiro-honda'), path: 'ojiro-honda/index' },
    { title: t('menu.yota-mashiko'), path: 'yota-mashiko/index' },
    { title: t('menu.haruki-niizuma'), path: 'haruki-niizuma/index' },
    { title: t('menu.rui-suzuki'), path: 'rui-suzuki/index' },
  ] },
]);

const desktopMenuGroups = computed(() => [
  { title: locale.value === 'ja' ? '競技場ガイド' : 'Track guides', items: menuGroups.value.slice(0, 2).flatMap(group => group.items) },
  menuGroups.value[4],
]);

function localizedPath(path: string, targetLocale = locale.value) {
  return targetLocale === 'en' ? `/en/${path}` : `/${path}`;
}

function navigate(path: string) {
  drawer.value = false;
  const routeLocation = { path: localizedPath(path) } as { path: string; query?: typeof route.query };
  if (path.startsWith('tracks/') && route.query.date) routeLocation.query = { date: route.query.date };
  void router.push(routeLocation);
}

function changeLanguage() {
  const withoutLanguage = route.path.replace(/^\/en\/?/, '').replace(/^\//, '');
  const nextLocale = locale.value === 'ja' ? 'en' : 'ja';
  void router.push({ path: localizedPath(withoutLanguage, nextLocale), query: route.query, hash: route.hash });
}
</script>
