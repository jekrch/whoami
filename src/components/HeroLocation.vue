<template>
  <section id="section-location" ref="root" class="glass reveal overflow-hidden" :class="{ 'is-revealed': revealed }">
    <h2 class="sr-only">Your apparent location</h2>
    <span class="hud" aria-hidden="true"></span>
    <div class="relative md:min-h-[480px]">
      <div class="h-[300px] sm:h-[380px] md:absolute md:inset-0 md:h-auto">
        <MapDisplay :latitude="userInfo.latitude ?? null" :longitude="userInfo.longitude ?? null" :zoom-level="HERO_ZOOM" fly-in :hold="isLoading || introPlaying" />
      </div>
      <!-- Darkens the map's edges so the glass panel reads. -->
      <div class="scanlines pointer-events-none absolute inset-x-0 top-0 h-[300px] shadow-[inset_0_0_90px_rgba(6,8,10,.85)] sm:h-[380px] md:inset-0 md:h-auto" aria-hidden="true"></div>

      <aside class="relative animate-rise [animation-delay:350ms] [animation-duration:.9s] border-t border-white/[0.07] px-4 py-5 sm:px-7 md:m-5 md:w-[370px] md:rounded-xl md:border md:border-white/10 md:bg-ink-900/75 md:px-5 md:py-5 md:backdrop-blur-xl">
        <p class="label flex items-center gap-2">
          <span class="text-mint">01</span> apparent location
          <span v-alarm="facts.tzMismatch" class="ml-auto flex items-center gap-1.5 normal-case tracking-normal" :class="statusClass">
            <span class="h-1.5 w-1.5 rounded-full bg-current" :class="{ 'animate-pulse2': locating }"></span>{{ status }}
          </span>
        </p>
        <p class="mt-3 text-[30px] font-medium leading-[1.1] tracking-[-0.03em] text-snow">
          <ScrambleText v-if="userInfo.city" :text="userInfo.city" :duration="900" :delay="500" redact />
          <template v-else-if="locating">Locating<span class="caret" aria-hidden="true"></span></template>
          <template v-else>Unknown</template>
        </p>
        <p v-if="regionLine" class="mt-1 text-[15px] text-haze">{{ regionLine }}</p>
        <p v-if="ipError" class="mt-2 text-[13px] text-rose-300">{{ ipError }}</p>

        <dl class="stagger mt-4">
          <LabelValueItem label="ip address" :value="userInfo.ipAddress" redact />
          <LabelValueItem label="network" :value="facts.ispName" redact />
          <LabelValueItem label="coordinates" :value="coords" redact />
          <LabelValueItem label="ip time zone" :value="userInfo.ipTimezone" />
          <LabelValueItem label="clock time zone" :value="facts.jsTz" :value-class="facts.tzMismatch ? 'text-rose-300' : ''" />
          <LabelValueItem label="vpn or proxy" :value="vpnText" :value-class="facts.vpnLikely ? 'text-mint-200' : ''" />
          <LabelValueItem v-if="local.summary.value" :label="facts.vpnLikely ? 'weather at exit' : 'weather'" :value="local.summary.value" />
          <LabelValueItem v-if="local.daylight.value" label="daylight" :value="local.daylight.value.short" />
        </dl>
        <p class="mt-3 text-[12.5px] leading-relaxed text-fog">
          From one lookup of your IP address, which any site can make without asking. It's usually right about the city.
          <a href="#section-permissions-lab" class="link" @click.prevent="go('section-permissions-lab')">Compare with your precise location</a>
        </p>
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import MapDisplay from './MapDisplay.vue';
import { HERO_ZOOM } from '../mapTiles';
import { introPlaying } from '../intro';
import ScrambleText from './ScrambleText.vue';
import { useInView } from '../composables/useMotion';
import LabelValueItem from './LabelValueItem.vue';
import { vAlarm } from '../directives/alarm';
import { useDigitalFingerprint } from '../composables/useDigitalFingerprint';
import { useInferences } from '../composables/useInferences';
import { useLocalContext } from '../composables/useLocalContext';

const { userInfo, ipError, isLoading } = useDigitalFingerprint();
const root = ref<HTMLElement | null>(null);
const revealed = useInView(root);
const inf = useInferences();
const facts = computed(() => inf.facts.value);
const local = useLocalContext();

const locating = computed(() => !userInfo.city && !ipError.value && isLoading.value);

const countryName = (code?: string) => {
  if (!code) return '';
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code; } catch { return code; }
};

const regionLine = computed(() => [userInfo.region, countryName(userInfo.country)].filter(Boolean).join(', '));

const coords = computed(() =>
  userInfo.latitude != null && userInfo.longitude != null
    ? `${userInfo.latitude.toFixed(4)}, ${userInfo.longitude.toFixed(4)}`
    : undefined);

const vpnText = computed(() => {
  if (!facts.value.ipOk) return undefined;
  return facts.value.vpnLikely ? 'likely' : 'not detected';
});

const status = computed(() => {
  if (locating.value) return 'looking up';
  if (ipError.value || !facts.value.ipOk) return 'lookup failed';
  if (facts.value.tzMismatch) return 'clock disagrees';
  return 'located';
});
const statusClass = computed(() => {
  if (locating.value) return 'text-fog';
  if (ipError.value || !facts.value.ipOk || facts.value.tzMismatch) return 'text-rose-300';
  return 'text-mint';
});

const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
</script>
