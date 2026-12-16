<template>
  <SectionCard id="section-extensions" num="05" tag="extensions" title="Extensions we can see"
               subtitle="Many extensions inject code or markup into every page you open. Any site can look for those traces, and what you install says a lot about you.">
    <div v-if="items.length" class="grid grid-cols-1 gap-3 md:grid-cols-2">
      <article v-for="(ext, i) in items" :key="ext.id" :data-track="ext.name" class="tile animate-rise p-4 hover:border-mint/20" :style="{ animationDelay: i * 60 + 'ms' }">
        <span class="chip" :class="categoryClass[ext.category] || 'chip-low'">{{ categoryLabel[ext.category] || ext.category }}</span>
        <p class="mt-2 font-medium text-snow">{{ ext.name }}</p>
        <p class="mt-1 text-[14px] text-haze">{{ ext.inference }}</p>
        <p class="mt-2 break-words font-mono text-[12px] text-fog">{{ ext.evidence }}</p>
      </article>
    </div>
    <div v-else class="tile p-4">
      <p class="font-medium text-snow">None of the extensions we check for are showing.</p>
      <p class="mt-1 text-[14px] text-haze">Either you don't run them, or they're well-behaved. Real trackers check for thousands, not a dozen.</p>
    </div>

    <p class="mt-4 text-[12.5px] leading-relaxed text-fog">
      <span class="text-haze">We look for:</span> {{ state.probeNames.join(', ') }}, any wallet that answers an EIP-6963 request, and ad blockers.
      Some extensions only inject once you click into a text box, so try the typing test above and check back.
    </p>
  </SectionCard>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import SectionCard from './SectionCard.vue';
import { useExtensionDetection } from '../composables/useExtensionDetection';
import { useDigitalFingerprint } from '../composables/useDigitalFingerprint';

const { state } = useExtensionDetection();
const { security } = useDigitalFingerprint();

const items = computed(() => {
  const list: Array<{ id: string; name: string; category: string; inference: string; evidence: string }> = [...state.detected];
  if (security.adBlocker) {
    list.push({
      id: 'adblock', name: 'An ad or tracker blocker', category: 'privacy',
      inference: 'You don\'t like being tracked. Sites often respond with "please disable your ad blocker" walls.',
      evidence: 'A bait element with ad-like class names was hidden',
    });
  }
  return list;
});

const categoryLabel: Record<string, string> = {
  wallet: 'Crypto wallet', writing: 'Writing', password: 'Password manager', devtools: 'Developer tool',
  appearance: 'Appearance', browser: 'Browser', privacy: 'Privacy',
};
const categoryClass: Record<string, string> = {
  wallet: 'chip-medium', writing: 'chip-low', password: 'chip-good', devtools: 'chip-low',
  appearance: 'chip-low', browser: 'chip-medium', privacy: 'chip-good',
};
</script>
