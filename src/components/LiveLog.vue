<template>
  <div class="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] print:hidden sm:inset-x-auto sm:right-5 sm:bottom-5 sm:p-0 dock-in">
    <!-- One shell that morphs between the pill and the panel. Its content is
         pinned to the bottom-right corner, so the edges sweep open around it. -->
    <div ref="shell"
         class="glass relative flex flex-col items-end justify-end overflow-hidden rounded-xl transition-[background-color,border-color,box-shadow] duration-300"
         :class="open ? 'bg-ink-900' : 'bg-ink-900/[0.94] hover:border-mint/25 hover:bg-ink-800/90 hover:shadow-[0_30px_80px_rgba(0,0,0,.45),0_0_30px_-10px_rgba(124,242,176,.4)]'"
         @keydown.esc="open && toggle(false)">
      <Transition name="swap" @before-leave="pin">
        <!-- Collapsed: one line with the latest event, so it never covers the page. -->
        <button v-if="!open" ref="pill" @click="toggle(true)" aria-label="Open the live log" :aria-expanded="false"
                class="group flex min-h-[48px] w-full shrink-0 items-center gap-3 px-4 py-2.5 text-left font-mono text-[12.5px] text-[#d7dde3] sm:w-auto sm:max-w-md">
          <span class="h-2 w-2 shrink-0 rounded-full" :class="state.paused ? 'bg-fog' : 'animate-pulse2 bg-rose-400 shadow-[0_0_10px_rgba(251,113,133,.8)]'"></span>
          <Transition name="ticker" mode="out-in">
            <span :key="latest?.id" class="min-w-0 flex-1 truncate">{{ latest?.text || 'live log' }}</span>
          </Transition>
          <span class="shrink-0 tabular-nums text-mint">{{ state.entries.length }}</span>
          <svg class="h-3.5 w-3.5 shrink-0 text-fog transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:text-haze" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 15l7-7 7 7" /></svg>
        </button>

        <div v-else class="flex max-h-[60vh] w-full shrink-0 flex-col sm:max-h-[52vh] sm:w-[24rem]" role="region" aria-label="Live log">
          <header class="flex items-center gap-3 border-b border-white/[0.07] px-4 py-3">
            <span class="h-2 w-2 shrink-0 rounded-full" :class="state.paused ? 'bg-fog' : 'animate-pulse2 bg-rose-400'"></span>
            <div class="min-w-0 flex-1">
              <p class="label">live log</p>
              <p class="mt-0.5 text-[12px] text-haze">{{ state.entries.length }} events · nothing leaves your browser</p>
            </div>
            <button @click="setPaused(!state.paused)" class="btn-ghost h-9 min-h-0 px-3 text-[12px]">
              {{ state.paused ? 'resume' : 'pause' }}
            </button>
            <button ref="minimize" @click="toggle(false)" class="btn-ghost h-9 min-h-0 w-9 px-0" aria-label="Minimize log" :aria-expanded="true">
              <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" /></svg>
            </button>
          </header>
          <ol class="overflow-y-auto overscroll-contain px-4 py-2 font-mono text-[12.5px]">
            <TransitionGroup name="log">
              <li v-for="entry in state.entries" :key="entry.id" class="flex gap-3 py-1.5">
                <span class="w-10 shrink-0 pt-px text-right tabular-nums text-mint/80">{{ offset(entry.t) }}</span>
                <span class="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full" :class="dot[entry.kind] || 'bg-fog'"></span>
                <span class="min-w-0 break-words leading-snug text-[#d7dde3]">{{ entry.text }}</span>
              </li>
            </TransitionGroup>
          </ol>
        </div>
      </Transition>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref } from 'vue';
import { useBehaviorTracker } from '../composables/useBehaviorTracker';
import { reducedMotion } from '../composables/useMotion';

const { state, setPaused } = useBehaviorTracker();
const open = ref(false);
const latest = computed(() => state.entries[0]);

const shell = ref<HTMLElement | null>(null);
const pill = ref<HTMLElement | null>(null);
const minimize = ref<HTMLElement | null>(null);

// The shell's size is animated from where it is now to where the new content
// puts it, so a toggle mid-animation picks up smoothly from the current shape.
const EASE = 'cubic-bezier(.32,.72,0,1)';
let morph: Animation | null = null;
const toggle = async (next: boolean) => {
  const el = shell.value;
  if (!el || next === open.value) return;
  const hadFocus = el.contains(document.activeElement);
  const from = el.getBoundingClientRect();
  morph?.cancel();
  open.value = next;
  await nextTick();
  (next ? minimize.value : hadFocus ? pill.value : null)?.focus({ preventScroll: true });
  if (reducedMotion() || !el.animate) return;
  const to = el.getBoundingClientRect();
  morph = el.animate(
    [
      { width: `${from.width}px`, height: `${from.height}px` },
      { width: `${to.width}px`, height: `${to.height}px` },
    ],
    { duration: next ? 560 : 440, easing: EASE },
  );
  morph.onfinish = () => { morph = null; };
};

// The outgoing content keeps its size and corner while it fades, instead of
// collapsing or pushing the incoming content around.
const pin = (node: Element) => {
  const el = node as HTMLElement;
  el.style.width = `${el.offsetWidth}px`;
  el.style.height = `${el.offsetHeight}px`;
};

onUnmounted(() => morph?.cancel());

const offset = (t: number) => {
  const s = Math.max(0, Math.round((t - state.startedAt) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// Rose for what's sensitive, amber for attention, mint for discovery, grey for the rest.
const dot: Record<string, string> = {
  arrive: 'bg-mint', info: 'bg-fog', tab: 'bg-amber-300', focus: 'bg-amber-300',
  scroll: 'bg-fog', select: 'bg-amber-300', copy: 'bg-amber-300', paste: 'bg-amber-300',
  click: 'bg-haze', rage: 'bg-rose-400', idle: 'bg-fog', exit: 'bg-amber-300',
  resize: 'bg-fog', context: 'bg-haze', shortcut: 'bg-haze', keys: 'bg-rose-400',
  network: 'bg-mint', permission: 'bg-rose-400', detect: 'bg-mint',
  hover: 'bg-amber-300', read: 'bg-haze', shell: 'bg-mint',
};
</script>

<style scoped>
.dock-in { animation: enter-up .7s 1.4s cubic-bezier(.2,.7,.2,1) both; }
/* Content crossfades inside the morphing shell: the old fades out fast,
   the new settles in once the shell has mostly found its shape. */
.swap-enter-active {
  transition: opacity .32s .12s ease, transform .56s cubic-bezier(.32,.72,0,1);
}
.swap-leave-active {
  position: absolute;
  right: 0;
  bottom: 0;
  pointer-events: none;
  transition: opacity .14s ease, transform .3s cubic-bezier(.32,.72,0,1);
}
.swap-enter-from { opacity: 0; transform: translateY(8px) scale(.98); }
.swap-leave-to { opacity: 0; transform: scale(.98); }
.swap-enter-active, .swap-leave-active { transform-origin: bottom right; }
.log-enter-active { transition: all 0.3s ease; }
.log-enter-from { opacity: 0; transform: translateX(8px); }
.ticker-enter-active, .ticker-leave-active { transition: all 0.2s ease; }
.ticker-enter-from { opacity: 0; transform: translateY(6px); }
.ticker-leave-to { opacity: 0; transform: translateY(-6px); }
</style>
