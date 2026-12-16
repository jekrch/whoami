<template>
  <!-- With a mouse, a targeting box snaps to the value under the pointer and
       labels it with live coordinates: the page sees where you point.
       Decoration only, and moved directly in the DOM, outside Vue, every frame. -->
  <div v-if="enabled" ref="box" class="reticle" aria-hidden="true"><span ref="tag" class="reticle-tag"></span></div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { reducedMotion } from '../composables/useMotion';

// Rows of facts, and anything else marked data-target="name".
const TARGETS = '.kv, [data-target]';

const enabled = typeof window !== 'undefined'
  && window.matchMedia('(hover: hover) and (pointer: fine)').matches
  && !reducedMotion();
const box = ref<HTMLElement | null>(null);
const tag = ref<HTMLElement | null>(null);

let x = 0;
let y = 0;
let raf = 0;
let shown = false;
let current: Element | null = null;

const labelOf = (el: Element) =>
  (el.getAttribute('data-target') || el.querySelector('dt')?.textContent || '').trim().replace(/\s+/g, ' ');

const hide = () => {
  if (!shown || !box.value) return;
  box.value.classList.remove('is-on');
  shown = false;
  current = null;
};

const paint = () => {
  raf = 0;
  const b = box.value;
  const t = tag.value;
  if (!b || !t) return;
  const under = document.elementFromPoint(x, y);
  const el = under?.closest(TARGETS) ?? null;
  if (!el) return hide();
  const r = el.getBoundingClientRect();
  // Jump straight to the first target instead of flying in from the corner.
  if (!shown) b.classList.add('no-ease');
  b.style.transform = `translate(${Math.round(r.left - 7)}px, ${Math.round(r.top - 4)}px)`;
  b.style.width = `${Math.round(r.width + 14)}px`;
  b.style.height = `${Math.round(r.height + 8)}px`;
  t.textContent = `${labelOf(el) || 'target'} · x${Math.round(x)} y${Math.round(y)}`;
  if (!shown) {
    void b.offsetWidth;
    b.classList.remove('no-ease');
    b.classList.add('is-on');
    shown = true;
  }
  current = el;
};

const queue = () => { if (!raf) raf = requestAnimationFrame(paint); };
const onMove = (e: PointerEvent) => {
  if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
  x = e.clientX;
  y = e.clientY;
  queue();
};
// On scroll the pointer stays put but the page moves under it.
const onScroll = () => { if (shown || current) queue(); };
const onLeave = () => hide();

onMounted(() => {
  if (!enabled) return;
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave);
  window.addEventListener('blur', onLeave);
});
onUnmounted(() => {
  if (!enabled) return;
  window.removeEventListener('pointermove', onMove);
  window.removeEventListener('scroll', onScroll);
  document.documentElement.removeEventListener('pointerleave', onLeave);
  window.removeEventListener('blur', onLeave);
  cancelAnimationFrame(raf);
});
</script>

<style scoped>
.reticle {
  position: fixed;
  left: 0;
  top: 0;
  z-index: 35;
  pointer-events: none;
  opacity: 0;
  --c: rgba(124, 242, 176, 0.9);
  --l: 7px;
  background:
    linear-gradient(var(--c), var(--c)) top left / var(--l) 1px no-repeat,
    linear-gradient(var(--c), var(--c)) top left / 1px var(--l) no-repeat,
    linear-gradient(var(--c), var(--c)) top right / var(--l) 1px no-repeat,
    linear-gradient(var(--c), var(--c)) top right / 1px var(--l) no-repeat,
    linear-gradient(var(--c), var(--c)) bottom left / var(--l) 1px no-repeat,
    linear-gradient(var(--c), var(--c)) bottom left / 1px var(--l) no-repeat,
    linear-gradient(var(--c), var(--c)) bottom right / var(--l) 1px no-repeat,
    linear-gradient(var(--c), var(--c)) bottom right / 1px var(--l) no-repeat;
  transition: transform .16s cubic-bezier(.2,.7,.2,1), width .16s cubic-bezier(.2,.7,.2,1), height .16s cubic-bezier(.2,.7,.2,1), opacity .2s;
}
.reticle.no-ease {
  transition: opacity .2s;
}
.reticle.is-on {
  opacity: 1;
}
.reticle-tag {
  position: absolute;
  left: 0;
  bottom: 100%;
  margin-bottom: 3px;
  padding: 1px 6px;
  border-radius: 2px;
  background: #7cf2b0;
  color: #06080a;
  font: 500 11px/1.5 'Geist Mono', ui-monospace, monospace;
  white-space: nowrap;
}
@media print {
  .reticle { display: none; }
}
</style>
