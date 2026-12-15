// Small motion helpers shared by the page. Every one of them settles instantly
// when the visitor asks for reduced motion.
import { onMounted, onUnmounted, reactive, ref, shallowRef, watch, type Ref } from 'vue';

export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- In view --------------------------------------------------------------
// One shared observer for everything that waits to be scrolled to.
const onSeen = new WeakMap<Element, () => void>();
let io: IntersectionObserver | null = null;
const observer = () =>
  (io ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) if (e.isIntersecting) onSeen.get(e.target)?.();
    },
    // Fires once the element's top is a little way into the screen.
    { rootMargin: '0px 0px -12% 0px', threshold: 0 },
  ));

/** True once the element has scrolled into view. It never goes back to false. */
export function useInView(target: Ref<Element | null>) {
  const seen = ref(false);
  let el: Element | null = null;
  onMounted(() => {
    el = target.value;
    if (!el || typeof IntersectionObserver === 'undefined' || reducedMotion()) {
      seen.value = true;
      return;
    }
    const node = el;
    onSeen.set(node, () => {
      seen.value = true;
      observer().unobserve(node);
      onSeen.delete(node);
    });
    observer().observe(node);
  });
  onUnmounted(() => {
    if (!el) return;
    io?.unobserve(el);
    onSeen.delete(el);
  });
  return seen;
}

// ---- Held off screen ------------------------------------------------------
/**
 * A copy of `source` that only takes new values while `target` is on screen.
 * Live content that grows or rewraps above the reader pushes the whole page
 * down, and browsers without scroll anchoring (Safari, so every iPhone) show
 * that as a jump mid-scroll. Holding the old value until it's back in view
 * keeps those changes where the reader can see them.
 */
export function useHeldOffscreen<T>(source: () => T, target: Ref<Element | null>): Ref<T> {
  const held = shallowRef(source()) as Ref<T>;
  let visible = true;
  let watcher: IntersectionObserver | null = null;
  watch(source, (v) => { if (visible) held.value = v; });
  onMounted(() => {
    if (!target.value || typeof IntersectionObserver === 'undefined') return;
    watcher = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) held.value = source();
    });
    watcher.observe(target.value);
  });
  onUnmounted(() => watcher?.disconnect());
  return held;
}

// ---- Scramble -------------------------------------------------------------
const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#$%&*+=/\\<>[]{}?!';
const noise = (s: string) =>
  [...s].map(ch => (ch === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join('');

/**
 * Text that decodes from left to right: a short run of random glyphs moves
 * along the line, with the real text settling behind it. The not-yet-decoded
 * part is still rendered (invisibly) so the layout never jumps.
 */
export function useScramble(source: () => string, active: Ref<boolean>, duration?: number) {
  const out = reactive({ done: '', glitch: '', rest: source() });
  let raf = 0;

  const run = (text: string, on: boolean) => {
    cancelAnimationFrame(raf);
    if (!on) {
      Object.assign(out, { done: '', glitch: '', rest: text });
      return;
    }
    if (!text || reducedMotion()) {
      Object.assign(out, { done: text, glitch: '', rest: '' });
      return;
    }
    const edge = Math.min(6, Math.max(2, Math.round(text.length / 4)));
    const ms = duration ?? Math.min(1100, 320 + text.length * 22);
    const start = performance.now();
    let swapped = 0;
    let span = '';
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      const eased = 1 - (1 - p) * (1 - p);
      const head = Math.floor(eased * (text.length + edge));
      const done = Math.min(text.length, Math.max(0, head - edge));
      const end = Math.min(text.length, head);
      const next = text.slice(done, end);
      // Swap glyphs every few frames, so they flicker rather than blur.
      if (next.length !== span.length || now - swapped > 55) {
        span = next;
        out.glitch = noise(next);
        swapped = now;
      }
      out.done = text.slice(0, done);
      out.rest = text.slice(end);
      if (p < 1) raf = requestAnimationFrame(tick);
      else Object.assign(out, { done: text, glitch: '', rest: '' });
    };
    raf = requestAnimationFrame(tick);
  };

  watch([source, active], ([text, on]) => run(text, on), { immediate: true });
  onUnmounted(() => cancelAnimationFrame(raf));
  return out;
}

// ---- Count up -------------------------------------------------------------
/** A number that eases toward its source value once `active` turns true. */
export function useCountUp(source: () => number, active: Ref<boolean>, duration = 1400) {
  const shown = ref(0);
  let raf = 0;
  watch([source, active], ([to, on]) => {
    cancelAnimationFrame(raf);
    if (!on) return;
    if (reducedMotion()) {
      shown.value = to;
      return;
    }
    const from = shown.value;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
      shown.value = Math.round(from + (to - from) * eased);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }, { immediate: true });
  onUnmounted(() => cancelAnimationFrame(raf));
  return shown;
}

// ---- Typewriter -----------------------------------------------------------
export function useTypewriter(text: string, { delay = 0, speed = 38 } = {}) {
  const typed = ref(reducedMotion() ? text : '');
  const done = ref(reducedMotion());
  let timer: number | undefined;
  onMounted(() => {
    if (done.value) return;
    let i = 0;
    const next = () => {
      typed.value = text.slice(0, ++i);
      if (i < text.length) timer = window.setTimeout(next, speed + Math.random() * speed * 0.8);
      else done.value = true;
    };
    timer = window.setTimeout(next, delay);
  });
  onUnmounted(() => window.clearTimeout(timer));
  return { typed, done };
}
