<template>
  <header class="sticky top-0 z-40 border-b border-white/[0.07] bg-ink-950/[0.86] pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150">
    <div class="mx-auto flex max-w-[1180px] flex-wrap items-center gap-x-6 px-4 sm:px-8 lg:flex-nowrap">
      <a href="#" @click.prevent="toTop" class="flex h-12 items-center font-sans text-[18px] font-medium tracking-[-0.03em] text-snow lg:h-14" aria-label="whoami, back to top">
        whoami<span class="ml-0.5 text-mint" aria-hidden="true">_</span>
      </a>
      <span class="ml-auto font-mono text-[12px] tabular-nums text-fog lg:hidden">
        on page <span class="text-snow">{{ elapsed }}</span>
      </span>
      <nav aria-label="Sections" class="relative -mx-4 w-[calc(100%+2rem)] min-w-0 lg:mx-0 lg:w-auto lg:flex-1">
        <div ref="track" @scroll.passive="edges" class="no-scrollbar relative flex gap-1 overflow-x-auto lg:gap-0.5 scroll-smooth px-2 lg:px-0">
          <a v-for="item in items" :key="item.id" :href="'#' + item.id" :ref="el => setRef(item.id, el)"
             @click.prevent="emit('go', item.id)"
             :aria-current="item.id === activeId ? 'true' : undefined"
             class="flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 font-mono text-[12.5px] transition-colors duration-200 lg:px-2 lg:text-[12px]"
             :class="item.id === activeId ? 'text-snow' : 'text-fog hover:text-haze'">
            <span class="text-mint/80">{{ item.num }}</span>{{ item.label }}
          </a>
          <span class="pointer-events-none absolute bottom-0 h-px bg-mint transition-all duration-500 ease-[cubic-bezier(.2,.7,.2,1)]"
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

const props = defineProps<{
  items: Array<{ id: string; label: string; num: string }>;
  activeId: string;
}>();
const emit = defineEmits<{ go: [id: string] }>();

const { state } = useBehaviorTracker();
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
});
onUnmounted(() => {
  window.clearInterval(timer);
  window.removeEventListener('resize', onResize);
});
</script>
