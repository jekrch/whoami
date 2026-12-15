<template>
  <div class="relative min-h-screen font-sans">
    <Backdrop />
    <TopBar :items="navItems" :active-id="activeSectionId" @go="go" />

    <div class="mx-auto max-w-[1180px] px-3 pb-32 sm:px-8">
      <header class="flex flex-wrap items-end justify-between gap-x-10 gap-y-6 px-1 pb-6 pt-8 sm:px-0 sm:pb-8 sm:pt-14">
        <div>
          <h1 class="text-[44px] font-medium leading-none tracking-[-0.045em] text-snow sm:text-[60px]">whoami<span class="caret" aria-hidden="true"></span></h1>
          <p class="mt-3 max-w-xl text-[15px] text-haze sm:text-[17px]">Everything this page worked out about you, without asking.</p>
        </div>
        <dl class="flex flex-wrap gap-x-8 gap-y-4 font-mono">
          <div>
            <dt class="label">events logged</dt>
            <dd class="mt-1 text-[20px] tabular-nums text-snow">{{ tracker.state.entries.length }}</dd>
          </div>
          <div>
            <dt class="label">fingerprint</dt>
            <dd class="mt-1 text-[20px] tabular-nums text-snow">{{ fingerprint.hash ? fingerprint.hash.slice(0, 4) + '·' + fingerprint.hash.slice(4, 8) : '…' }}</dd>
          </div>
          <div>
            <dt class="label">privacy score</dt>
            <dd class="mt-1 text-[20px] tabular-nums">
              <a v-if="!isLoading" href="#section-score" @click.prevent="go('section-score')" class="text-snow underline decoration-white/20 underline-offset-4 hover:decoration-mint">{{ score.value }}<span class="text-fog">/100</span></a>
              <span v-else class="text-snow">…</span>
            </dd>
          </div>
        </dl>
      </header>

      <main class="flex flex-col gap-5 sm:gap-8">
        <HeroLocation />

        <section v-if="isLoading" class="glass flex flex-col items-start gap-2 px-5 py-8 sm:px-7" aria-live="polite">
          <p class="label"><span class="text-mint">02–09</span> reading</p>
          <p class="text-[22px] font-medium tracking-[-0.02em] text-snow">Reading your browser<span class="caret" aria-hidden="true"></span></p>
          <p class="text-[14px] text-haze">Fonts, graphics, audio, screen, network and your IP address. This takes a second or two.</p>
        </section>

        <template v-else>
          <ProfileSection />
          <BehaviorSection />
          <ExtensionsSection />
          <LeakTest />
          <PermissionLab />
          <FingerprintSection />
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
      </footer>
    </div>

    <LiveLog />
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import Backdrop from './Backdrop.vue';
import TopBar from './TopBar.vue';
import HeroLocation from './HeroLocation.vue';
import ProfileSection from './ProfileSection.vue';
import BehaviorSection from './BehaviorSection.vue';
import ExtensionsSection from './ExtensionsSection.vue';
import LeakTest from './LeakTest.vue';
import PermissionLab from './PermissionLab.vue';
import FingerprintSection from './FingerprintSection.vue';
import RawData from './RawData.vue';
import PrivacyScore from './PrivacyScore.vue';
import LiveLog from './LiveLog.vue';
import { useDigitalFingerprint } from '../composables/useDigitalFingerprint';
import { useBehaviorTracker } from '../composables/useBehaviorTracker';
import { useExtensionDetection } from '../composables/useExtensionDetection';
import { useInferences } from '../composables/useInferences';

// Start watching right away, so the log covers the loading screen too.
const tracker = useBehaviorTracker();
useExtensionDetection();

const { isLoading, fingerprint } = useDigitalFingerprint();
const { score } = useInferences();

const navItems = [
  { id: 'section-location', num: '01', label: 'location' },
  { id: 'section-profile', num: '02', label: 'profile' },
  { id: 'section-behavior', num: '03', label: 'behavior' },
  { id: 'section-extensions', num: '04', label: 'extensions' },
  { id: 'section-leak', num: '05', label: 'leak test' },
  { id: 'section-permissions-lab', num: '06', label: 'permissions' },
  { id: 'section-fingerprint', num: '07', label: 'fingerprint' },
  { id: 'section-raw', num: '08', label: 'raw data' },
  { id: 'section-score', num: '09', label: 'what to do' },
];

const activeSectionId = ref(navItems[0].id);
let observer: IntersectionObserver | null = null;

const go = (id: string) => {
  const el = document.getElementById(id);
  if (!el) return;
  history.replaceState(null, '', '#' + id);
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  activeSectionId.value = id;
};

const observe = () => {
  observer?.disconnect();
  // A section is "active" while it crosses a band a little above the middle of the screen.
  observer = new IntersectionObserver((entries) => {
    const hit = entries.find(e => e.isIntersecting);
    if (hit) activeSectionId.value = hit.target.id;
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
      if (navItems.some(i => i.id === id)) document.getElementById(id)?.scrollIntoView();
    }
  });
});

onMounted(observe);
onUnmounted(() => observer?.disconnect());
</script>
