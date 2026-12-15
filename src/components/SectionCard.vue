<template>
  <section :id="id" class="glass overflow-hidden">
    <header class="border-b border-white/[0.07] px-4 pb-4 pt-5 sm:px-7 sm:pb-5 sm:pt-6">
      <p class="label flex items-center gap-2">
        <span class="text-mint">{{ num }}</span>
        <span>{{ tag }}</span>
        <slot name="status" />
      </p>
      <h2 class="mt-2 text-[22px] font-medium leading-tight tracking-[-0.02em] text-snow sm:text-[26px]">{{ title }}</h2>
      <p v-if="subtitle" class="mt-2 max-w-3xl text-[14px] leading-relaxed text-haze sm:text-[15px]">{{ subtitle }}</p>
    </header>
    <div class="px-4 py-5 sm:px-7 sm:py-6">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
defineProps<{
  id: string;
  num: string;
  tag: string;
  title: string;
  subtitle?: string;
}>();
</script>
