<template>
  <!-- Screen readers get the plain text; the decoding effect is decoration.
       An invisible copy of the real text sets the size and line breaks, and the
       effect is drawn over it: the random glyphs are wider than the letters they
       stand in for, and in flow they made lines wrap and unwrap as they flickered. -->
  <span class="sr-only">{{ text }}</span><span class="relative inline-block max-w-full" aria-hidden="true"><span class="invisible">{{ text }}</span><span class="absolute left-0 top-0 -right-0.5 bottom-0" :class="{ 'scramble-clip': s.glitch }"><span>{{ s.done }}</span><span :class="glitchClass">{{ s.glitch }}</span><span class="scramble-rest">{{ s.rest }}</span></span><span v-if="redact" class="redact-bar" :class="{ 'is-open': s.started }"></span></span>
</template>

<script setup lang="ts">
import { toRef } from 'vue';
import { useScramble } from '../composables/useMotion';

const props = withDefaults(defineProps<{
  text: string;
  active?: boolean;
  duration?: number;
  glitchClass?: string;
  /** ms to wait after `active` turns on, e.g. while the text's panel fades in. */
  delay?: number;
  /** Cover the text with a redaction bar that pulls away as decoding starts. */
  redact?: boolean;
}>(), {
  active: true,
  duration: undefined,
  glitchClass: 'text-mint',
  delay: 0,
  redact: false,
});

const s = useScramble(() => props.text || '', toRef(props, 'active'), props.duration, props.delay);
</script>
