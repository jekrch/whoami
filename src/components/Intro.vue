<template>
  <!-- A blank screen types the command and its answer while the page reads the
       browser. The page then appears under it, and the prompt and title glide
       up into their places in the header. Holding until the read is done keeps
       that work off the main thread while the location map flies in. -->
  <div class="fixed inset-0 z-[100] flex items-center px-6 sm:px-12" :class="{ 'pointer-events-none': leaving }" @click="finish">
    <div class="absolute inset-0 bg-ink-950 transition-opacity duration-500 ease-out" :class="{ 'opacity-0': leaving }"></div>

    <div class="relative mx-auto w-full max-w-[560px]">
      <!-- Styled exactly as the header's prompt and h1, so the handoff can't be seen. -->
      <div :style="glide" aria-hidden="true" @transitionend.self="done">
        <p ref="promptLine" class="mb-3 font-mono text-[12.5px] text-fog sm:text-[13px]">
          <span class="text-mint">visitor</span><span class="text-white/30">@</span><span class="text-haze">{{ HOST }}</span><span class="text-white/30">:~$</span>&nbsp;<span class="text-[#e9eef2]">{{ leaving ? COMMAND : command }}</span><span v-if="!commandDone && !leaving" class="ml-px inline-block h-[1.05em] w-[0.55em] translate-y-[2px] bg-mint/80"></span>
        </p>
        <p class="glow text-[44px] font-medium leading-none tracking-[-0.045em] text-snow sm:text-[60px]">{{ leaving ? 'whoami' : title }}<span v-if="commandDone || leaving" class="caret" :class="{ '[animation:none]': !titleDone }"></span></p>
      </div>
      <p class="sr-only" role="status">Reading your browser.</p>

      <p class="mt-6 flex items-baseline gap-2.5 font-mono text-[12.5px] text-fog transition-opacity duration-300 sm:text-[13px]"
         :class="titleDone && !leaving ? 'opacity-100' : 'opacity-0'" aria-hidden="true">
        <span class="w-3 shrink-0 text-mint">{{ current ? SPIN[spin % SPIN.length] : '✓' }}</span>
        <span>{{ current ? 'reading ' + current : 'read' }}</span>
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, type CSSProperties, type Ref } from 'vue';
import { useDigitalFingerprint } from '../composables/useDigitalFingerprint';
import { PROBES } from '../entropy';
import { HERO_ZOOM, WORLD_ZOOM, preloadTiles } from '../mapTiles';
import { COMMAND, HOST, SPIN } from '../intro';

const props = defineProps<{ leaving: boolean }>();
const emit = defineEmits<{ ready: []; gone: [] }>();

// The longest the intro waits for the read. Past this the page appears anyway
// and shows its own loading screen; the map still waits for the read to finish.
const MAX_WAIT = 4500;
// Once typed, stay at least this long so the status line can be read.
const MIN_HOLD = 600;
const GLIDE_MS = 750;

const { isLoading, userInfo, probes } = useDigitalFingerprint();
/** The probe being read now, or null once they're all in. */
const current = computed(() => PROBES.find((p) => !probes[p.key])?.label ?? null);

// Type the command, then its answer.
const command = ref('');
const title = ref('');
const commandDone = ref(false);
const titleDone = ref(false);
let typeTimer: number | undefined;
const pause = (ms: number) => new Promise<void>((r) => { typeTimer = window.setTimeout(r, ms); });
const type = async (into: Ref<string>, text: string, speed: number) => {
  for (let i = 1; i <= text.length; i++) {
    await pause(speed + Math.random() * speed * 0.8);
    into.value = text.slice(0, i);
  }
};
onMounted(async () => {
  await pause(200);
  await type(command, COMMAND, 30);
  await pause(220);
  commandDone.value = true;
  await type(title, 'whoami', 60);
  titleDone.value = true;
});

const spin = ref(0);
const spinTimer = window.setInterval(() => { spin.value++; }, 90);

// The map in the location panel: full width, and 300 / 380 px tall, or beside
// the panel at md and up (see HeroLocation). A little generous is fine.
const heroMapSize = () => {
  const vw = document.documentElement.clientWidth;
  const width = Math.min(vw, 1180) - (vw >= 640 ? 64 : 24);
  const height = vw >= 768 ? 620 : vw >= 640 ? 380 : 300;
  return { width, height };
};

// Fetch the tiles the flight starts on and ends on while the intro is up.
const tilesReady = ref(false);
let tilesAsked = false;
watch(() => [userInfo.latitude, userInfo.longitude] as const, ([lat, lon]) => {
  if (tilesAsked || lat == null || lon == null) return;
  tilesAsked = true;
  const { width, height } = heroMapSize();
  preloadTiles(lat, lon, [WORLD_ZOOM, HERO_ZOOM - 2, HERO_ZOOM - 1, HERO_ZOOM], width, height)
    .then(() => { tilesReady.value = true; });
}, { immediate: true });

const held = ref(false);
let holdTimer: number | undefined;
watch(titleDone, (done) => {
  if (done) holdTimer = window.setTimeout(() => { held.value = true; }, MIN_HOLD);
}, { immediate: true });

const settled = computed(() =>
  held.value && !isLoading.value && (tilesReady.value || userInfo.latitude == null));

let readied = false;
const finish = () => {
  if (readied) return;
  readied = true;
  emit('ready');
};
watch(settled, (ok) => { if (ok) finish(); }, { immediate: true });
const capTimer = window.setTimeout(finish, MAX_WAIT);

// Leaving: the backdrop fades and the prompt and title move onto the header's
// own, which are in place underneath by now. If the page has scrolled away
// from them (a link to a section), they just fade with the rest.
const promptLine = ref<HTMLElement | null>(null);
const glide = ref<CSSProperties>({});
let goneTimer: number | undefined;
watch(() => props.leaving, (leaving) => {
  if (!leaving) return;
  const from = promptLine.value?.getBoundingClientRect();
  const to = document.getElementById('page-prompt')?.getBoundingClientRect();
  const onScreen = to && to.bottom > 0 && to.top < window.innerHeight;
  glide.value = from && to && onScreen
    ? { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px)`, transition: `transform ${GLIDE_MS}ms cubic-bezier(.65,0,.25,1)` }
    : { opacity: 0, transition: 'opacity 400ms ease-out' };
  // Hand over once the title has landed; the timer covers a missed event.
  goneTimer = window.setTimeout(done, GLIDE_MS + 200);
});
let gone = false;
const done = () => {
  if (gone || !props.leaving) return;
  gone = true;
  emit('gone');
};

// Enter, Space or Escape (or a click) skips the wait.
const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') finish();
};
onMounted(() => window.addEventListener('keydown', onKey));
onUnmounted(() => {
  window.clearInterval(spinTimer);
  window.clearTimeout(capTimer);
  window.clearTimeout(holdTimer);
  window.clearTimeout(goneTimer);
  window.clearTimeout(typeTimer);
  window.removeEventListener('keydown', onKey);
});
</script>
