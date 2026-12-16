<template>
  <div class="tile p-4 sm:p-5">
    <div class="flex flex-col gap-5 lg:flex-row lg:items-center">
      <canvas ref="canvas" :width="W" :height="H" role="img"
              :aria-label="`Your case file: ID ${id || 'pending'}, privacy score ${score.value} of 100, drawn with your fingerprint pattern.`"
              class="w-full rounded-lg border border-white/10 lg:w-[58%]"></canvas>
      <div class="min-w-0 flex-1">
        <h3 class="font-medium text-snow">Share your case file</h3>
        <p class="mt-2 text-[14px] leading-relaxed text-haze">
          Your fingerprint pattern, ID and score on one card. It leaves out your IP address and location, so it's safe to post.
        </p>
        <div class="mt-4 flex flex-wrap gap-2">
          <button @click="copy" class="btn" :disabled="!ready">{{ copyLabel }}</button>
          <button @click="download" class="btn-ghost" :disabled="!ready">download png</button>
        </div>
        <p class="mt-2 min-h-[1.25rem] font-mono text-[12px] text-fog" aria-live="polite">{{ status }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useDigitalFingerprint } from '../composables/useDigitalFingerprint';
import { useInferences } from '../composables/useInferences';
import { logEvent } from '../composables/useBehaviorTracker';
import { TOTAL_BITS, formatOneIn, glyphCells, shortId } from '../entropy';

const W = 1200;
const H = 630;
const MINT = '#7cf2b0';

const { fingerprint, userInfo, webglFingerprint } = useDigitalFingerprint();
const inf = useInferences();
const score = computed(() => inf.score.value);
const id = computed(() => shortId(fingerprint.hash));

const canvas = ref<HTMLCanvasElement | null>(null);
const ready = ref(false);
const status = ref('');
const copyLabel = ref('copy image');

// Cut text to fit a width, with an ellipsis.
const fit = (ctx: CanvasRenderingContext2D, text: string, max: number) => {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
};

const corners = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, l: number) => {
  ctx.beginPath();
  for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
    ctx.moveTo(cx + dx * l, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * l);
  }
  ctx.stroke();
};

const draw = async () => {
  const c = canvas.value;
  const ctx = c?.getContext('2d');
  if (!c || !ctx) return;
  try {
    await Promise.all([
      document.fonts.load("500 72px 'Geist Mono'"),
      document.fonts.load("400 22px 'Geist Mono'"),
      document.fonts.load("500 38px 'Geist'"),
    ]);
  } catch { /* draw with fallbacks */ }

  // Ground: near-black with a glow overhead and a faint grid.
  const bg = ctx.createLinearGradient(0, 0, W * 0.6, H);
  bg.addColorStop(0, '#0c1218');
  bg.addColorStop(0.7, '#06080a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.8, -60, 0, W * 0.8, -60, 640);
  glow.addColorStop(0, 'rgba(124,242,176,0.17)');
  glow.addColorStop(1, 'rgba(124,242,176,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(124,242,176,0.045)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0.5; x < W; x += 48) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
  for (let y = 0.5; y < H; y += 48) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(124,242,176,0.28)';
  ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
  ctx.strokeStyle = 'rgba(124,242,176,0.6)';
  corners(ctx, 24, 24, W - 48, H - 48, 18);

  const left = 72;
  const textMax = W - 72 - 300 - 64 - left;
  ctx.textBaseline = 'alphabetic';

  // Brand.
  ctx.font = "400 30px 'Geist Mono', monospace";
  ctx.fillStyle = 'rgba(124,242,176,0.7)';
  ctx.fillText('>', left, 108);
  ctx.font = "500 38px 'Geist', sans-serif";
  ctx.fillStyle = '#f2f5f7';
  ctx.fillText('whoami', left + 30, 108);
  const bw = ctx.measureText('whoami').width;
  ctx.fillStyle = MINT;
  ctx.fillText('_', left + 32 + bw, 108);

  // The ID, glowing.
  ctx.font = "500 72px 'Geist Mono', monospace";
  ctx.fillStyle = '#f2f5f7';
  ctx.shadowColor = 'rgba(124,242,176,0.45)';
  ctx.shadowBlur = 28;
  ctx.fillText(fit(ctx, id.value || '····-····-····', textMax), left, 222);
  ctx.shadowBlur = 0;

  ctx.font = "400 24px 'Geist Mono', monospace";
  ctx.fillStyle = MINT;
  ctx.fillText(fit(ctx, `${TOTAL_BITS.toFixed(1)} bits · one in ${formatOneIn(TOTAL_BITS)} browsers`, textMax), left, 268);

  // Key facts, as label and value.
  const rows: [string, string][] = [
    ['browser', userInfo.browserNameVersion],
    ['system', userInfo.osNameVersion],
    ['gpu', webglFingerprint.renderer || 'hidden'],
    ['privacy', `${score.value.value}/100 · ${score.value.grade.toLowerCase()}`],
  ];
  ctx.font = "400 22px 'Geist Mono', monospace";
  rows.forEach(([k, v], i) => {
    const y = 352 + i * 42;
    ctx.fillStyle = '#8f9aa5';
    ctx.fillText(k, left, y);
    ctx.fillStyle = k === 'privacy' ? (score.value.value >= 80 ? MINT : score.value.value >= 60 ? '#fde68a' : '#fda4af') : '#e9eef2';
    ctx.fillText(fit(ctx, v || 'unknown', textMax - 140), left + 140, y);
  });

  ctx.font = "400 18px 'Geist Mono', monospace";
  ctx.fillStyle = '#8f9aa5';
  ctx.fillText(`${location.host} · see what your browser gives away`, left, H - 56);

  // The fingerprint pattern.
  const size = 300;
  const gx = W - 72 - size;
  const gy = (H - size) / 2;
  const gap = 10;
  const cell = (size - gap * 6) / 7;
  glyphCells(fingerprint.hash).forEach((on, i) => {
    const x = gx + (i % 7) * (cell + gap);
    const y = gy + Math.floor(i / 7) * (cell + gap);
    ctx.fillStyle = on ? MINT : 'rgba(255,255,255,0.05)';
    ctx.shadowColor = on ? 'rgba(124,242,176,0.45)' : 'transparent';
    ctx.shadowBlur = on ? 18 : 0;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, cell, cell, 5); else ctx.rect(x, y, cell, cell);
    ctx.fill();
  });
  ctx.shadowBlur = 0;

  // Scan lines over everything.
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);

  ready.value = !!fingerprint.hash;
};

const blob = () => new Promise<Blob>((resolve, reject) =>
  canvas.value?.toBlob(b => (b ? resolve(b) : reject(new Error('empty canvas'))), 'image/png') ?? reject(new Error('no canvas')));

const copy = async () => {
  try {
    // The promise form keeps Safari happy: the item is made inside the click.
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob() })]);
    copyLabel.value = 'copied';
    status.value = 'Paste it anywhere that takes images.';
    logEvent('copy', 'You copied your case file image.');
    setTimeout(() => { copyLabel.value = 'copy image'; }, 2000);
  } catch {
    status.value = "This browser won't copy images. Use download instead.";
  }
};

const download = async () => {
  try {
    const url = URL.createObjectURL(await blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = `whoami-${id.value || 'case-file'}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    logEvent('info', 'You downloaded your case file image.');
  } catch {
    status.value = 'Could not make the image.';
  }
};

onMounted(draw);
watch(() => [fingerprint.hash, score.value.value, userInfo.browserNameVersion, webglFingerprint.renderer], draw);
</script>
