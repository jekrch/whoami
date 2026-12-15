<template>
  <!-- Decoration only: a perspective grid floor and a slowly turning wireframe cube. -->
  <div class="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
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
  </div>
</template>

<style scoped>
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
