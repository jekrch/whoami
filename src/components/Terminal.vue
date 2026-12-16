<template>
  <!-- A real shell over the page's own data. ` toggles it; esc closes it. -->
  <Transition name="shell">
    <div v-if="open" class="fixed inset-x-0 top-0 z-50 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-8 print:hidden"
         @keydown.esc.prevent="close">
      <div role="dialog" aria-label="Shell" aria-modal="false"
           class="glass mx-auto flex max-h-[min(62vh,480px)] max-w-[920px] flex-col overflow-hidden !bg-ink-900 font-mono text-[13px]"
           @click="focusInput">
        <header class="flex items-center gap-3 border-b border-white/[0.07] py-1.5 pl-4 pr-1.5">
          <span class="h-2 w-2 shrink-0 rounded-full bg-mint shadow-[0_0_10px_rgba(124,242,176,.7)]"></span>
          <span class="label">shell</span>
          <span class="ml-auto hidden text-[11.5px] text-fog sm:inline">tab completes · ↑ history · esc closes</span>
          <button @click.stop="close" class="btn-ghost ml-auto h-9 min-h-0 w-9 border-transparent bg-transparent px-0 sm:ml-2" aria-label="Close the shell">
            <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-width="2" d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>
        <div ref="outEl" class="min-h-[8rem] flex-1 overflow-y-auto overscroll-contain px-4 py-3" role="log" aria-live="polite">
          <div v-for="l in lines" :key="l.id" class="whitespace-pre-wrap break-words leading-relaxed" :class="lineClass[l.kind]"><span v-if="l.kind === 'cmd'" class="text-mint" aria-hidden="true">$ </span>{{ l.text }}</div>
        </div>
        <form class="flex items-center gap-2 border-t border-white/[0.07] px-4 transition-shadow focus-within:shadow-[inset_0_1px_0_rgba(124,242,176,.45)]" @submit.prevent="submit">
          <label for="shell-input" class="shrink-0 text-mint"><span class="hidden sm:inline">visitor@{{ host }}:</span>~$</label>
          <input id="shell-input" ref="inputEl" v-model="input" @keydown="onInputKey"
                 autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send"
                 class="min-w-0 flex-1 bg-transparent py-3 text-[16px] text-snow caret-mint outline-none [caret-shape:block] sm:text-[14px]" />
        </form>
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useShell } from '../composables/useShell';
import { useDigitalFingerprint } from '../composables/useDigitalFingerprint';
import { useInferences } from '../composables/useInferences';
import { useBehaviorTracker } from '../composables/useBehaviorTracker';
import { TOTAL_BITS, formatOneIn, shortId } from '../entropy';

const props = defineProps<{ items: Array<{ id: string; label: string; num: string }> }>();
const emit = defineEmits<{ go: [id: string] }>();

const { open, toggle } = useShell();
const fp = useDigitalFingerprint();
const inf = useInferences();
const tracker = useBehaviorTracker();
const host = location.hostname || 'localhost';

type Kind = 'cmd' | 'out' | 'err' | 'em';
const lineClass: Record<Kind, string> = { cmd: 'text-snow', out: 'text-haze', err: 'text-rose-300', em: 'text-mint-200' };
const lines = ref<Array<{ id: number; kind: Kind; text: string }>>([]);
let nextId = 0;
const outEl = ref<HTMLElement | null>(null);
const inputEl = ref<HTMLInputElement | null>(null);
const input = ref('');
const past: string[] = [];
let pastAt = 0;

const print = (text: string, kind: Kind = 'out') => {
  lines.value.push({ id: nextId++, kind, text });
  if (lines.value.length > 400) lines.value.splice(0, lines.value.length - 400);
  nextTick(() => { if (outEl.value) outEl.value.scrollTop = outEl.value.scrollHeight; });
};

// Everything `cat` can read, from the same objects the panels show.
const signals = computed<Record<string, string>>(() => {
  const u = fp.userInfo;
  const w = fp.webglFingerprint;
  const fonts = Object.values(fp.fonts.available || {}).filter(Boolean).length;
  const place = [u.city, u.region, u.country].filter(Boolean).join(', ');
  return {
    ip: u.ipAddress || 'unknown',
    location: place || 'unknown',
    isp: u.isp || 'unknown',
    browser: u.browserNameVersion,
    os: u.osNameVersion,
    platform: u.platform,
    gpu: w.renderer || 'hidden',
    'gpu-vendor': w.vendor || 'hidden',
    cores: String(u.cpuCores),
    memory: u.deviceMemory === 'N/A' ? 'hidden' : `${u.deviceMemory} GB`,
    screen: `${u.screenWidth}×${u.screenHeight} @${u.devicePixelRatio}x, ${u.colorDepth}-bit color`,
    timezone: fp.timezoneInfo.timezone || 'unknown',
    languages: u.languages,
    fonts: `${fonts} detected`,
    canvas: fp.canvasFingerprint.fingerprint ? '…' + fp.canvasFingerprint.fingerprint.slice(-32) : 'blocked',
    audio: fp.audioFingerprint.fingerprint ?? 'blocked',
    hash: fp.fingerprint.hash || 'computing',
    visits: `${fp.history.visitCount}${fp.history.firstVisit ? ` since ${fp.history.firstVisit}` : ''}`,
    score: `${inf.score.value.value}/100, ${inf.score.value.grade.toLowerCase()}`,
    entropy: `about ${TOTAL_BITS.toFixed(1)} bits: one in ${formatOneIn(TOTAL_BITS)}`,
  };
});

const HELP: Array<[string, string]> = [
  ['whoami', 'who this page thinks you are'],
  ['ls', 'list the signals it read'],
  ['cat <signal>', 'print one, e.g. cat gpu'],
  ['uname -a', 'your system in one line'],
  ['cd <section>', 'jump to a section, e.g. cd replay'],
  ['log [n]', 'the last n events from the live log'],
  ['score', 'your privacy score'],
  ['history', 'what you typed here'],
  ['clear', 'clear the screen'],
  ['exit', 'close the shell'],
];
const COMMANDS = ['help', 'whoami', 'ls', 'cat', 'uname', 'cd', 'log', 'score', 'history', 'clear', 'exit', 'date', 'hash'];

const elapsed = (t: number) => {
  const s = Math.max(0, Math.floor((t - tracker.state.startedAt) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const findSection = (arg: string) => {
  const a = arg.toLowerCase().replace(/-/g, ' ');
  return props.items.find(i => i.label === a || Number(i.num) === Number(a))
    || props.items.find(i => i.label.startsWith(a) || i.id === a || i.id === `section-${a}`);
};

const run = (raw: string) => {
  const cmd = raw.trim();
  if (!cmd) return;
  print(cmd, 'cmd');
  past.push(cmd);
  pastAt = past.length;
  tracker.logEvent('shell', `You typed ${JSON.stringify(cmd.length > 40 ? cmd.slice(0, 40) + '…' : cmd)} into the shell.`);
  const [name, ...rest] = cmd.split(/\s+/);
  const arg = rest.join(' ');
  const s = signals.value;
  switch (name) {
    case 'help':
      print(HELP.map(([c, d]) => `${c.padEnd(14)}${d}`).join('\n'));
      break;
    case 'whoami':
      print(`visitor ${shortId(fp.fingerprint.hash) || '(computing)'} · ${s.browser} on ${s.os} · ${s.location}`);
      break;
    case 'ls':
      print(Object.keys(s).join('  '), 'em');
      break;
    case 'cat':
      if (!arg) print('usage: cat <signal>   (ls lists them)', 'err');
      else if (arg in s) print(s[arg]);
      else print(`cat: ${arg}: no such signal`, 'err');
      break;
    case 'uname':
      print(`${s.os} ${s.platform} · ${s.browser} · ${s.cores} cores · ${s.gpu}`);
      break;
    case 'hash':
      print(s.hash, 'em');
      break;
    case 'date':
      print(new Date().toString());
      break;
    case 'score':
      print(s.score);
      break;
    case 'cd': {
      if (!arg || arg === '~' || arg === '..' || arg === '/') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        close();
        break;
      }
      const hit = findSection(arg);
      if (!hit) {
        print(`cd: ${arg}: no such section. try: ${props.items.map(i => i.label.replace(' ', '-')).join('  ')}`, 'err');
        break;
      }
      emit('go', hit.id);
      close();
      break;
    }
    case 'log': {
      const n = Math.min(40, Math.max(1, Number(arg) || 8));
      const entries = tracker.state.entries.slice(0, n).reverse();
      print(entries.length ? entries.map(e => `${elapsed(e.t).padStart(5)}  ${e.text}`).join('\n') : 'nothing logged yet');
      break;
    }
    case 'history':
      print(past.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join('\n'));
      break;
    case 'clear':
      lines.value = [];
      break;
    case 'exit':
    case 'logout':
      print('logout. the live log keeps running.');
      setTimeout(close, 500);
      break;
    case 'sudo':
    case 'su':
      print('permission denied. this attempt has been logged.', 'err');
      break;
    case 'rm':
      print(`rm: cannot remove '${rest.filter(r => !r.startsWith('-')).join(' ') || 'tracking'}': it's built into the web`, 'err');
      break;
    case 'vim':
    case 'vi':
    case 'nano':
    case 'emacs':
      print("you'd never get out. try cat.", 'err');
      break;
    case 'ping':
      print(`pong. it took you ${elapsed(Date.now())} to get here.`);
      break;
    default:
      print(`command not found: ${name}. type help`, 'err');
  }
};

const submit = () => {
  run(input.value);
  input.value = '';
};

// Tab completes a command, a signal after cat, or a section after cd.
const complete = () => {
  const parts = input.value.split(' ');
  const last = parts[parts.length - 1].toLowerCase();
  const pool = parts.length === 1 ? COMMANDS
    : parts[0] === 'cat' ? Object.keys(signals.value)
    : parts[0] === 'cd' ? props.items.map(i => i.label)
    : [];
  const hits = pool.filter(p => p.startsWith(last));
  if (hits.length === 1) {
    parts[parts.length - 1] = hits[0];
    input.value = parts.join(' ') + (parts.length === 1 ? ' ' : '');
  } else if (hits.length > 1) {
    print(hits.join('  '), 'em');
  }
};

const onInputKey = (e: KeyboardEvent) => {
  if (e.key === 'Tab') {
    e.preventDefault();
    complete();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (pastAt > 0) input.value = past[--pastAt];
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (pastAt < past.length - 1) input.value = past[++pastAt];
    else { pastAt = past.length; input.value = ''; }
  } else if (e.key === 'l' && e.ctrlKey) {
    e.preventDefault();
    lines.value = [];
  }
};

const focusInput = () => {
  // Leave a text selection in the output alone.
  if (window.getSelection()?.toString()) return;
  inputEl.value?.focus({ preventScroll: true });
};

let returnFocus: HTMLElement | null = null;
let greeted = false;
watch(open, (on) => {
  if (on) {
    returnFocus = document.activeElement as HTMLElement | null;
    if (!greeted) {
      greeted = true;
      print(`whoami shell · ${tracker.state.entries.length} events logged so far · type help`, 'em');
      tracker.logEvent('shell', 'You opened the shell.');
    }
    nextTick(focusInput);
  } else {
    returnFocus?.focus?.({ preventScroll: true });
  }
});

const close = () => toggle(false);

// ` toggles the shell from anywhere except other text fields. Inside the shell
// it types a backtick unless the line is empty.
const onKey = (e: KeyboardEvent) => {
  if (e.key !== '`' || e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target as HTMLElement | null;
  const inShell = t === inputEl.value;
  if (!inShell && t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (inShell && input.value) return;
  e.preventDefault();
  toggle();
};
onMounted(() => window.addEventListener('keydown', onKey));
onUnmounted(() => window.removeEventListener('keydown', onKey));
</script>

<style scoped>
.shell-enter-active,
.shell-leave-active {
  transition: transform .38s cubic-bezier(.2,.7,.2,1), opacity .25s;
}
.shell-enter-from,
.shell-leave-to {
  transform: translateY(-110%);
  opacity: 0;
}
</style>
