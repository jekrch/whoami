// The running "one in N" while the page reads the browser: it counts up the
// bits each finished probe gives away. It follows the real probes; nothing is
// slowed down for show. Shown by the page's loading screen when the page
// appears before the read is done (the intro was skipped or timed out).
import { computed, onUnmounted, ref, watch } from 'vue';
import { PROBES, TOTAL_BITS, UNIQUE_BITS, formatOneIn } from '../entropy';
import { useDigitalFingerprint } from './useDigitalFingerprint';
import { reducedMotion } from './useMotion';

/** The bar's full width, in bits: a little past whichever is larger. */
export const BITS_MAX = Math.max(UNIQUE_BITS, TOTAL_BITS) + 1;

export function useEntropyCount() {
  const { probes } = useDigitalFingerprint();
  const target = computed(() => PROBES.reduce((sum, p) => sum + (probes[p.key] ? p.bits : 0), 0));
  const bitsShown = ref(0);
  let raf = 0;
  watch(target, (to) => {
    cancelAnimationFrame(raf);
    if (reducedMotion()) { bitsShown.value = to; return; }
    const from = bitsShown.value;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / 450);
      bitsShown.value = from + (to - from) * (1 - (1 - p) ** 3);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }, { immediate: true });
  onUnmounted(() => cancelAnimationFrame(raf));

  return {
    bitsShown,
    oneInShown: computed(() => formatOneIn(bitsShown.value)),
    unique: computed(() => bitsShown.value >= UNIQUE_BITS),
  };
}
