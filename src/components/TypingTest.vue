<template>
  <div class="tile p-4 sm:p-5">
    <h3 class="font-medium text-snow">Your typing rhythm is a fingerprint</h3>
    <p class="mb-4 mt-1 text-[13px] leading-relaxed text-haze">
      How long you hold each key, and the gaps between keys, are consistent for you and different for other people.
      Banks and anti-fraud vendors use this to recognize users without a password. Type the sentence below twice and compare.
    </p>

    <p class="mb-2 select-none break-words font-mono text-[14px] sm:text-[16px]" aria-hidden="true">
      <span v-for="(ch, i) in PHRASE" :key="i" class="transition-colors duration-150"
            :class="i < typed.length ? (typed[i] === ch ? 'text-mint' : 'text-rose-400 underline') : 'text-fog/70'">{{ ch }}</span>
    </p>
    <label class="sr-only" for="typing-input">Type: {{ PHRASE }}</label>
    <input id="typing-input" v-model="typed" @keydown="onKeydown" @keyup="onKeyup" @paste.prevent
           type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
           :placeholder="enrolled ? 'Type it again to check for a match…' : 'Type the sentence here…'"
           class="field" />
    <p v-if="message" class="mt-2 text-[14px]" :class="messageClass" aria-live="polite">{{ message }}</p>

    <div v-if="enrolled || latest" class="mt-4 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-white/[0.07] bg-white/[0.07] md:grid-cols-3">
      <div class="bg-ink-900/90 p-3">
        <p class="label">saved profile</p>
        <template v-if="enrolled">
          <p class="mt-1 font-mono text-[13px] text-[#e9eef2]">{{ enrolled.wpm }} wpm · hold {{ enrolled.meanDwell }} ms · gap {{ enrolled.meanFlight }} ms</p>
          <p class="mt-1 text-[12px] text-fog">Recorded {{ enrolled.at }}</p>
          <button @click="forget" class="link mt-1 min-h-[36px]">delete it</button>
        </template>
        <p v-else class="mt-1 text-[13px] text-fog">None yet</p>
      </div>
      <div class="bg-ink-900/90 p-3">
        <p class="label">latest attempt</p>
        <p v-if="latest" class="mt-1 font-mono text-[13px] text-[#e9eef2]">{{ latest.wpm }} wpm · hold {{ latest.meanDwell }} ms · gap {{ latest.meanFlight }} ms</p>
        <p v-else class="mt-1 text-[13px] text-fog">Type the sentence again</p>
      </div>
      <div class="bg-ink-900/90 p-3">
        <p class="label">match</p>
        <p v-if="similarity !== null" class="mt-1 font-mono text-[26px] tabular-nums" :class="similarity >= 72 ? 'text-rose-300' : similarity >= 60 ? 'text-amber-200' : 'text-haze'">
          {{ similarity }}%
        </p>
        <p v-if="similarity !== null" class="text-[12px] text-haze">{{ verdict }}</p>
        <p v-else class="mt-1 text-[13px] text-fog">—</p>
      </div>
    </div>

    <div v-if="enrolled" class="mt-4">
      <p class="mb-2 text-[12px] text-haze">How long you held each key (saved profile <span class="inline-block h-2 w-2 rounded-sm bg-fog/70 align-middle"></span>, latest <span class="inline-block h-2 w-2 rounded-sm bg-mint align-middle"></span>)</p>
      <div class="flex h-20 items-end gap-px">
        <div v-for="(ch, i) in PHRASE" :key="i" class="flex h-full flex-1 items-end gap-px" :title="`'${ch}'`">
          <div class="flex-1 rounded-t-sm bg-fog/50 transition-[height] duration-700 ease-[cubic-bezier(.2,.7,.2,1)]" :style="{ height: barHeight(enrolled.dwell[i]) }"></div>
          <div v-if="latest" class="flex-1 rounded-t-sm bg-mint/80 transition-[height] duration-700 ease-[cubic-bezier(.2,.7,.2,1)]" :style="{ height: barHeight(latest.dwell[i]) }"></div>
        </div>
      </div>
      <div class="mt-0.5 flex gap-px font-mono text-[9px] text-fog">
        <span v-for="(ch, i) in PHRASE" :key="i" class="flex-1 text-center">{{ ch === ' ' ? '␣' : ch }}</span>
      </div>
    </div>
    <p class="mt-3 text-[12px] text-fog">
      This uses a simple distance score; commercial systems are much more accurate. The profile stays in this browser's local storage.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { logEvent } from '../composables/useBehaviorTracker';

const PHRASE = 'the quick brown fox jumps over the lazy dog';
const STORAGE_KEY = 'whoami_typing_profile';

interface Sample {
  dwell: number[];
  flight: number[];
  wpm: number;
  meanDwell: number;
  meanFlight: number;
  at: string;
}

interface Stroke {
  code: string;
  down: number;
  up: number | null;
}

const load = (): Sample | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const typed = ref('');
const enrolled = ref<Sample | null>(load());
const latest = ref<Sample | null>(null);
const similarity = ref<number | null>(null);
const message = ref(enrolled.value ? `We kept your typing profile from ${enrolled.value.at}. Type the sentence to see if you still match.` : '');
const messageClass = ref('text-haze');
let strokes: Stroke[] = [];

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);

const verdict = computed(() => {
  if (similarity.value === null) return '';
  if (similarity.value >= 72) return 'Looks like the same typist';
  if (similarity.value >= 60) return 'Possibly the same typist';
  return 'Doesn\'t match: someone else, or typing differently';
});

const barHeight = (ms: number | undefined) => `${Math.min(100, ((ms || 0) / 200) * 100)}%`;

const onKeydown = (e: KeyboardEvent) => {
  if (e.repeat) return;
  if (e.key === 'Backspace') {
    strokes.pop();
    return;
  }
  if (e.key.length === 1) strokes.push({ code: e.code, down: performance.now(), up: null });
};

const onKeyup = (e: KeyboardEvent) => {
  for (let i = strokes.length - 1; i >= 0; i--) {
    if (strokes[i].code === e.code && strokes[i].up === null) {
      strokes[i].up = performance.now();
      break;
    }
  }
};

const compare = (a: Sample, b: Sample) => {
  const fa = [...a.dwell, ...a.flight];
  const fb = [...b.dwell, ...b.flight];
  const diffs = fa.map((x, i) => Math.abs(x - fb[i]) / Math.max(x, fb[i], 1));
  return Math.round((1 - mean(diffs)) * 100);
};

const finish = () => {
  const s = strokes;
  strokes = [];
  typed.value = '';
  if (s.length !== PHRASE.length) {
    message.value = 'That didn\'t line up keystroke for keystroke (autocorrect or cursor moves?). Try once more.';
    messageClass.value = 'text-amber-200';
    return;
  }
  const dwellRaw = s.map(k => (k.up !== null ? k.up - k.down : NaN));
  const fallback = mean(dwellRaw.filter(x => !Number.isNaN(x))) || 100;
  const dwell = dwellRaw.map(x => Math.round(Number.isNaN(x) ? fallback : x));
  const flight = s.slice(1).map((k, i) => Math.round(k.down - s[i].down));
  const minutes = (s[s.length - 1].down - s[0].down) / 60000;
  const sample: Sample = {
    dwell, flight,
    wpm: Math.round(PHRASE.length / 5 / (minutes || 1)),
    meanDwell: Math.round(mean(dwell)),
    meanFlight: Math.round(mean(flight)),
    at: new Date().toLocaleString(),
  };

  if (!enrolled.value) {
    enrolled.value = sample;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(sample)); } catch { /* storage full or blocked */ }
    message.value = 'Saved as your typing profile. Now type it again, or come back another day and try.';
    messageClass.value = 'text-mint';
    logEvent('keys', `Recorded your typing rhythm: ${sample.wpm} wpm, ${sample.meanDwell} ms average key hold.`);
    return;
  }
  latest.value = sample;
  similarity.value = compare(enrolled.value, sample);
  message.value = '';
  logEvent('keys', `Compared your typing to the saved profile: ${similarity.value}% match.`);
};

watch(typed, (v) => {
  if (v.toLowerCase() === PHRASE) setTimeout(finish, 120);
});

const forget = () => {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  enrolled.value = null;
  latest.value = null;
  similarity.value = null;
  message.value = 'Deleted. Type the sentence to record a new profile.';
  messageClass.value = 'text-haze';
};
</script>
