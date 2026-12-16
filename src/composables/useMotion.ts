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

// ---- Below the fold -------------------------------------------------------
/**
 * A copy of `source` that only takes new values while `target` ends below the
 * bottom of the screen. Live content that grows or rewraps moves everything
 * after it, so a change is only safe where it pushes content the reader hasn't
 * reached yet. Anywhere else (on screen, or scrolled past) the old value holds,
 * and the newest one lands once the reader is back above the block's end.
 */
export function useBelowFold<T>(source: () => T, target: Ref<Element | null>): Ref<T> {
  const held = shallowRef(source()) as Ref<T>;
  let pending = false;
  let raf = 0;
  const safe = () => {
    const el = target.value;
    return !el || el.getBoundingClientRect().bottom > window.innerHeight;
  };
  const settle = () => {
    raf = 0;
    if (!pending || !safe()) return;
    pending = false;
    held.value = source();
  };
  const onScroll = () => { if (pending && !raf) raf = requestAnimationFrame(settle); };
  watch(source, () => { pending = true; settle(); });
  onMounted(() => {
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
  });
  onUnmounted(() => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
    cancelAnimationFrame(raf);
  });
  return held;
}

// ---- Scramble -------------------------------------------------------------
// Noise keeps each character's case and kind, so it stays close to the real
// text's width. Punctuation passes through: symbols like / ? ] are places a
// line may break, and they made the overlay wrap onto a second line.
const LOWER = 'abcdefghkmnopqrsuvwxyz';
const UPPER = 'ABCDEFGHKMNPQRSUVWXYZ';
const DIGIT = '0123456789';
const pick = (set: string) => set[(Math.random() * set.length) | 0];
const noise = (s: string) =>
  [...s].map(ch =>
    /[a-z]/.test(ch) ? pick(LOWER)
    : /[A-Z]/.test(ch) ? pick(UPPER)
    : /[0-9]/.test(ch) ? pick(DIGIT)
    : ch).join('');

/**
 * Text that decodes from left to right: a short run of random glyphs moves
 * along the line, with the real text settling behind it. The not-yet-decoded
 * part is still rendered (invisibly) so the layout never jumps.
 */
export function useScramble(source: () => string, active: Ref<boolean>, duration?: number, delay = 0) {
  const out = reactive({ done: '', glitch: '', rest: source() });
  let raf = 0;
  // When `active` last turned on. The effect waits `delay` ms past it: most
  // scrambles sit in a panel that is still fading in, and starting together
  // meant the text was mostly decoded before it could be seen, so it just
  // popped in. A text change after that point decodes straight away.
  let activeAt = 0;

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
    const start = Math.max(performance.now(), activeAt + delay);
    let swapped = 0;
    let span = '';
    Object.assign(out, { done: '', glitch: '', rest: text });
    const tick = (now: number) => {
      if (now < start) { raf = requestAnimationFrame(tick); return; }
      const p = Math.min(1, (now - start) / ms);
      // Ease in and out, so the decoding edge moves at an even pace instead of
      // racing through the first half.
      const eased = 0.5 - Math.cos(Math.PI * p) / 2;
      const head = Math.floor(eased * (text.length + edge));
      const done = Math.min(text.length, Math.max(0, head - edge));
      const end = Math.min(text.length, head);
      const next = text.slice(done, end);
      // Swap glyphs every few frames, so they flicker rather than blur.
      if (next.length !== span.length || now - swapped > 90) {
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

  watch([source, active], ([text, on], prev) => {
    if (on && !prev?.[1]) activeAt = performance.now();
    run(text, on);
  }, { immediate: true });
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
