<template>
  <SectionCard id="section-replay" num="10" tag="session replay" title="Your visit, played back"
               subtitle="Session-replay tools record every movement, scroll, click and pause, so a company can watch your visit like a video. This page has been recording the same way since you arrived. Here's the recording.">
    <template #status>
      <span class="ml-auto flex items-center gap-1.5 normal-case tracking-normal" :class="state.paused ? 'text-fog' : 'text-rose-300'">
        <span class="h-1.5 w-1.5 rounded-full" :class="state.paused ? 'bg-fog' : 'animate-pulse2 bg-rose-400'"></span>{{ state.paused ? 'paused' : 'recording' }}
      </span>
    </template>

    <div ref="root" class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
      <div class="tile min-w-0 p-3 sm:p-4">
        <!-- The stage: your screen, as a wireframe of this page. -->
        <div class="relative mx-auto overflow-hidden rounded-lg border border-white/[0.08] bg-ink-950" :style="stageStyle">
          <canvas ref="stage" class="block h-full w-full" role="img" :aria-label="`Replay of your visit at ${fmt(realT)}`"></canvas>
          <div class="pointer-events-none absolute left-2 top-2 flex gap-1.5">
            <span v-if="following && !playing" class="chip chip-high !py-0 backdrop-blur"><span class="h-1.5 w-1.5 animate-pulse2 rounded-full bg-rose-400"></span>live</span>
            <span v-else class="chip chip-low !py-0 tabular-nums backdrop-blur">{{ fmt(realT) }}</span>
            <span v-if="overlay.typing" class="chip chip-medium !py-0 backdrop-blur">typing</span>
          </div>
          <Transition name="fade">
            <div v-if="overlay.hidden" class="absolute inset-0 grid place-items-center bg-ink-950/75 backdrop-blur-[2px]">
              <p class="font-mono text-[12.5px] text-haze">tab in the background<span v-if="overlay.awayFor"> · {{ overlay.awayFor }}</span></p>
            </div>
          </Transition>
        </div>

        <!-- Controls -->
        <div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <button @click="togglePlay" class="btn-ghost h-10 min-h-0 w-10 px-0" :aria-label="playing ? 'Pause replay' : 'Play replay'">
            <svg v-if="!playing" class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>
            <svg v-else class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg>
          </button>
          <span class="font-mono text-[12.5px] tabular-nums text-fog"><span class="text-snow">{{ fmt(realT) }}</span> / {{ fmt(endT) }}</span>
          <div class="ml-auto flex items-center gap-1" role="group" aria-label="Playback speed">
            <button v-for="s in SPEEDS" :key="s" @click="speed = s" :aria-pressed="speed === s"
                    class="h-8 rounded-md px-2 font-mono text-[12px] transition-colors"
                    :class="speed === s ? 'bg-mint/[0.12] text-mint-100' : 'text-fog hover:text-haze'">{{ s }}×</button>
          </div>
          <button @click="skipIdle = !skipIdle" :aria-pressed="skipIdle"
                  class="h-8 rounded-md border px-2.5 font-mono text-[12px] transition-colors"
                  :class="skipIdle ? 'border-mint/30 bg-mint/[0.07] text-mint-100' : 'border-white/10 text-fog hover:text-haze'">skip idle</button>
        </div>
        <div class="relative mt-2 h-8">
          <canvas ref="ticks" class="pointer-events-none absolute inset-x-0 top-1/2 h-4 w-full -translate-y-1/2" aria-hidden="true"></canvas>
          <input type="range" class="scrub absolute inset-0 h-full w-full" min="0" :max="Math.max(1, Math.round(duration))" step="1"
                 :value="Math.round(vt)" @input="scrub" aria-label="Position in the replay" :aria-valuetext="fmt(realT)" />
        </div>
        <p class="mt-1 flex min-h-[2.6em] gap-3 font-mono text-[12.5px] leading-snug" aria-live="off">
          <span class="w-10 shrink-0 text-right tabular-nums text-mint/80">{{ caption ? fmt(caption.at) : '' }}</span>
          <span class="min-w-0 text-[#d7dde3]">{{ caption?.text ?? 'Press play to watch from the beginning.' }}</span>
        </p>
      </div>

      <aside class="tile p-4">
        <h3 class="label">what was recorded</h3>
        <dl class="mt-2">
          <div v-for="row in stats" :key="row.k" class="kv">
            <dt>{{ row.k }}</dt><span class="kv-leader" aria-hidden="true"></span><dd class="tabular-nums">{{ row.v }}</dd>
          </div>
        </dl>
        <p class="mt-3 text-[12.5px] leading-relaxed text-fog">
          Real replay tools also copy the page itself as you saw it, including what you type into forms unless the site masks it. Then they send it all to their servers.
          This recording stays in your browser.
        </p>
        <div class="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-fog">
          <span><span class="mr-1.5 inline-block h-2 w-2 rounded-full bg-mint align-middle"></span>click</span>
          <span><span class="mr-1.5 inline-block h-2 w-2 rounded-full bg-amber-300 align-middle"></span>highlight</span>
          <span><span class="mr-1.5 inline-block h-2 w-2 rounded-full bg-rose-400 align-middle"></span>tab away</span>
          <span><span class="mr-1.5 inline-block h-2 w-2 rounded-full bg-haze align-middle"></span>keystroke</span>
        </div>
      </aside>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import SectionCard from './SectionCard.vue';
import { useBehaviorTracker, type ReplayEvent } from '../composables/useBehaviorTracker';

const { state, timeline } = useBehaviorTracker();

const SPEEDS = [1, 2, 4, 8];
// With "skip idle", any stretch longer than this with nothing happening plays as this long.
const IDLE_GAP = 1500;

const root = ref<HTMLElement | null>(null);
const stage = ref<HTMLCanvasElement | null>(null);
const ticks = ref<HTMLCanvasElement | null>(null);

const playing = ref(false);
const following = ref(true); // parked at the live end, mirroring you
const speed = ref(2);
const skipIdle = ref(true);
const vt = ref(0);          // playhead, in replay ms
const duration = ref(0);    // replay length, in replay ms
const realT = ref(0);       // playhead, in ms since you arrived
const endT = ref(0);
const overlay = reactive({ hidden: false, typing: false, awayFor: '' });
const counts = reactive({ m: 0, s: 0, c: 0, k: 0, x: 0 });

const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// ---- Index ---------------------------------------------------------------------
// The timeline only grows, so it's read incrementally into one list per kind,
// plus a clock that maps replay time to real time with idle stretches squeezed.
interface Index {
  count: number;
  first: ReplayEvent | undefined;
  m: ReplayEvent[]; s: ReplayEvent[]; c: ReplayEvent[]; v: ReplayEvent[]; x: ReplayEvent[];
  k: number[];
  vis: ReplayEvent[]; // h and u
  // Clock breakpoints: real and replay times, linear in between.
  R: number[]; V: number[];
  prevT: number; vEnd: number; skip: boolean;
}
const fresh = (skip: boolean): Index => ({
  count: 0, first: undefined, m: [], s: [], c: [], v: [], x: [], k: [], vis: [],
  R: [0], V: [0], prevT: 0, vEnd: 0, skip,
});
let idx = fresh(true);

const advanceClock = (t: number) => {
  const gap = t - idx.prevT;
  if (gap < 0) return;
  if (idx.skip && gap > IDLE_GAP) {
    if (idx.R[idx.R.length - 1] !== idx.prevT) { idx.R.push(idx.prevT); idx.V.push(idx.vEnd); }
    idx.vEnd += IDLE_GAP;
    idx.R.push(t); idx.V.push(idx.vEnd);
  } else {
    idx.vEnd += gap;
  }
  idx.prevT = t;
};

const ingest = () => {
  if (timeline.length < idx.count || (idx.count && timeline[0] !== idx.first)) idx = fresh(skipIdle.value);
  for (let i = idx.count; i < timeline.length; i++) {
    const e = timeline[i];
    advanceClock(e.t);
    if (e.k === 'm' || e.k === 't') idx.m.push(e);
    if (e.k === 's') idx.s.push(e);
    if (e.k === 'c' || e.k === 't') idx.c.push(e);
    if (e.k === 'v') idx.v.push(e);
    if (e.k === 'x') idx.x.push(e);
    if (e.k === 'k') idx.k.push(e.t);
    if (e.k === 'h' || e.k === 'u') idx.vis.push(e);
  }
  idx.count = timeline.length;
  idx.first = timeline[0];
};

// The clock's points, with the live end (now) added.
const clockPoints = () => {
  const nowT = Date.now() - state.startedAt;
  const R = idx.R.slice();
  const V = idx.V.slice();
  if (R[R.length - 1] !== idx.prevT) { R.push(idx.prevT); V.push(idx.vEnd); }
  const tail = nowT - idx.prevT;
  if (tail > 0) { R.push(nowT); V.push(idx.vEnd + (idx.skip && tail > IDLE_GAP ? IDLE_GAP : tail)); }
  return { R, V };
};

const mapTime = (from: number[], to: number[], x: number) => {
  if (x <= from[0]) return to[0];
  let lo = 0;
  let hi = from.length - 1;
  if (x >= from[hi]) return to[hi];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (from[mid] <= x) lo = mid; else hi = mid;
  }
  const span = from[hi] - from[lo];
  return span ? to[lo] + ((x - from[lo]) / span) * (to[hi] - to[lo]) : to[lo];
};

// Last index in a time-sorted list at or before t.
const lastAt = <T,>(arr: T[], t: number, key: (x: T) => number) => {
  let lo = 0;
  let hi = arr.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (key(arr[mid]) <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
};
const byT = (e: ReplayEvent) => e.t;

watch(skipIdle, (skip) => {
  const keepReal = realT.value;
  idx = fresh(skip);
  ingest();
  const { R, V } = clockPoints();
  duration.value = V[V.length - 1];
  vt.value = following.value ? duration.value : mapTime(R, V, keepReal);
  drawTicks();
  frame();
});

// ---- Layout snapshot --------------------------------------------------------------
// The page as boxes, in page coordinates, drawn as a wireframe behind the cursor.
type BoxKind = 'section' | 'tile' | 'head' | 'text' | 'button' | 'media';
interface Box { x: number; y: number; w: number; h: number; kind: BoxKind; label?: string; lh?: number; tw?: number }
let boxes: Box[] = [];
let layoutW = window.innerWidth;
let docH = document.documentElement.scrollHeight;
let barH = 56;

const snapshot = () => {
  const sx = window.scrollX;
  const sy = window.scrollY;
  const out: Box[] = [];
  const range = document.createRange();
  const add = (el: Element, kind: BoxKind, extra: Partial<Box> = {}) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    out.push({ x: r.left + sx, y: r.top + sy, w: r.width, h: r.height, kind, ...extra });
  };
  const inReplay = (el: Element) => !!el.closest('#section-replay');
  document.querySelectorAll('main > section').forEach((el) => {
    const h2 = el.querySelector('h2');
    const tag = el.querySelector('header .label')?.textContent?.replace(/\s+/g, ' ').trim();
    add(el, 'section', { label: el.id === 'section-replay' ? 'this replay' : (tag || h2?.textContent || el.id).toLowerCase() });
  });
  document.querySelectorAll('main section .tile, main section article').forEach(el => { if (!inReplay(el)) add(el, 'tile'); });
  document.querySelectorAll('h1, main section h2, main section h3').forEach((el) => {
    if (inReplay(el) && el.tagName !== 'H2') return;
    range.selectNodeContents(el);
    add(el, 'head', { tw: range.getBoundingClientRect().width });
  });
  document.querySelectorAll('main section p, main section li').forEach((el) => {
    if (inReplay(el) || el.closest('button')) return;
    const lh = parseFloat(getComputedStyle(el).lineHeight) || 22;
    range.selectNodeContents(el);
    add(el, 'text', { lh, tw: range.getBoundingClientRect().width });
  });
  document.querySelectorAll('main section button, main section .btn').forEach(el => { if (!inReplay(el)) add(el, 'button'); });
  document.querySelectorAll('main section canvas, main section pre, .leaflet-container').forEach(el => { if (!inReplay(el)) add(el, 'media'); });
  boxes = out.slice(0, 4000);
  layoutW = document.documentElement.clientWidth;
  docH = document.documentElement.scrollHeight;
  barH = (document.querySelector('#app header.sticky') as HTMLElement | null)?.offsetHeight ?? 56;
};

// ---- Stage ------------------------------------------------------------------------
const aspect = ref(`${window.innerWidth} / ${window.innerHeight}`);
const stageStyle = computed(() => {
  const [w, h] = aspect.value.split(' / ').map(Number);
  return { aspectRatio: aspect.value, width: `min(100%, ${Math.round(460 * (w / (h || 1)))}px)` };
});

// A stable pseudo-random length for wireframe text lines.
const lineLen = (y: number, i: number) => 0.55 + (((Math.sin(y * 12.9898 + i * 78.233) * 43758.5453) % 1 + 1) % 1) * 0.4;

const ARROW: Array<[number, number]> = [[0, 0], [0, 15], [3.8, 11.4], [6.6, 17.6], [9.2, 16.5], [6.5, 10.4], [11.5, 10.4]];

const frame = () => {
  const el = stage.value;
  if (!el) return;
  const { R, V } = clockPoints();
  duration.value = V[V.length - 1];
  endT.value = R[R.length - 1];
  if (following.value && !playing.value) vt.value = duration.value;
  const T = mapTime(V, R, vt.value);
  realT.value = T;

  const dpr = window.devicePixelRatio || 1;
  const W = el.clientWidth;
  const H = el.clientHeight;
  if (!W || !H) return;
  if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) { el.width = Math.round(W * dpr); el.height = Math.round(H * dpr); }
  const ctx = el.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // Viewport and scroll at time T.
  const vi = lastAt(idx.v, T, byT);
  const vpW = vi >= 0 ? idx.v[vi].w! : window.innerWidth;
  const k = W / vpW;              // recorded screen to stage
  const kb = W / layoutW;         // page layout to stage
  const si = lastAt(idx.s, T, byT);
  let sy = si >= 0 ? idx.s[si].y! : 0;
  const nextS = idx.s[si + 1];
  if (si >= 0 && nextS && nextS.t - idx.s[si].t < 400) {
    sy += (nextS.y! - sy) * ((T - idx.s[si].t) / (nextS.t - idx.s[si].t));
  }
  const top = sy;
  const bottom = sy + H / kb;

  // Wireframe.
  ctx.font = '500 9px "Geist Mono", ui-monospace, monospace';
  ctx.textBaseline = 'top';
  for (const b of boxes) {
    if (b.y + b.h < top || b.y > bottom) continue;
    const x = b.x * kb;
    const y = (b.y - sy) * kb;
    const w = b.w * kb;
    const h = b.h * kb;
    if (b.kind === 'section') {
      ctx.fillStyle = 'rgba(16,21,26,0.9)';
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 4); ctx.fill(); ctx.stroke();
      // The label sticks under the top bar while its section is on screen.
      if (b.label) { ctx.fillStyle = 'rgba(124,242,176,0.55)'; ctx.fillText(b.label, x + 6, Math.min(y + h - 14, Math.max(y + 5, barH * k + 4))); }
    } else if (b.kind === 'tile') {
      ctx.strokeStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath(); ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 3); ctx.stroke();
    } else if (b.kind === 'head') {
      ctx.fillStyle = 'rgba(242,245,247,0.42)';
      const bh = Math.max(2, h * 0.42);
      ctx.fillRect(x, y + (h - bh) / 2, Math.min(w, (b.tw || b.w) * kb), bh);
    } else if (b.kind === 'text') {
      const lh = (b.lh || 22) * kb;
      const lines = Math.max(1, Math.round(h / lh));
      ctx.fillStyle = 'rgba(181,190,199,0.24)';
      const bh = Math.max(1, lh * 0.32);
      for (let i = 0; i < lines; i++) {
        const lw = (lines === 1 ? Math.min(w, (b.tw || w) * kb) : w) * (i === lines - 1 && lines > 1 ? lineLen(b.y, i) : 1);
        ctx.fillRect(x, y + i * lh + (lh - bh) / 2, lw, bh);
      }
    } else if (b.kind === 'button') {
      ctx.strokeStyle = 'rgba(124,242,176,0.35)';
      ctx.beginPath(); ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 2); ctx.stroke();
    } else if (b.kind === 'media') {
      ctx.fillStyle = 'rgba(124,242,176,0.05)';
      ctx.strokeStyle = 'rgba(124,242,176,0.2)';
      ctx.beginPath(); ctx.rect(x + 0.5, y + 0.5, w - 1, h - 1); ctx.fill(); ctx.stroke();
    }
  }

  // The sticky top bar.
  ctx.fillStyle = 'rgba(6,8,10,0.92)';
  ctx.fillRect(0, 0, W, barH * k);
  ctx.fillStyle = 'rgba(124,242,176,0.35)';
  ctx.fillRect(0, barH * k - 1, W * Math.min(1, (sy + H / kb) / docH), 1);

  // Scroll position, on the right edge.
  const trackH = H - barH * k - 8;
  const thumbH = Math.max(10, trackH * Math.min(1, (H / kb) / docH));
  const thumbY = barH * k + 4 + (trackH - thumbH) * Math.min(1, sy / Math.max(1, docH - H / kb));
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.roundRect(W - 5, thumbY, 3, thumbH, 2); ctx.fill();

  // Highlighted text.
  for (let i = lastAt(idx.x, T, byT); i >= 0 && T - idx.x[i].t < 2500; i--) {
    const e = idx.x[i];
    ctx.fillStyle = `rgba(252,211,77,${0.35 * (1 - (T - e.t) / 2500)})`;
    ctx.fillRect(e.x! * k, e.y! * k, e.w! * k, e.h! * k);
  }

  // Clicks and taps, as rings.
  for (let i = lastAt(idx.c, T, byT); i >= 0 && T - idx.c[i].t < 700; i--) {
    const e = idx.c[i];
    const p = (T - e.t) / 700;
    ctx.strokeStyle = `rgba(124,242,176,${1 - p})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(e.x! * k, e.y! * k, 3 + p * 16, 0, Math.PI * 2); ctx.stroke();
  }

  // Cursor and its trail.
  const mi = lastAt(idx.m, T, byT);
  if (mi >= 0 && idx.m[mi].k === 'm') {
    const trail: Array<[number, number]> = [];
    for (let i = mi; i >= 0 && T - idx.m[i].t < 900; i--) if (idx.m[i].k === 'm') trail.unshift([idx.m[i].x! * k, idx.m[i].y! * k]);
    let cx = idx.m[mi].x!;
    let cy = idx.m[mi].y!;
    const nm = idx.m[mi + 1];
    if (nm && nm.k === 'm' && nm.t - idx.m[mi].t < 150) {
      const f = (T - idx.m[mi].t) / (nm.t - idx.m[mi].t);
      cx += (nm.x! - cx) * f; cy += (nm.y! - cy) * f;
    }
    cx *= k; cy *= k;
    trail.push([cx, cy]);
    if (trail.length > 1) {
      for (let i = 1; i < trail.length; i++) {
        ctx.strokeStyle = `rgba(124,242,176,${(i / trail.length) * 0.55})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(trail[i - 1][0], trail[i - 1][1]); ctx.lineTo(trail[i][0], trail[i][1]); ctx.stroke();
      }
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = '#f2f5f7';
    ctx.strokeStyle = '#06080a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ARROW.forEach(([ax, ay], i) => (i ? ctx.lineTo(ax, ay) : ctx.moveTo(ax, ay)));
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // Overlays.
  const hv = lastAt(idx.vis, T, byT);
  overlay.hidden = hv >= 0 && idx.vis[hv].k === 'h';
  overlay.awayFor = overlay.hidden ? fmt(T - idx.vis[hv].t) : '';
  const ki = lastAt(idx.k, T, x => x);
  overlay.typing = ki >= 0 && T - idx.k[ki] < 450;
};

// Marks under the scrubber: tab-away stretches, clicks, highlights and keys.
const drawTicks = () => {
  const el = ticks.value;
  if (!el) return;
  const dpr = window.devicePixelRatio || 1;
  const W = el.clientWidth;
  const H = el.clientHeight;
  if (!W || !H) return;
  if (el.width !== Math.round(W * dpr)) { el.width = Math.round(W * dpr); el.height = Math.round(H * dpr); }
  const ctx = el.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const { R, V } = clockPoints();
  const total = V[V.length - 1] || 1;
  const pos = (t: number) => (mapTime(R, V, t) / total) * W;
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, H / 2 - 1, W, 2);
  // Away stretches.
  ctx.fillStyle = 'rgba(251,113,133,0.55)';
  for (let i = 0; i < idx.vis.length; i++) {
    if (idx.vis[i].k !== 'h') continue;
    const end = idx.vis[i + 1]?.t ?? R[R.length - 1];
    const a = pos(idx.vis[i].t);
    ctx.fillRect(a, H / 2 - 1, Math.max(2, pos(end) - a), 2);
  }
  ctx.fillStyle = 'rgba(181,190,199,0.35)';
  for (const t of idx.k) ctx.fillRect(pos(t), H / 2 + 2, 1, 3);
  ctx.fillStyle = 'rgba(252,211,77,0.9)';
  for (const e of idx.x) ctx.fillRect(pos(e.t) - 1, 1, 2, H / 2 - 2);
  ctx.fillStyle = 'rgba(124,242,176,0.9)';
  for (const e of idx.c) ctx.fillRect(pos(e.t) - 0.5, 2, 1.5, H / 2 - 3);
  Object.assign(counts, { m: idx.m.length - idx.c.filter(e => e.k === 't').length, s: idx.s.length, c: idx.c.length, k: idx.k.length, x: idx.x.length });
};

// ---- Playback ----------------------------------------------------------------------
let raf = 0;
let lastFrame = 0;
let onScreen = false;
let io: IntersectionObserver | null = null;

const loop = (now: number) => {
  raf = 0;
  ingest();
  if (playing.value) {
    const dt = Math.min(100, now - lastFrame);
    vt.value = Math.min(duration.value, vt.value + dt * speed.value);
    if (vt.value >= duration.value) {
      playing.value = false;
      following.value = true;
    }
  }
  lastFrame = now;
  frame();
  updateCaption();
  if (onScreen && document.visibilityState === 'visible') raf = requestAnimationFrame(loop);
};
const kick = () => { if (!raf && onScreen) { lastFrame = performance.now(); raf = requestAnimationFrame(loop); } };

const togglePlay = () => {
  if (playing.value) {
    playing.value = false;
    return;
  }
  snapshot();
  if (following.value || vt.value >= duration.value - 50) vt.value = 0;
  following.value = false;
  playing.value = true;
  kick();
};

const scrub = (e: Event) => {
  const v = Number((e.target as HTMLInputElement).value);
  vt.value = v;
  following.value = v >= duration.value - 30;
  frame();
  updateCaption();
};

// The log line for the moment on screen.
const caption = ref<{ at: number; text: string } | null>(null);
let lastCaptionT = -1;
const updateCaption = () => {
  const T = realT.value;
  if (Math.abs(T - lastCaptionT) < 120) return;
  lastCaptionT = T;
  if (following.value && !playing.value) { caption.value = null; return; }
  const entry = state.entries.find(en => en.t - state.startedAt <= T);
  caption.value = entry ? { at: entry.t - state.startedAt, text: entry.text } : null;
};

// ---- Side panel ---------------------------------------------------------------------
const stats = computed(() => {
  void endT.value;
  const bytes = timeline.length * 30;
  return [
    { k: 'events', v: timeline.length.toLocaleString() },
    { k: 'size', v: bytes > 1e6 ? `≈ ${(bytes / 1e6).toFixed(1)} MB` : `≈ ${Math.max(1, Math.round(bytes / 1024))} KB` },
    { k: 'pointer samples', v: counts.m.toLocaleString() },
    { k: 'scroll positions', v: counts.s.toLocaleString() },
    { k: 'clicks and taps', v: counts.c.toLocaleString() },
    { k: 'keystrokes', v: `${counts.k.toLocaleString()} (timing)` },
    { k: 'highlights', v: counts.x.toLocaleString() },
    { k: 'time away', v: fmt(state.timeAwayMs) },
  ];
});

// ---- Lifecycle ---------------------------------------------------------------------
let slow: number | undefined;
let lastWidth = window.innerWidth;
const onResize = () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  aspect.value = `${window.innerWidth} / ${window.innerHeight}`;
  nextTick(() => { snapshot(); drawTicks(); frame(); });
};

onMounted(() => {
  ingest();
  nextTick(() => { snapshot(); drawTicks(); frame(); });
  // Re-measure the page now and then: sections grow as they fill in.
  slow = window.setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    ingest();
    drawTicks();
    if (!playing.value && Math.abs(document.documentElement.scrollHeight - docH) > 4) snapshot();
  }, 1000);
  io = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) { snapshot(); kick(); }
  });
  if (root.value) io.observe(root.value);
  document.addEventListener('visibilitychange', kick);
  window.addEventListener('resize', onResize);
});

onUnmounted(() => {
  cancelAnimationFrame(raf);
  window.clearInterval(slow);
  io?.disconnect();
  document.removeEventListener('visibilitychange', kick);
  window.removeEventListener('resize', onResize);
});
</script>

<style scoped>
.fade-enter-active, .fade-leave-active { transition: opacity .25s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

/* The scrubber: a transparent track over the tick marks, with a thin playhead. */
.scrub { -webkit-appearance: none; appearance: none; background: transparent; cursor: pointer; margin: 0; }
.scrub:focus-visible { outline: 2px solid #7cf2b0; outline-offset: 2px; border-radius: 4px; }
.scrub::-webkit-slider-runnable-track { height: 100%; background: transparent; }
.scrub::-moz-range-track { height: 100%; background: transparent; }
.scrub::-webkit-slider-thumb {
  -webkit-appearance: none; appearance: none;
  width: 3px; height: 26px; margin-top: 3px; border-radius: 2px;
  background: #f2f5f7; box-shadow: 0 0 10px rgba(124, 242, 176, .8);
}
.scrub::-moz-range-thumb {
  width: 3px; height: 26px; border: 0; border-radius: 2px;
  background: #f2f5f7; box-shadow: 0 0 10px rgba(124, 242, 176, .8);
}
</style>
