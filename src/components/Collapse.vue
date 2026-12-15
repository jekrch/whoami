<template>
  <!-- Opens and closes its content with a height animation. -->
  <Transition :css="false" @enter="enter" @leave="leave">
    <div v-if="show"><slot /></div>
  </Transition>
</template>

<script setup lang="ts">
import { reducedMotion } from '../composables/useMotion';

defineProps<{ show: boolean }>();

const EASE = 'cubic-bezier(.2,.7,.2,1)';

const animate = (el: Element, from: number, to: number, done: () => void) => {
  const node = el as HTMLElement;
  if (reducedMotion() || !node.animate) return done();
  node.style.overflow = 'hidden';
  const a = node.animate(
    [
      { height: `${from}px`, opacity: from ? 1 : 0, transform: from ? 'none' : 'translateY(-4px)' },
      { height: `${to}px`, opacity: to ? 1 : 0, transform: to ? 'none' : 'translateY(-4px)' },
    ],
    { duration: Math.min(520, 220 + Math.max(from, to) * 0.4), easing: EASE },
  );
  a.onfinish = a.oncancel = () => {
    node.style.overflow = '';
    done();
  };
};

const enter = (el: Element, done: () => void) => animate(el, 0, (el as HTMLElement).scrollHeight, done);
const leave = (el: Element, done: () => void) => animate(el, (el as HTMLElement).offsetHeight, 0, done);
</script>
