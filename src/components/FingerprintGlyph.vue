<template>
  <!-- A 7×7 mirrored pattern drawn from the first 28 bits of the fingerprint hash.
       The same browser gets the same shape. With a mouse it tilts toward the
       pointer, with a sheen across it, like a holographic badge. -->
  <div class="glyph-stage" :style="{ width: size + 'px' }" data-target="fingerprint pattern"
       @pointermove="onMove" @pointerleave="reset">
    <div class="group relative" :class="{ 'is-live': live }" :style="tilt">
      <div role="img" :aria-label="hash ? 'Pattern drawn from your fingerprint hash' : 'Fingerprint not ready'"
           class="grid grid-cols-7" :style="{ gap: gap + 'px' }">
        <span v-for="(on, i) in cells" :key="(hash || '') + i"
              class="aspect-square animate-rise rounded-[3px] transition-[background-color,box-shadow,transform] duration-300"
              :class="on ? 'bg-mint shadow-[0_0_12px_rgba(124,242,176,.35)] group-hover:shadow-[0_0_18px_rgba(124,242,176,.6)]' : 'bg-white/[0.05] group-hover:bg-white/[0.08]'"
              :style="{ animationDelay: (150 + i * 14) + 'ms' }"></span>
      </div>
      <!-- A scan line that passes over the pattern now and then. -->
      <span v-if="hash" class="glyph-scan" aria-hidden="true"></span>
      <span class="glyph-sheen" aria-hidden="true"></span>
    </div>
  </div>
</template>

<style scoped>
.glyph-stage {
  perspective: 700px;
}
.glyph-stage > div {
  transition: transform .6s cubic-bezier(.2,.7,.2,1);
}
.glyph-stage > div.is-live {
  transition: transform .1s linear;
}
.glyph-sheen {
  position: absolute;
  inset: -4px;
  border-radius: 6px;
  pointer-events: none;
  background: radial-gradient(160px circle at var(--sx, 50%) var(--sy, 50%), rgba(220, 253, 235, 0.2), transparent 65%);
  opacity: 0;
  transition: opacity .35s;
}
.is-live > .glyph-sheen {
  opacity: 1;
}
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
import { computed, ref } from 'vue';
import { glyphCells } from '../entropy';
import { reducedMotion } from '../composables/useMotion';

const props = withDefaults(defineProps<{ hash: string | null; size?: number; gap?: number }>(), { size: 196, gap: 5 });

const cells = computed(() => glyphCells(props.hash));

const MAX_DEG = 12;
const live = ref(false);
const tilt = ref<Record<string, string>>({});
const onMove = (e: PointerEvent) => {
  if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
  if (reducedMotion()) return;
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
  live.value = true;
  tilt.value = {
    transform: `rotateY(${((x - 0.5) * 2 * MAX_DEG).toFixed(2)}deg) rotateX(${((0.5 - y) * 2 * MAX_DEG).toFixed(2)}deg)`,
    '--sx': `${(x * 100).toFixed(1)}%`,
    '--sy': `${(y * 100).toFixed(1)}%`,
  };
};
const reset = () => {
  live.value = false;
  tilt.value = {};
};
</script>
