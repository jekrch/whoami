// v-alarm="condition": the first time the element is on screen while the
// condition holds, it glitches once (.alarm in main.css). Kept for bad news
// only, so the effect stays an alarm instead of decoration.
import type { Directive } from 'vue';
import { reducedMotion } from '../composables/useMotion';
import { alarmTone } from '../composables/useSound';

const armed = new WeakMap<Element, boolean>();
const fired = new WeakSet<Element>();
let io: IntersectionObserver | null = null;

const fire = (el: HTMLElement) => {
  fired.add(el);
  io?.unobserve(el);
  if (reducedMotion()) return;
  // Wait for the panel's own reveal to finish first.
  setTimeout(() => {
    el.classList.add('alarm');
    alarmTone();
    const end = (e: AnimationEvent) => {
      if (e.target !== el) return;
      el.classList.remove('alarm');
      el.removeEventListener('animationend', end);
    };
    el.addEventListener('animationend', end);
  }, 500);
};

const observer = () =>
  (io ??= new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting && armed.get(e.target) && !fired.has(e.target)) fire(e.target as HTMLElement);
    }
  }, { rootMargin: '0px 0px -15% 0px', threshold: 0.5 }));

const set = (el: HTMLElement, on: boolean) => {
  armed.set(el, on);
  if (on && !fired.has(el) && typeof IntersectionObserver !== 'undefined') observer().observe(el);
};

export const vAlarm: Directive<HTMLElement, boolean> = {
  mounted: (el, b) => set(el, !!b.value),
  updated: (el, b) => set(el, !!b.value),
  unmounted: (el) => { io?.unobserve(el); },
};
