<template>
  <section :id="id" ref="root" class="glass spotlight reveal overflow-hidden" :class="{ 'is-revealed': revealed }">
    <span class="hud" aria-hidden="true"></span>
    <span class="sweep" aria-hidden="true"></span>
    <header class="relative border-b border-white/[0.07] px-4 pb-4 pt-5 sm:px-7 sm:pb-5 sm:pt-6">
      <p class="label flex items-center gap-2">
        <span class="text-mint">{{ num }}</span>
        <span class="text-white/20" aria-hidden="true">/</span>
        <span>{{ tag }}</span>
        <slot name="status" />
      </p>
      <h2 :data-title="title" class="mt-2 text-[22px] font-medium leading-tight tracking-[-0.02em] text-snow sm:text-[26px]">
        <ScrambleText :text="title" :active="revealed" />
      </h2>
      <p v-if="subtitle" class="mt-2 max-w-3xl animate-rise text-[14px] leading-relaxed text-haze [animation-delay:250ms] sm:text-[15px]">{{ subtitle }}</p>
      <span class="rule" aria-hidden="true"></span>
    </header>
    <div class="px-4 py-5 sm:px-7 sm:py-6">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import ScrambleText from './ScrambleText.vue';
import { useInView } from '../composables/useMotion';

defineProps<{
  id: string;
  num: string;
  tag: string;
  title: string;
  subtitle?: string;
}>();

const root = ref<HTMLElement | null>(null);
const revealed = useInView(root);
</script>
