<template>
  <SectionCard id="section-profile" num="02" tag="profile" title="Your profile"
               subtitle="What this page worked out in the first few seconds. You didn't type anything or click &quot;Allow&quot;.">
    <div class="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div ref="narrativeEl" class="flex-1 space-y-3 text-[18px] font-light leading-relaxed text-[#e9eef2] sm:text-[20px]">
        <p v-for="(line, i) in narrative" :key="i" class="animate-rise" :style="{ animationDelay: i * 90 + 'ms' }">{{ line }}</p>
      </div>

      <a ref="scoreTile" href="#section-score" data-track="your privacy score" @click.prevent="scrollTo('section-score')"
         class="tile group block shrink-0 animate-rise p-4 [animation-delay:300ms] hover:border-mint/25 hover:bg-white/[0.05] lg:w-56">
        <p class="label">privacy score</p>
        <p class="mt-1 font-mono text-[44px] font-medium leading-none tabular-nums" :class="scoreStyle">
          {{ shownScore }}<span class="text-[18px] text-fog">/100</span>
        </p>
        <p class="mt-2 text-[14px] font-medium" :class="scoreStyle">{{ score.grade }}</p>
        <p class="link mt-3 inline-block group-hover:text-mint-200">how to fix it <span class="inline-block transition-transform duration-300 group-hover:translate-y-0.5">↓</span></p>
      </a>
    </div>

    <h3 class="label mt-8 text-mint/90">what we inferred, and why</h3>
    <div ref="gridEl" class="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
      <article v-for="(inf, i) in inferences" :key="inf.id" :data-track="inf.claim"
               class="tile animate-rise p-4" :class="inf.sensitive ? 'border-rose-400/25' : ''"
               :style="{ animationDelay: Math.min(i, 10) * 50 + 'ms' }">
        <div class="mb-2 flex flex-wrap items-center gap-1.5">
          <span class="label mr-1">{{ inf.category }}</span>
          <span class="chip" :class="confidenceClass[inf.confidence]">{{ inf.confidence }} confidence</span>
          <span v-if="inf.sensitive" class="chip chip-high">sensitive</span>
          <span v-if="inf.live" class="chip chip-high"><span class="h-1.5 w-1.5 animate-pulse2 rounded-full bg-rose-400"></span>live</span>
        </div>
        <p class="font-medium leading-snug text-snow">{{ inf.claim }}</p>
        <p v-if="inf.detail" class="mt-1.5 text-[14px] text-haze">{{ inf.detail }}</p>
        <button v-if="inf.evidence.length" @click="toggle(inf.id)" :aria-expanded="open.has(inf.id)"
                class="link mt-1 inline-flex min-h-[40px] items-center gap-1.5">
          <svg class="h-3 w-3 transition-transform duration-300" :class="{ 'rotate-90': open.has(inf.id) }" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" /></svg>
          evidence ({{ inf.evidence.length }})
        </button>
        <Collapse :show="open.has(inf.id)">
          <ul class="space-y-1 pt-1">
            <li v-for="(e, j) in inf.evidence" :key="j" class="animate-rise break-words rounded-md border-l border-mint/40 bg-black/25 px-2.5 py-1.5 font-mono text-[12px] text-haze" :style="{ animationDelay: j * 40 + 'ms' }"><span class="mr-1.5 text-mint/60" aria-hidden="true">›</span>{{ e }}</li>
          </ul>
        </Collapse>
      </article>
    </div>

    <div v-if="segments.length" class="mt-8">
      <h3 class="label text-mint/90">how an ad network might label you</h3>
      <p class="mb-3 mt-1 text-[14px] text-haze">Data brokers sell audiences with labels like these. Advertisers buy them to decide who sees which ads and prices.</p>
      <div class="stagger flex flex-wrap gap-2">
        <span v-for="s in segments" :key="s" :data-track="`segment: ${s}`" class="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 font-mono text-[13px] text-[#e9eef2] transition-colors duration-300 hover:border-mint/30 hover:text-snow">{{ s }}</span>
      </div>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import SectionCard from './SectionCard.vue';
import Collapse from './Collapse.vue';
import { useInferences } from '../composables/useInferences';
import { useBelowFold, useCountUp, useInView } from '../composables/useMotion';

const live = useInferences();
const score = live.score;

// The narrative and the cards keep updating as you browse. They only take the
// update while their end is below the screen, so a new card or a rewrapped
// line never moves anything you're looking at.
const narrativeEl = ref<HTMLElement | null>(null);
const gridEl = ref<HTMLElement | null>(null);
const narrative = useBelowFold(() => live.narrative.value, narrativeEl);
const inferences = useBelowFold(() => live.inferences.value, gridEl);
const segments = useBelowFold(() => live.segments.value, gridEl);

const scoreTile = ref<HTMLElement | null>(null);
const shownScore = useCountUp(() => score.value.value, useInView(scoreTile), 1600);

const open = ref(new Set<string>());
const toggle = (id: string) => {
  const next = new Set(open.value);
  if (next.has(id)) next.delete(id); else next.add(id);
  open.value = next;
};

const confidenceClass = {
  high: 'chip-good',
  medium: 'chip-medium',
  low: 'chip-low',
};

const scoreStyle = computed(() => {
  const v = score.value.value;
  if (v >= 80) return 'text-mint';
  if (v >= 60) return 'text-amber-200';
  return 'text-rose-300';
});

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
</script>
