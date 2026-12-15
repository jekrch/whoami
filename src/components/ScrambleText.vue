<template>
  <!-- Screen readers get the plain text; the decoding effect is decoration. -->
  <span class="sr-only">{{ text }}</span><span aria-hidden="true"><span>{{ s.done }}</span><span :class="glitchClass">{{ s.glitch }}</span><span class="scramble-rest">{{ s.rest }}</span></span>
</template>

<script setup lang="ts">
import { toRef } from 'vue';
import { useScramble } from '../composables/useMotion';

const props = withDefaults(defineProps<{
  text: string;
  active?: boolean;
  duration?: number;
  glitchClass?: string;
}>(), {
  active: true,
  duration: undefined,
  glitchClass: 'text-mint',
});

const s = useScramble(() => props.text || '', toRef(props, 'active'), props.duration);
</script>
