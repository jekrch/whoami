<template>
  <header class="sticky top-0 z-40 border-b border-white/[0.07] bg-ink-950/[0.86] pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150">
    <span class="pointer-events-none absolute inset-x-0 top-0 h-px origin-left bg-gradient-to-r from-mint/10 via-mint/60 to-mint shadow-[0_0_8px_rgba(124,242,176,.6)]"
          :style="{ transform: `scaleX(${progress})` }" aria-hidden="true"></span>
    <div class="mx-auto flex max-w-[1180px] flex-wrap items-center gap-x-6 px-4 sm:px-8 lg:flex-nowrap">
      <a href="#" @click.prevent="toTop" class="group flex h-12 items-center font-sans text-[18px] font-medium tracking-[-0.03em] text-snow lg:h-14" aria-label="whoami, back to top">
        <span class="mr-1.5 font-mono text-[14px] text-mint/70 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden="true">&gt;</span>whoami<span class="ml-0.5 text-mint" aria-hidden="true">_</span>
      </a>
      <span class="ml-auto font-mono text-[12px] tabular-nums text-fog lg:hidden">
        on page <span class="text-snow">{{ elapsed }}</span>
      </span>
      <div class="-mr-2 flex items-center lg:order-last lg:ml-1 lg:mr-0">
        <button @click="sound.toggle" :aria-pressed="sound.enabled.value" :aria-label="sound.enabled.value ? 'Turn sound off' : 'Turn sound on'"
                :title="sound.enabled.value ? 'Sound on' : 'Sound off'"
                class="flex h-11 w-10 items-center justify-center transition-colors duration-200"
                :class="sound.enabled.value ? 'text-mint' : 'text-fog hover:text-haze'">
          <svg class="h-[17px] w-[17px]" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
            <template v-if="sound.enabled.value"><path d="M15.5 9a4 4 0 010 6" /><path d="M18 6.5a7.5 7.5 0 010 11" /></template>
            <template v-else><path d="M16 10l4 4M20 10l-4 4" /></template>
          </svg>
        </button>
        <button @click="shell.toggle()" :aria-expanded="shell.open.value" aria-label="Open the shell" title="Shell (press `)"
                class="group flex h-11 items-center gap-1.5 px-2 font-mono text-[12.5px] transition-colors duration-200"
                :class="shell.open.value ? 'text-snow' : 'text-fog hover:text-haze'">
          <span class="text-mint/70 transition-colors group-hover:text-mint" aria-hidden="true">&gt;_</span><span class="hidden sm:inline">shell</span><kbd class="kbd hidden lg:inline-block">`</kbd>
        </button>
      </div>
      <nav aria-label="Sections" class="relative -mx-4 w-[calc(100%+2rem)] min-w-0 lg:mx-0 lg:w-auto lg:flex-1">
        <div ref="track" @scroll.passive="edges" class="no-scrollbar relative flex gap-1 overflow-x-auto lg:gap-0.5 scroll-smooth px-2 lg:px-0">
          <a v-for="item in items" :key="item.id" :href="'#' + item.id" :ref="el => setRef(item.id, el)"
             @click.prevent="emit('go', item.id)"
             :aria-current="item.id === activeId ? 'true' : undefined"
             :aria-keyshortcuts="String(Number(item.num)).split('').join(' ')" :title="`${item.label} (type ${Number(item.num)})`"
             class="flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 font-mono text-[12.5px] transition-colors duration-200 lg:px-2 lg:text-[12px]"
             :class="item.id === activeId ? 'text-snow' : 'text-fog hover:text-haze'">
            <span class="transition-colors duration-200" :class="item.id === activeId ? 'text-mint' : 'text-mint/50'">{{ item.num }}</span>{{ item.label }}
          </a>
          <span class="pointer-events-none absolute bottom-0 h-px bg-mint shadow-[0_0_10px_rgba(124,242,176,.9)] transition-all duration-500 ease-[cubic-bezier(.2,.7,.2,1)]"
                :style="{ left: bar.left + 'px', width: bar.width + 'px', opacity: bar.width ? 1 : 0 }"></span>
        </div>
        <!-- Fades that show when the tab strip has more to scroll to. -->
        <span v-if="canLeft" class="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-ink-950 to-transparent" aria-hidden="true"></span>
        <span v-if="canRight" class="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-ink-950 to-transparent" aria-hidden="true"></span>
      </nav>
    </div>
  </header>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, reactive, ref, watch, computed } from 'vue';
import { useBehaviorTracker } from '../composables/useBehaviorTracker';
import { useSound } from '../composables/useSound';
import { useShell } from '../composables/useShell';

const props = defineProps<{
  items: Array<{ id: string; label: string; num: string }>;
  activeId: string;
}>();
const emit = defineEmits<{ go: [id: string] }>();

const { state } = useBehaviorTracker();
const sound = useSound();
const shell = useShell();
const now = ref(Date.now());
const elapsed = computed(() => {
  const s = Math.max(0, Math.floor((now.value - state.startedAt) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
});

const track = ref<HTMLElement | null>(null);
const refs = new Map<string, HTMLElement>();
const setRef = (id: string, el: any) => { if (el) refs.set(id, el as HTMLElement); };
const bar = reactive({ left: 0, width: 0 });
const canLeft = ref(false);
const canRight = ref(false);
const edges = () => {
  const t = track.value;
  if (!t) return;
  canLeft.value = t.scrollLeft > 2;
  canRight.value = t.scrollLeft + t.clientWidth < t.scrollWidth - 2;
};

const place = (smooth = true) => {
  const el = refs.get(props.activeId);
  const t = track.value;
  if (!el || !t) { bar.width = 0; return; }
  const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
  bar.left = el.offsetLeft + pad;
  bar.width = el.offsetWidth - pad * 2;
  // Keep the active tab in view without moving the page.
  const target = el.offsetLeft - t.clientWidth / 2 + el.offsetWidth / 2;
  t.scrollTo({ left: Math.max(0, target), behavior: smooth ? 'smooth' : 'auto' });
  edges();
};

// How far down the page the reader is, 0 to 1.
const progress = ref(0);
let scrollRaf = 0;
const onScroll = () => {
  if (scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.value = max > 0 ? Math.min(1, window.scrollY / max) : 0;
  });
};

const toTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });

let timer: number | undefined;
const onResize = () => place(false);

watch(() => props.activeId, () => nextTick(() => place()));
onMounted(() => {
  nextTick(() => place(false));
  // Fonts change tab widths once they load.
  document.fonts?.ready.then(() => place(false));
  timer = window.setInterval(() => { now.value = Date.now(); }, 1000);
  window.addEventListener('resize', onResize);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
});
onUnmounted(() => {
  window.clearInterval(timer);
  window.removeEventListener('resize', onResize);
  window.removeEventListener('scroll', onScroll);
  cancelAnimationFrame(scrollRaf);
});
</script>
