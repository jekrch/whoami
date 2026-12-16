<template>
  <SectionCard id="section-score" num="12" tag="what to do" title="What to do about it"
               subtitle="Every finding on this page, ranked by how much it exposes you, with a specific fix. Change something, then re-scan to see your score move.">
    <div class="mb-6 flex flex-col gap-6 sm:flex-row sm:items-center">
      <div ref="ring" class="relative mx-auto h-36 w-36 shrink-0 sm:mx-0">
        <svg viewBox="0 0 120 120" class="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="60" cy="60" r="56" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1" stroke-dasharray="2 5" class="origin-center animate-[spin_40s_linear_infinite]" />
          <circle cx="60" cy="60" r="48" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="6" />
          <circle cx="60" cy="60" r="48" fill="none" :stroke="ringColor" stroke-width="6" stroke-linecap="round"
                  :stroke-dasharray="circumference" :stroke-dashoffset="circumference * (1 - shown / 100)"
                  :style="{ filter: `drop-shadow(0 0 6px ${ringColor})`, transition: 'stroke .6s' }" />
        </svg>
        <div class="absolute inset-0 flex flex-col items-center justify-center">
          <span class="font-mono text-[36px] font-medium leading-none tabular-nums text-snow">{{ shown }}</span>
          <span class="label mt-1">of 100</span>
        </div>
      </div>
      <div>
        <p v-alarm="score.value < 40" class="w-fit text-[24px] font-medium tracking-[-0.02em]" :style="{ color: ringColor }">{{ score.grade }}</p>
        <p class="mt-1 max-w-lg text-[14px] text-haze">
          {{ exposures.length }} exposure{{ exposures.length === 1 ? '' : 's' }} found{{ highCount ? `, ${highCount} of them serious` : '' }}.
          The score is a rough guide, not an audit: it counts what this page could see.
        </p>
        <button @click="rescan" class="btn mt-3">I changed something. Re-scan.</button>
      </div>
    </div>

    <ol class="space-y-3">
      <li v-for="(e, i) in sorted" :key="e.id" :data-track="e.title" class="tile group animate-rise p-4" :style="{ animationDelay: Math.min(i, 10) * 50 + 'ms' }">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-4">
          <span v-alarm="i === 0 && e.severity === 'high'" class="chip w-fit shrink-0" :class="severityClass[e.severity]">{{ e.severity }}</span>
          <div class="min-w-0">
            <p class="font-medium text-snow">{{ e.title }}</p>
            <p class="mt-1 text-[14px] text-haze">{{ e.detail }}</p>
            <p class="mt-2 text-[14px] text-mint-100"><span class="font-mono text-mint">fix <span class="inline-block transition-transform duration-300 group-hover:translate-x-1">→</span></span> {{ e.fix }}</p>
          </div>
        </div>
      </li>
    </ol>

    <div v-if="strengths.length" class="mt-8">
      <h3 class="label mb-3 text-mint/90">what you're already doing right</h3>
      <ul class="stagger grid grid-cols-1 gap-2 md:grid-cols-2">
        <li v-for="s in strengths" :key="s.id" class="flex gap-3 rounded-lg border border-mint/20 bg-mint/[0.05] px-3 py-2.5">
          <span class="mt-0.5 font-mono text-mint" aria-hidden="true">✓</span>
          <div>
            <p class="text-[14px] text-snow">{{ s.title }}</p>
            <p class="text-[12.5px] text-haze">{{ s.detail }}</p>
          </div>
        </li>
      </ul>
    </div>

    <div class="tile mt-8 p-4 sm:p-5">
      <h3 class="font-medium text-snow">The biggest single change</h3>
      <p class="mt-2 text-[14px] leading-relaxed text-haze">
        Most of this page works because your browser is unique. The browsers that fight back make you look like everyone else:
        <strong class="font-medium text-snow">Tor Browser</strong> and <strong class="font-medium text-snow">Mullvad Browser</strong> make all their users look identical,
        <strong class="font-medium text-snow">Brave</strong> randomizes what trackers read,
        and <strong class="font-medium text-snow">Firefox</strong> with uBlock Origin and strict tracking protection is a good everyday middle ground.
        Then use fewer extensions, and treat every permission prompt as a real decision.
      </p>
      <p class="mt-3 text-[14px] leading-relaxed text-haze">
        This page also remembers your visits, in two places: localStorage and IndexedDB. Clearing just one doesn't work, because the other restores it.
        Clearing <em class="not-italic text-snow">all</em> site data for this domain resets it. Trackers that use this trick often add a third copy on their own server, which no browser setting can clear.
      </p>
    </div>

    <ShareCard class="mt-8" />
  </SectionCard>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import SectionCard from './SectionCard.vue';
import ShareCard from './ShareCard.vue';
import { vAlarm } from '../directives/alarm';
import { useInferences } from '../composables/useInferences';
import { useCountUp, useInView } from '../composables/useMotion';

const { exposures, strengths, score } = useInferences();

const ring = ref<HTMLElement | null>(null);
const shown = useCountUp(() => score.value.value, useInView(ring), 1800);

const circumference = 2 * Math.PI * 48;
const order = { high: 0, medium: 1, low: 2 };
const sorted = computed(() => [...exposures.value].sort((a, b) => order[a.severity] - order[b.severity]));
const highCount = computed(() => exposures.value.filter(e => e.severity === 'high').length);

const ringColor = computed(() => {
  const v = score.value.value;
  return v >= 80 ? '#7cf2b0' : v >= 60 ? '#fde68a' : '#fda4af';
});

const severityClass = {
  high: 'chip-high',
  medium: 'chip-medium',
  low: 'chip-low',
};

const rescan = () => window.location.reload();
</script>
