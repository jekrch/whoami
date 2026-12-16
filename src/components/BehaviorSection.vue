<template>
  <SectionCard id="section-behavior" num="03" tag="behavior" title="What you're doing right now"
               subtitle="Session-replay and analytics scripts record this on most commercial sites. This page does the same, and shows you the log instead of sending it off.">
    <template #status>
      <span class="ml-auto flex items-center gap-1.5 normal-case tracking-normal" :class="state.paused ? 'text-fog' : 'text-rose-300'">
        <span class="h-1.5 w-1.5 rounded-full" :class="state.paused ? 'bg-fog' : 'animate-pulse2 bg-rose-400'"></span>{{ state.paused ? 'paused' : 'recording' }}
      </span>
    </template>

    <button @click="setPaused(!state.paused)" class="btn-ghost mb-5">
      {{ state.paused ? 'Resume' : 'Pause' }} recording
    </button>

    <dl class="stagger grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.07] md:grid-cols-4">
      <div v-for="tile in tiles" :key="tile.label" class="bg-ink-900/90 p-4 transition-colors duration-300 hover:bg-ink-800/90">
        <dt class="label">{{ tile.label }}</dt>
        <dd class="mt-1 font-mono text-[22px] tabular-nums text-snow">{{ tile.value }}</dd>
        <!-- Tiles whose note can appear later keep a line for it, so the grid never grows. -->
        <dd v-if="'note' in tile" class="mt-0.5 font-mono text-[11.5px] text-fog">{{ tile.note || '\u00a0' }}</dd>
      </div>
    </dl>

    <div class="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-5">
      <div class="tile p-4 lg:col-span-3">
        <h3 class="font-medium text-snow">Where your cursor has been</h3>
        <p class="mb-3 mt-1 text-[13px] text-haze">Every movement, mapped onto your screen. Brighter means more time. Cursor movement is a known proxy for where your eyes go.</p>
        <canvas ref="canvas" class="mx-auto block rounded-lg border border-white/[0.07] bg-ink-950/80" :style="canvasStyle" role="img" aria-label="Heatmap of your cursor movement"></canvas>
      </div>
      <div class="tile p-4 lg:col-span-2">
        <h3 class="font-medium text-snow">What held your attention</h3>
        <p class="mb-3 mt-1 text-[13px] text-haze">Seconds each section spent in the middle of your screen.</p>
        <!-- Always six rows tall: rows fill in as you reach new sections, and a
             list that grew would push everything below it down mid-scroll. -->
        <div class="relative">
          <TransitionGroup tag="ul" name="rank" class="relative space-y-3">
            <li v-for="row in attention" :key="row.id" :class="row.empty ? 'invisible' : 'animate-rise'" :aria-hidden="row.empty || undefined">
              <div class="mb-1 flex justify-between gap-2 font-mono text-[12.5px]">
                <span class="truncate text-[#e9eef2]">{{ row.label }}</span>
                <span class="shrink-0 tabular-nums text-fog">{{ row.time }}</span>
              </div>
              <div class="h-1 rounded-full bg-white/[0.06]">
                <div class="h-1 rounded-full bg-gradient-to-r from-mint-600 to-mint shadow-[0_0_8px_rgba(124,242,176,.45)] transition-[width] duration-700 ease-[cubic-bezier(.2,.7,.2,1)]" :style="{ width: row.pct + '%' }"></div>
              </div>
            </li>
          </TransitionGroup>
          <p v-if="attention[0].empty" class="absolute inset-x-0 top-0 text-[14px] text-fog">Scroll around and this fills in.</p>
        </div>
      </div>
    </div>

    <TypingTest class="mt-5" />
  </SectionCard>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import SectionCard from './SectionCard.vue';
import TypingTest from './TypingTest.vue';
import { useBehaviorTracker } from '../composables/useBehaviorTracker';
import { formatDuration } from '../composables/useInferences';

const { state, points, setPaused } = useBehaviorTracker();

const now = ref(Date.now());
const canvas = ref<HTMLCanvasElement | null>(null);
const aspectRatio = ref(`${window.innerWidth} / ${window.innerHeight}`);
let lastWidth = window.innerWidth;
// Your screen's shape, capped at 400px tall so a phone's portrait screen doesn't fill the page.
const canvasStyle = computed(() => {
  const [w, h] = aspectRatio.value.split(' / ').map(Number);
  return { aspectRatio: aspectRatio.value, width: `min(100%, ${Math.round(400 * (w / (h || 1)))}px)` };
});
let timer: number | undefined;

const tiles = computed(() => {
  const metres = (state.mouseDistancePx / 96) * 0.0254;
  return [
    { label: 'Time on page', value: formatDuration(now.value - state.startedAt) },
    { label: 'Tab switches', value: state.tabSwitches, note: state.timeAwayMs ? `${formatDuration(state.timeAwayMs)} away` : '' },
    { label: 'Scroll depth', value: `${state.maxScrollPct}%` },
    { label: 'Cursor travel', value: metres >= 1 ? `${metres.toFixed(1)} m` : `${Math.round(metres * 100)} cm` },
    { label: 'Clicks', value: state.clicks, note: state.rageClicks ? `${state.rageClicks} rage click${state.rageClicks > 1 ? 's' : ''}` : '' },
    { label: 'Keystrokes', value: state.keypresses, note: 'timing only' },
    { label: 'Text highlighted', value: state.selections, note: state.copies ? `${state.copies} copied` : '' },
    { label: 'Idle spells', value: state.idlePeriods, note: state.exitIntents ? `${state.exitIntents} near-exits` : '' },
  ];
});

const sectionLabel = (id: string) => {
  const h2 = document.getElementById(id)?.querySelector('h2');
  return (h2?.dataset.title || h2?.textContent)?.replace(/\s+/g, ' ').trim() || id;
};

const ATTENTION_ROWS = 6;
const attention = computed(() => {
  void now.value; // re-read labels as the page renders
  const rows = Object.entries(state.sectionDwellMs).sort((a, b) => b[1] - a[1]).slice(0, ATTENTION_ROWS);
  const max = rows[0]?.[1] || 1;
  const filled = rows.map(([id, ms]) => ({ id, label: sectionLabel(id), time: formatDuration(ms), pct: Math.max(4, (ms / max) * 100), empty: false }));
  const blanks = Array.from({ length: ATTENTION_ROWS - filled.length }, (_, i) => ({ id: `empty-${i}`, label: '\u00a0', time: '', pct: 0, empty: true }));
  return [...filled, ...blanks];
});

const draw = () => {
  const el = canvas.value;
  if (!el) return;
  const dpr = window.devicePixelRatio || 1;
  const w = el.clientWidth;
  const h = el.clientHeight;
  if (!w || !h) return;
  if (el.width !== Math.round(w * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
  const ctx = el.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, w, h);

  // Faint grid, so the empty map still reads as "your screen".
  ctx.strokeStyle = 'rgba(124,242,176,0.06)';
  for (let x = 0; x <= w; x += w / 8) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y <= h; y += h / 6) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

  ctx.globalCompositeOperation = 'lighter';
  const r = Math.max(10, w / 40);
  for (const p of points) {
    const x = p.x * w;
    const y = p.y * h;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(124, 242, 176, 0.10)');
    g.addColorStop(1, 'rgba(124, 242, 176, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // The most recent path, as a trail.
  const trail = points.slice(-60);
  if (trail.length > 1) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(220,253,235,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    trail.forEach((p, i) => (i ? ctx.lineTo(p.x * w, p.y * h) : ctx.moveTo(p.x * w, p.y * h)));
    ctx.stroke();
    const last = trail[trail.length - 1];
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(last.x * w, last.y * h, 3, 0, Math.PI * 2);
    ctx.fill();
  }
};

// Phones fire resize whenever the address bar slides in or out while scrolling.
// Only a change of width (rotating, resizing a desktop window) reshapes the map.
const onResize = () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  aspectRatio.value = `${window.innerWidth} / ${window.innerHeight}`;
};

onMounted(() => {
  timer = window.setInterval(() => {
    now.value = Date.now();
    if (document.visibilityState === 'visible') draw();
  }, 1000);
  window.addEventListener('resize', onResize);
  draw();
});

onUnmounted(() => {
  window.clearInterval(timer);
  window.removeEventListener('resize', onResize);
});
</script>

<style scoped>
/* Rows slide when the ranking changes. */
.rank-move { transition: transform .6s cubic-bezier(.2,.7,.2,1); }
/* A row on its way out leaves the flow at once, so the list never holds an
   extra row (and grows) while the new one is already in place. */
.rank-leave-active { position: absolute; left: 0; right: 0; opacity: 0; transition: opacity .25s; }
</style>
