<template>
  <SectionCard id="section-fingerprint" num="08" tag="fingerprint" title="Your fingerprint"
               subtitle="Your graphics card, fonts, screen, audio stack and settings combine into an ID that can follow you without cookies. It survives clearing your history and switching to a private window.">
    <div class="flex flex-col gap-6 sm:flex-row sm:items-start sm:gap-8">
      <FingerprintGlyph :hash="fingerprint.hash" :size="glyphSize" class="mx-auto shrink-0 sm:mx-0" />
      <div class="min-w-0 flex-1">
        <p class="label">your id</p>
        <p ref="idEl" class="glow mt-1 font-mono text-[30px] font-medium tracking-[0.04em] text-snow sm:text-[38px]"><ScrambleText :text="shortId || '…'" :active="idSeen" :duration="1000" :delay="250" /></p>
        <p class="label mt-4">full hash · sha-256</p>
        <div class="mt-1 flex items-start gap-2">
          <p class="min-w-0 flex-1 break-all font-mono text-[13px] leading-relaxed text-haze"><ScrambleText :text="fingerprint.hash || 'computing…'" :active="idSeen" :duration="1400" :delay="300" glitch-class="text-mint/70" /></p>
          <button v-if="fingerprint.hash" @click="copy" class="btn-ghost shrink-0 px-3" :aria-label="copied ? 'Copied' : 'Copy the full hash'">
            {{ copied ? 'copied' : 'copy' }}
          </button>
        </div>
        <p class="mt-4 max-w-xl text-[14px] leading-relaxed text-haze">
          The pattern is drawn from the first bits of this hash. Open this page in a private window and you'll see the same shape.
        </p>
      </div>
    </div>

    <div class="tile mt-6 p-4">
      <p class="font-medium text-snow">Try it: does private browsing protect you?</p>
      <p class="mt-1 text-[14px] leading-relaxed text-haze">
        Note your ID (<span class="font-mono text-mint">{{ shortId }}</span>), then open this page in a private or incognito window, or clear your cookies and reload.
        If the ID is the same, any tracker using this technique would recognize you too. A tracker would keep this ID on its server, so clearing your data wouldn't help.
      </p>
    </div>

    <button @click="open = !open" class="link mt-5 inline-flex min-h-[44px] items-center gap-2" :aria-expanded="open">
      <svg class="h-3 w-3 transition-transform duration-300" :class="{ 'rotate-90': open }" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" /></svg>
      {{ open ? 'hide' : 'show' }} how it's computed
    </button>
    <Collapse :show="open">
    <ol class="grid grid-cols-1 gap-3 pt-3 lg:grid-cols-2">
      <li v-for="(step, i) in steps" :key="step.title" class="tile animate-rise p-4" :style="{ animationDelay: i * 60 + 'ms' }">
        <p class="font-mono text-[13px] text-snow"><span class="text-mint">{{ String(i + 1).padStart(2, '0') }}</span> {{ step.title }}</p>
        <p class="mt-1 text-[13px] text-haze">{{ step.intro }}</p>
        <ul class="mt-2 space-y-1">
          <li v-for="p in step.points" :key="p" class="flex gap-2 text-[12.5px] leading-relaxed text-fog"><span class="text-mint/60" aria-hidden="true">·</span>{{ p }}</li>
        </ul>
      </li>
    </ol>
    </Collapse>
  </SectionCard>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import SectionCard from './SectionCard.vue';
import FingerprintGlyph from './FingerprintGlyph.vue';
import ScrambleText from './ScrambleText.vue';
import Collapse from './Collapse.vue';
import { useDigitalFingerprint } from '../composables/useDigitalFingerprint';
import { useInView } from '../composables/useMotion';

const { fingerprint } = useDigitalFingerprint();
const idEl = ref<HTMLElement | null>(null);
const idSeen = useInView(idEl);

const shortId = computed(() => fingerprint.hash ? fingerprint.hash.slice(0, 12).match(/.{4}/g)!.join('-') : '');
const open = ref(false);
const copied = ref(false);

const wide = ref(window.innerWidth >= 640);
const onResize = () => { wide.value = window.innerWidth >= 640; };
onMounted(() => window.addEventListener('resize', onResize));
onUnmounted(() => window.removeEventListener('resize', onResize));
const glyphSize = computed(() => (wide.value ? 196 : 168));

const copy = async () => {
  if (!fingerprint.hash) return;
  try {
    await navigator.clipboard.writeText(fingerprint.hash);
    copied.value = true;
    setTimeout(() => { copied.value = false; }, 2000);
  } catch (err) {
    console.error('Failed to copy fingerprint:', err);
  }
};

const steps = [
  {
    title: 'Canvas',
    intro: 'Draws text and shapes on a hidden canvas and reads the pixels back. GPU, drivers, OS font rendering and anti-aliasing all change the result.',
    points: [
      'Text "Canvas fingerprint cwm4n8t5i3n9" in the font "11pt no-real-font-123"',
      'An emoji and mathematical script letters',
      'Overlapping shapes with a multiply blend',
      'A red-green-blue gradient',
      'Exported with canvas.toDataURL()',
    ],
  },
  {
    title: 'Audio',
    intro: 'Renders a fixed sound silently, offline, and measures tiny floating-point differences in the result.',
    points: [
      'OfflineAudioContext: 1 channel, 5000 samples at 44.1 kHz (nothing is played)',
      'A 10 kHz triangle wave through a compressor with fixed settings',
      'Sums the absolute values of samples 4500–5000',
      'Each browser and OS does the maths slightly differently, so the result is stable per machine',
    ],
  },
  {
    title: 'WebGL',
    intro: 'Asks the graphics API about your GPU and driver.',
    points: [
      'Unmasked vendor and renderer (WEBGL_debug_renderer_info)',
      'Maximum texture size, viewport size and anisotropic filtering',
      'The list of supported extensions',
      'Shader precision and vertex attribute limits',
    ],
  },
  {
    title: 'Fonts',
    intro: 'Finds installed fonts by measuring text.',
    points: [
      'Tests 60+ common fonts across Windows, macOS and Linux',
      'Renders "mmmmmmmmmmlli" at 72px',
      'Compares the size against monospace, sans-serif and serif',
      'What you have installed hints at your OS and software',
    ],
  },
  {
    title: 'Everything else',
    intro: 'Smaller signals that add up.',
    points: [
      'Screen: resolution, color depth, pixel ratio, orientation',
      'Hardware: CPU cores, device memory, touch points',
      'Time zone offset and name',
      'Language, platform and vendor strings',
      'Installed text-to-speech voices',
    ],
  },
  {
    title: 'Hash',
    intro: 'Turns it all into one ID.',
    points: [
      'Combines every component into JSON, keys sorted so the order is stable',
      'SHA-256 over the UTF-8 bytes',
      '64 hex characters; collisions are practically impossible',
      'Computed in your browser. Nothing is sent anywhere.',
    ],
  },
];
</script>
