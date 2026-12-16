<template>
  <!-- A 7×7 mirrored pattern drawn from the first 28 bits of the fingerprint hash.
       The same browser gets the same shape. -->
  <div class="group relative" :style="{ width: size + 'px' }">
    <div role="img" :aria-label="hash ? 'Pattern drawn from your fingerprint hash' : 'Fingerprint not ready'"
         class="grid grid-cols-7" :style="{ gap: gap + 'px' }">
      <span v-for="(on, i) in cells" :key="(hash || '') + i"
            class="aspect-square animate-rise rounded-[3px] transition-[background-color,box-shadow,transform] duration-300"
            :class="on ? 'bg-mint shadow-[0_0_12px_rgba(124,242,176,.35)] group-hover:shadow-[0_0_18px_rgba(124,242,176,.6)]' : 'bg-white/[0.05] group-hover:bg-white/[0.08]'"
            :style="{ animationDelay: (150 + i * 14) + 'ms' }"></span>
    </div>
    <!-- A scan line that passes over the pattern now and then. -->
    <span v-if="hash" class="glyph-scan" aria-hidden="true"></span>
  </div>
</template>

<style scoped>
/* A full-height box that slides down with the line drawn along its top edge:
   moving it by transform stays off the layout path, where animating top didn't. */
.glyph-scan {
  position: absolute;
  inset-inline: -6px;
  top: 0;
  bottom: 0;
  pointer-events: none;
  opacity: 0;
  animation: glyph-scan 5s 1.4s cubic-bezier(.45, 0, .55, 1) infinite;
}
.glyph-scan::before {
  content: '';
  position: absolute;
  inset-inline: 0;
  top: 0;
  height: 2px;
  border-radius: 2px;
  background: linear-gradient(90deg, transparent, #dcfdeb, transparent);
  box-shadow: 0 0 14px 2px rgba(124, 242, 176, 0.5);
}
@keyframes glyph-scan {
  0% { transform: translateY(0); opacity: 0; }
  6% { opacity: 0.9; }
  34% { transform: translateY(100%); opacity: 0.9; }
  40%, 100% { transform: translateY(100%); opacity: 0; }
}
</style>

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
