<template>
  <!-- A 7×7 mirrored pattern drawn from the first 28 bits of the fingerprint hash.
       The same browser gets the same shape. -->
  <div role="img" :aria-label="hash ? 'Pattern drawn from your fingerprint hash' : 'Fingerprint not ready'"
       class="grid grid-cols-7" :style="{ width: size + 'px', gap: gap + 'px' }">
    <span v-for="(on, i) in cells" :key="(hash || '') + i"
          class="aspect-square animate-rise rounded-[3px]"
          :class="on ? 'bg-mint shadow-[0_0_12px_rgba(124,242,176,.35)]' : 'bg-white/[0.05]'"
          :style="{ animationDelay: (150 + i * 14) + 'ms' }"></span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(defineProps<{ hash: string | null; size?: number; gap?: number }>(), { size: 196, gap: 5 });

const cells = computed(() => {
  const bits = props.hash ? parseInt(props.hash.slice(0, 7), 16) : 0;
  const out: boolean[] = [];
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
      const col = c < 4 ? c : 6 - c;
      out.push(!!props.hash && ((bits >> (r * 4 + col)) & 1) === 1);
    }
  }
  return out;
});
</script>
