<template>
  <div class="relative min-h-screen font-sans">
    <Backdrop />
    <TopBar :items="navItems" :active-id="activeSectionId" @go="go" />

    <div class="mx-auto max-w-[1180px] px-3 pb-32 sm:px-8">
      <header class="flex flex-wrap items-end justify-between gap-x-10 gap-y-6 px-1 pb-6 pt-8 sm:px-0 sm:pb-8 sm:pt-14">
        <div>
          <p class="mb-3 font-mono text-[12.5px] text-fog sm:text-[13px]" aria-hidden="true">
            <span class="text-mint">visitor</span><span class="text-white/30">@</span><span class="text-haze">{{ host }}</span><span class="text-white/30">:~$</span>&nbsp;<span class="text-[#e9eef2]">{{ prompt.typed.value }}</span><span v-if="!prompt.done.value" class="ml-px inline-block h-[1.05em] w-[0.55em] translate-y-[2px] bg-mint/80"></span>
          </p>
          <h1 class="glow text-[44px] font-medium leading-none tracking-[-0.045em] text-snow sm:text-[60px]"><ScrambleText text="whoami" :active="prompt.done.value" :duration="950" /><span class="caret" aria-hidden="true"></span></h1>
          <p class="mt-3 max-w-xl animate-rise text-[15px] text-haze [animation-delay:900ms] sm:text-[17px]">Everything this page worked out about you, without asking.</p>
        </div>
        <dl class="flex flex-wrap gap-x-8 gap-y-4 font-mono">
          <div class="animate-rise" style="animation-delay: 1000ms">
            <dt class="label">events logged</dt>
            <dd class="mt-1 text-[20px] tabular-nums text-snow">{{ tracker.state.entries.length }}</dd>
          </div>
          <div class="animate-rise" style="animation-delay: 1080ms">
            <dt class="label">fingerprint</dt>
            <dd class="mt-1 text-[20px] tabular-nums text-snow"><ScrambleText :text="fingerprint.hash ? fingerprint.hash.slice(0, 4) + '·' + fingerprint.hash.slice(4, 8) : '…'" :duration="800" :delay="1250" /></dd>
          </div>
          <div class="animate-rise" style="animation-delay: 1160ms">
            <dt class="label">privacy score</dt>
            <dd class="mt-1 text-[20px] tabular-nums">
              <a v-if="!isLoading" href="#section-score" @click.prevent="go('section-score')" class="text-snow underline decoration-white/20 underline-offset-4 transition-colors hover:decoration-mint">{{ shownScore }}<span class="text-fog">/100</span></a>
              <span v-else class="text-snow">…</span>
            </dd>
          </div>
        </dl>
      </header>

      <main class="flex flex-col gap-5 sm:gap-8">
        <HeroLocation />

        <section v-if="isLoading" class="glass relative flex flex-col items-start overflow-hidden px-5 py-7 sm:px-7" aria-live="polite">
          <p class="label"><span class="text-mint">02–12</span> <span class="text-white/20" aria-hidden="true">/</span> reading</p>
          <p class="mt-2 text-[22px] font-medium tracking-[-0.02em] text-snow">Reading your browser<span class="caret" aria-hidden="true"></span></p>
          <p class="mt-2 text-[14px] text-haze">Fonts, graphics, audio, screen, network and your IP address. This takes a second or two.</p>
          <ul class="mt-5 w-full space-y-1.5 font-mono text-[12.5px]" aria-hidden="true">
            <li v-for="(probe, i) in probes" :key="probe[0]" class="flex animate-rise gap-3" :style="{ animationDelay: 120 + i * 110 + 'ms' }">
              <span class="w-3 text-mint">{{ SPIN[(spin + i) % SPIN.length] }}</span>
              <span class="w-16 shrink-0 text-haze">{{ probe[0] }}</span>
              <span class="truncate text-fog">{{ probe[1] }}</span>
            </li>
          </ul>
          <div class="mt-6 h-px w-full overflow-hidden bg-white/[0.06]" aria-hidden="true">
            <div class="h-full w-1/3 animate-[scan-x_1.4s_cubic-bezier(.4,0,.2,1)_infinite] bg-gradient-to-r from-transparent via-mint to-transparent"></div>
          </div>
        </section>

        <template v-else>
          <ProfileSection />
          <BehaviorSection />
          <DeviceSignals />
          <ExtensionsSection />
          <LeakTest />
          <PermissionLab />
          <FingerprintSection />
          <AdAuction />
          <SessionReplay />
          <RawData />
          <PrivacyScore />
        </template>
      </main>

      <footer class="flex flex-col items-center gap-3 pb-6 pt-14 text-center">
        <a href="https://www.github.com/jekrch/whoami" target="_blank" rel="noopener noreferrer"
           class="btn-ghost h-11 w-11 min-h-0 px-0" aria-label="Source code on GitHub">
          <svg class="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path fill-rule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" clip-rule="evenodd" />
          </svg>
        </a>
        <p class="font-mono text-[12px] text-fog">whoami · a browser fingerprinting demo · &copy; {{ new Date().getFullYear() }}</p>
        <p class="hidden font-mono text-[11.5px] text-fog/80 lg:block">type a section number (<kbd class="kbd">1</kbd>–<kbd class="kbd">12</kbd>) to jump to it</p>
      </footer>
    </div>

    <LiveLog />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import Backdrop from './Backdrop.vue';
import TopBar from './TopBar.vue';
import HeroLocation from './HeroLocation.vue';
import ProfileSection from './ProfileSection.vue';
import BehaviorSection from './BehaviorSection.vue';
import DeviceSignals from './DeviceSignals.vue';
import AdAuction from './AdAuction.vue';
import SessionReplay from './SessionReplay.vue';
import ExtensionsSection from './ExtensionsSection.vue';
import LeakTest from './LeakTest.vue';
import PermissionLab from './PermissionLab.vue';
import FingerprintSection from './FingerprintSection.vue';
import RawData from './RawData.vue';
import PrivacyScore from './PrivacyScore.vue';
import LiveLog from './LiveLog.vue';
import ScrambleText from './ScrambleText.vue';
import { useDigitalFingerprint } from '../composables/useDigitalFingerprint';
import { useBehaviorTracker } from '../composables/useBehaviorTracker';
import { useExtensionDetection } from '../composables/useExtensionDetection';
import { useDeviceSignals } from '../composables/useDeviceSignals';
import { useLocalContext } from '../composables/useLocalContext';
import { useInferences } from '../composables/useInferences';
import { useCountUp, useTypewriter } from '../composables/useMotion';

// Start watching right away, so the log covers the loading screen too.
const tracker = useBehaviorTracker();
useExtensionDetection();
useDeviceSignals();
useLocalContext();

const { isLoading, fingerprint } = useDigitalFingerprint();
const { score } = useInferences();

const host = location.hostname || 'localhost';
const prompt = useTypewriter('./whoami --all', { delay: 250, speed: 42 });
const shownScore = useCountUp(() => score.value.value, computed(() => !isLoading.value), 1600);

// A boot log for the loading screen: what is being read, each with a spinner.
const SPIN = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
const probes = [
  ['canvas', 'drawing hidden text and shapes'],
  ['webgl', 'asking the GPU for its name'],
  ['audio', 'rendering a silent waveform'],
  ['fonts', 'measuring 60+ typefaces'],
  ['screen', 'size, depth, pixel ratio'],
  ['network', 'connection type and IP lookup'],
];
const spin = ref(0);
let spinTimer: number | undefined;
watch(isLoading, (loading) => {
  window.clearInterval(spinTimer);
  if (loading) spinTimer = window.setInterval(() => { spin.value++; }, 90);
}, { immediate: true });

const navItems = [
  { id: 'section-location', num: '01', label: 'location' },
  { id: 'section-profile', num: '02', label: 'profile' },
  { id: 'section-behavior', num: '03', label: 'behavior' },
  { id: 'section-tells', num: '04', label: 'tells' },
  { id: 'section-extensions', num: '05', label: 'extensions' },
  { id: 'section-leak', num: '06', label: 'leak test' },
  { id: 'section-permissions-lab', num: '07', label: 'permissions' },
  { id: 'section-fingerprint', num: '08', label: 'fingerprint' },
  { id: 'section-auction', num: '09', label: 'ad auction' },
  { id: 'section-replay', num: '10', label: 'replay' },
  { id: 'section-raw', num: '11', label: 'raw data' },
  { id: 'section-score', num: '12', label: 'what to do' },
];

const activeSectionId = ref(navItems[0].id);

// Number keys jump to sections, matching the numbers in the nav. Two digits
// typed quickly make one number: "1" waits a moment in case "0"–"2" follows.
let digits = '';
let digitTimer: number | undefined;
const jumpTo = (n: number) => { if (n >= 1 && n <= navItems.length) go(navItems[n - 1].id); };
const onKey = (e: KeyboardEvent) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
  const t = e.target as HTMLElement | null;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (!/^[0-9]$/.test(e.key)) return;
  window.clearTimeout(digitTimer);
  const next = digits + e.key;
  if (Number(next) < 1 || Number(next) > navItems.length) {
    // Not a section on its own: start over from this key.
    digits = '';
    if (e.key === '0' || Number(e.key) > navItems.length) return;
    return onKey(e);
  }
  e.preventDefault();
  digits = next;
  if (Number(digits) * 10 > navItems.length) {
    jumpTo(Number(digits));
    digits = '';
  } else {
    digitTimer = window.setTimeout(() => { jumpTo(Number(digits)); digits = ''; }, 450);
  }
};
let observer: IntersectionObserver | null = null;

// The URL carries #section-… only while you're in that section. Scrolling it
// out of the upper part of the screen clears it, so a copied link never points
// somewhere stale.
let hashRaf = 0;
const clearStaleHash = () => {
  hashRaf = 0;
  if (landing || isLoading.value) return;
  const hash = location.hash.slice(1);
  if (!hash || !navItems.some(i => i.id === hash)) return;
  const el = document.getElementById(hash);
  if (!el) return;
  const r = el.getBoundingClientRect();
  const stillHere = r.bottom > 130 && r.top < window.innerHeight * 0.6;
  if (!stillHere) history.replaceState(null, '', location.pathname + location.search);
};
// A hash typed into the address bar, or an in-page link, jumps like the nav does.
const onHashChange = () => {
  const id = location.hash.slice(1);
  const el = document.getElementById(id);
  if (!el || !navItems.some(i => i.id === id)) return;
  land(id);
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
const onPageScroll = () => {
  if (!hashRaf) hashRaf = requestAnimationFrame(clearStaleHash);
};

// While a jump is scrolling, the sections it passes on the way don't count.
// The jump has landed at scrollend, or, where that event isn't supported,
// once scrolling has been quiet for a moment.
let landing: string | null = null;
let stopLanding: (() => void) | null = null;
const land = (id: string) => {
  stopLanding?.();
  landing = id;
  activeSectionId.value = id;
  let timer = 0;
  const finish = () => {
    window.clearTimeout(timer);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('scrollend', finish);
    if (landing === id) landing = null;
    stopLanding = null;
  };
  const onScroll = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(finish, 400);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('scrollend', finish);
  // If the page never scrolls (already in place), land anyway.
  timer = window.setTimeout(finish, 400);
  stopLanding = finish;
};

const go = (id: string) => {
  const el = document.getElementById(id);
  if (!el) return;
  history.replaceState(null, '', '#' + id);
  land(id);
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const observe = () => {
  observer?.disconnect();
  // A section is "active" while it crosses a band a little above the middle of the screen.
  observer = new IntersectionObserver((entries) => {
    const hit = entries.find(e => e.isIntersecting);
    if (!hit || landing) return;
    activeSectionId.value = hit.target.id;
  }, { rootMargin: '-35% 0px -55% 0px', threshold: 0 });
  for (const item of navItems) {
    const el = document.getElementById(item.id);
    if (el) observer.observe(el);
  }
};

watch(isLoading, (loading) => {
  nextTick(() => {
    observe();
    if (!loading && location.hash) {
      const id = location.hash.slice(1);
      const el = document.getElementById(id);
      if (el && navItems.some(i => i.id === id)) {
        land(id);
        el.scrollIntoView();
      }
    }
  });
});

onMounted(() => {
  observe();
  window.addEventListener('keydown', onKey);
  window.addEventListener('scroll', onPageScroll, { passive: true });
  window.addEventListener('hashchange', onHashChange);
});
onUnmounted(() => {
  observer?.disconnect();
  stopLanding?.();
  window.clearInterval(spinTimer);
  window.clearTimeout(digitTimer);
  window.removeEventListener('keydown', onKey);
  window.removeEventListener('scroll', onPageScroll);
  window.removeEventListener('hashchange', onHashChange);
  cancelAnimationFrame(hashRaf);
});
</script>
