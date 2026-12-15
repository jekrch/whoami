<template>
  <!-- Decoration only: a glow overhead, a perspective grid floor, a slowly turning
       wireframe cube, a soft light that trails the cursor, and film grain. -->
  <div class="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
    <div class="aurora"></div>
    <div ref="spot" class="spot"></div>
    <div class="floor">
      <div class="floor-grid"></div>
    </div>
    <div class="cube-wrap hidden xl:block">
      <div class="cube">
        <div class="face" style="transform: translateZ(85px)"></div>
        <div class="face" style="transform: rotateY(90deg) translateZ(85px)"></div>
        <div class="face" style="transform: rotateY(180deg) translateZ(85px)"></div>
        <div class="face" style="transform: rotateY(-90deg) translateZ(85px)"></div>
        <div class="face" style="transform: rotateX(90deg) translateZ(85px)"></div>
        <div class="face" style="transform: rotateX(-90deg) translateZ(85px)"></div>
        <div class="face inner"></div>
      </div>
    </div>
    <div class="grain"></div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { reducedMotion } from '../composables/useMotion';

// The glow eases after the cursor rather than sticking to it.
const spot = ref<HTMLElement | null>(null);
let target = { x: 0, y: 0 };
let pos = { x: 0, y: 0 };
let raf = 0;

const step = () => {
  pos.x += (target.x - pos.x) * 0.08;
  pos.y += (target.y - pos.y) * 0.08;
  if (spot.value) spot.value.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
  raf = Math.abs(target.x - pos.x) + Math.abs(target.y - pos.y) > 0.5 ? requestAnimationFrame(step) : 0;
};

const onMove = (e: PointerEvent) => {
  target = { x: e.clientX, y: e.clientY };
  if (spot.value && !spot.value.classList.contains('on')) {
    pos = { ...target };
    spot.value.classList.add('on');
  }
  if (!raf) raf = requestAnimationFrame(step);
};

const enabled = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches && !reducedMotion();

onMounted(() => {
  if (enabled()) window.addEventListener('pointermove', onMove, { passive: true });
});
onUnmounted(() => {
  window.removeEventListener('pointermove', onMove);
  cancelAnimationFrame(raf);
});
</script>

<style scoped>
.aurora {
  position: absolute;
  left: 50%;
  top: -38vh;
  width: 130vw;
  height: 85vh;
  background: radial-gradient(ellipse at center, rgba(124, 242, 176, 0.11), rgba(124, 242, 176, 0.035) 38%, transparent 68%);
  transform: translateX(-50%);
  animation: breathe 16s ease-in-out infinite alternate;
}
@keyframes breathe {
  from { opacity: 0.65; transform: translateX(-50%) scale(1); }
  to { opacity: 1; transform: translateX(-53%) scale(1.08); }
}
.spot {
  position: absolute;
  left: -320px;
  top: -320px;
  width: 640px;
  height: 640px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(124, 242, 176, 0.075), rgba(124, 242, 176, 0.02) 35%, transparent 65%);
  opacity: 0;
  transition: opacity 1.2s;
  will-change: transform;
}
.spot.on {
  opacity: 1;
}
.grain {
  position: absolute;
  inset: 0;
  opacity: 0.045;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}
.floor {
  position: absolute;
  left: -30%;
  right: -30%;
  bottom: 0;
  height: 60vh;
  overflow: hidden;
  transform: perspective(700px) rotateX(62deg);
  transform-origin: bottom;
  -webkit-mask-image: linear-gradient(to top, #000 5%, transparent 85%);
  mask-image: linear-gradient(to top, #000 5%, transparent 85%);
}
.floor-grid {
  position: absolute;
  inset: -48px 0 0 0;
  background-image:
    linear-gradient(rgba(124, 242, 176, 0.09) 1px, transparent 1px),
    linear-gradient(90deg, rgba(124, 242, 176, 0.09) 1px, transparent 1px);
  background-size: 48px 48px;
  animation: drift 6s linear infinite;
  will-change: transform;
}
@keyframes drift {
  to { transform: translateY(48px); }
}
.cube-wrap {
  /* In the gap between the page title and the header stats. */
  position: absolute;
  top: 78px;
  left: calc(50% - 40px);
  width: 170px;
  height: 170px;
  perspective: 900px;
  opacity: 0.9;
}
.cube {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
  animation: spin 36s linear infinite;
}
.face {
  position: absolute;
  inset: 0;
  border: 1px solid rgba(124, 242, 176, 0.28);
}
.face.inner {
  inset: 54px;
  border-color: rgba(124, 242, 176, 0.5);
  transform: rotateX(45deg) rotateY(45deg);
}
@keyframes spin {
  from { transform: rotateX(-22deg) rotateY(0deg); }
  to { transform: rotateX(-22deg) rotateY(360deg); }
}
</style>
