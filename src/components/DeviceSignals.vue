<template>
  <SectionCard id="section-tells" num="04" tag="device tells" title="Small tells about your hardware"
               subtitle="Fingerprinting scripts collect these too, and most people have never heard of them. None needs a permission. Several fill in as you use the page.">
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <article v-for="(tell, i) in tells" :key="tell.id" :data-track="`${tell.label} tell`"
               class="tile animate-rise flex min-h-[188px] flex-col p-4" :class="tell.state === 'found' ? 'hover:border-mint/25' : ''"
               :style="{ animationDelay: i * 50 + 'ms' }">
        <header class="flex items-center gap-2">
          <span class="label">{{ tell.label }}</span>
          <span class="ml-auto flex items-center gap-1.5 font-mono text-[11px]" :class="stateText[tell.state]">
            <span class="h-1.5 w-1.5 rounded-full" :class="stateDot[tell.state]"></span>{{ stateLabel[tell.state] }}
          </span>
        </header>

        <p class="mt-3 font-mono text-[17px] leading-snug tracking-[-0.01em]" :class="tell.state === 'found' ? 'text-snow' : 'text-fog'">
          {{ tell.value }}
        </p>

        <!-- Keyboard: the physical keys and what they type. -->
        <div v-if="tell.id === 'keyboard' && signals.keyboard.keys.length" class="mt-2 flex flex-wrap gap-1" aria-hidden="true">
          <span v-for="[code, ch] in signals.keyboard.keys" :key="code" class="kbd flex flex-col !px-1.5 leading-tight">
            <span class="text-[9px] text-fog">{{ code.replace('Key', '') }}</span><span class="text-snow">{{ ch }}</span>
          </span>
        </div>

        <!-- Display: a tick for each frame, at the measured rate. -->
        <div v-if="tell.id === 'display' && signals.display.refreshHz" class="mt-3 flex h-3 items-end gap-[2px] overflow-hidden" aria-hidden="true">
          <span v-for="n in Math.min(48, Math.round(signals.display.refreshHz / 5))" :key="n" class="w-[2px] flex-none rounded-full bg-mint/60" :style="{ height: n % 4 === 0 ? '100%' : '55%' }"></span>
        </div>

        <!-- Tabs: one mark per open tab. -->
        <div v-if="tell.id === 'tabs' && signals.tabs.supported" class="mt-2 flex gap-1" aria-hidden="true">
          <span v-for="n in Math.min(signals.tabs.count, 12)" :key="n" class="h-2 w-6 rounded-sm" :class="n === 1 ? 'bg-mint' : 'bg-mint/40'"></span>
        </div>

        <p class="mt-2 text-[13.5px] leading-relaxed text-haze">{{ tell.meaning }}</p>
        <div class="mt-auto pt-3">
          <button v-if="tell.id === 'motion' && signals.motion.status === 'needs-permission'" @click="requestMotion" class="btn min-h-[40px] text-[12.5px]">Allow motion sensors</button>
          <p v-else-if="tell.hint" class="font-mono text-[11.5px] leading-relaxed text-fog">{{ tell.hint }}</p>
        </div>
      </article>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import SectionCard from './SectionCard.vue';
import { useDeviceSignals } from '../composables/useDeviceSignals';

type TellState = 'found' | 'waiting' | 'measuring' | 'none';

const { signals, requestMotion } = useDeviceSignals();

const hasLayoutApi = !!(navigator as any).keyboard?.getLayoutMap;
const hasCoalesced = typeof PointerEvent !== 'undefined' && 'getCoalescedEvents' in PointerEvent.prototype;
const hasGamepads = typeof navigator.getGamepads === 'function';

const stateLabel: Record<TellState, string> = { found: 'read', waiting: 'your move', measuring: 'measuring', none: 'not available' };
const stateText: Record<TellState, string> = { found: 'text-mint', waiting: 'text-amber-200', measuring: 'text-fog', none: 'text-fog' };
const stateDot: Record<TellState, string> = { found: 'bg-mint', waiting: 'bg-amber-300 animate-pulse2', measuring: 'bg-fog animate-pulse2', none: 'bg-white/20' };

const gamutName = { srgb: 'sRGB', p3: 'Display P3', rec2020: 'Rec. 2020' } as const;

const tells = computed(() => {
  const s = signals;
  const out: Array<{ id: string; label: string; state: TellState; value: string; meaning: string; hint?: string }> = [];

  // Keyboard
  const kb = s.keyboard;
  out.push(kb.layout
    ? {
      id: 'keyboard', label: 'keyboard', state: 'found', value: kb.layout,
      meaning: kb.rare ? 'An alternative layout. Fewer than 1 in 100 people use one, so it makes you stand out.' : kb.region ? `The layout sold in ${kb.region}. It stays the same when a VPN changes your IP.` : 'Your physical keyboard layout.',
      hint: kb.source === 'api' ? 'Read from the Keyboard Map API, no prompt.' : 'Worked out from which character each key typed. No text was kept.',
    }
    : {
      id: 'keyboard', label: 'keyboard', state: hasLayoutApi ? 'measuring' : 'waiting', value: 'Not known yet',
      meaning: 'Your keyboard layout points to a country, and alternative layouts like Dvorak are very rare.',
      hint: 'Type a few letters anywhere, for example in the typing test above.',
    });

  // Input device
  const p = s.pointer;
  const kindName = { mouse: 'Mouse wheel', trackpad: 'Trackpad', touch: 'Touchscreen', pen: 'Stylus' } as const;
  out.push(p.kind
    ? {
      id: 'input', label: 'input device', state: 'found',
      value: kindName[p.kind] + (p.kind === 'touch' && p.finePointer ? ' + mouse' : ''),
      meaning: p.kind === 'trackpad' ? 'Smooth, two-axis scrolling with momentum: a laptop or Magic Trackpad.'
        : p.kind === 'mouse' ? 'Fixed notches. On a laptop, a mouse means you\'re sitting at a desk.'
        : p.kind === 'pen' ? 'Pen input with pressure: a tablet or drawing display.'
        : p.finePointer ? 'A touchscreen with a mouse or trackpad as well: a 2-in-1 or touchscreen laptop.' : 'Touch only: a phone or tablet.',
      hint: p.evidence[0] || `${p.wheelEvents} scroll events analysed.`,
    }
    : {
      id: 'input', label: 'input device', state: 'waiting', value: 'Mouse or trackpad?',
      meaning: 'How the scroll events arrive tells a notched wheel from a trackpad.',
      hint: p.wheelEvents ? `${p.wheelEvents} scroll events so far. Keep scrolling.` : 'Scroll the page with your wheel or trackpad.',
    });

  // Polling rate
  if (p.kind === 'touch' && !p.finePointer) {
    out.push({ id: 'polling', label: 'pointer rate', state: 'none', value: 'No mouse', meaning: 'Polling rate tells office mice from gaming mice. A touchscreen doesn\'t have one.' });
  } else if (p.pollingHz) {
    out.push({
      id: 'polling', label: 'pointer rate', state: 'found', value: `${p.pollingHz.toLocaleString()} Hz`,
      meaning: p.pollingHz >= 500 ? 'A gaming mouse. Office mice report 125 times a second.' : p.pollingHz <= 125 ? 'A standard mouse or trackpad.' : 'Faster than an office mouse, slower than most gaming mice.',
      hint: 'Counted from the pointer samples bundled into each frame.',
    });
  } else {
    out.push({
      id: 'polling', label: 'pointer rate', state: hasCoalesced ? 'waiting' : 'none', value: hasCoalesced ? 'Not measured yet' : 'Hidden by your browser',
      meaning: 'How many times a second your mouse reports its position. Gaming mice report 1,000 or more.',
      hint: hasCoalesced ? 'Move your mouse quickly in circles for a second.' : undefined,
    });
  }

  // Display
  const d = s.display;
  const extras = [d.gamut !== 'srgb' ? gamutName[d.gamut] : null, d.hdr ? 'HDR' : null].filter(Boolean).join(' · ');
  out.push(d.refreshHz
    ? {
      id: 'display', label: 'display', state: 'found', value: `${d.refreshHz} Hz${extras ? ' · ' + extras : ''}`,
      meaning: d.refreshHz >= 144 ? 'A gaming monitor or high-end laptop panel.' : d.refreshHz >= 100 ? 'A high-refresh screen: ProMotion, a flagship phone or a gaming display.' : extras ? 'A standard refresh rate on a wide-colour screen.' : 'A standard 60 Hz screen.',
      hint: 'Timed from animation frames.',
    }
    : { id: 'display', label: 'display', state: 'measuring', value: extras || 'Timing frames…', meaning: 'Refresh rate, colour gamut and HDR set expensive screens apart.' });

  // WebGPU
  const g = s.gpu;
  if (g.status === 'done' && (g.vendor || g.architecture || g.description)) {
    out.push({
      id: 'gpu', label: 'webgpu', state: 'found',
      value: [g.vendor, g.architecture].filter(Boolean).join(' · ') || g.description || 'Adapter found',
      meaning: g.fallback ? 'A software fallback: no real GPU is available to the browser.' : 'The newer graphics API names your GPU\'s maker and chip family, separately from WebGL.',
      hint: `${g.features} optional GPU features exposed${g.description ? ' · ' + g.description : ''}`,
    });
  } else {
    out.push({
      id: 'gpu', label: 'webgpu', state: g.status === 'pending' ? 'measuring' : 'none',
      value: g.status === 'pending' ? 'Asking…' : 'Not exposed',
      meaning: g.status === 'pending' ? 'Asking the GPU for its maker and architecture.' : 'Your browser doesn\'t offer WebGPU here, or hides the adapter details. One less signal.',
    });
  }

  // Controller
  const pad = s.gamepad;
  out.push(pad.id
    ? { id: 'gamepad', label: 'controller', state: 'found', value: pad.name ?? 'Game controller', meaning: 'Pressing one button handed over the controller\'s exact model and maker ID.', hint: pad.id }
    : {
      id: 'gamepad', label: 'controller', state: hasGamepads ? 'waiting' : 'none', value: hasGamepads ? 'None yet' : 'Not available',
      meaning: 'A connected controller names its exact model the moment you press a button.',
      hint: hasGamepads ? 'Got a controller? Press any button on it.' : undefined,
    });

  // Motion
  const m = s.motion;
  if (m.status === 'live') {
    out.push({ id: 'motion', label: 'posture', state: m.posture ? 'found' : 'measuring', value: m.posture ? cap(m.posture) : 'Reading…', meaning: m.detail ?? 'Reading the accelerometer.', hint: 'From the accelerometer, updated every second.' });
  } else if (m.status === 'needs-permission' || m.status === 'asking') {
    out.push({ id: 'motion', label: 'posture', state: 'waiting', value: 'Ask first', meaning: 'Your phone asks before sharing motion. On Android it doesn\'t: any page can tell whether you\'re lying down or walking.' });
  } else if (m.status === 'denied') {
    out.push({ id: 'motion', label: 'posture', state: 'none', value: 'You said no', meaning: 'Good call. On Android, pages get this without asking.' });
  } else {
    out.push({ id: 'motion', label: 'posture', state: m.status === 'idle' ? 'measuring' : 'none', value: m.status === 'idle' ? 'Listening…' : 'No motion sensors', meaning: 'On a phone, the accelerometer tells whether you\'re lying down, walking, or have put it on a table.' });
  }

  // Tabs
  out.push(s.tabs.supported
    ? {
      id: 'tabs', label: 'open tabs', state: s.tabs.count > 1 ? 'found' : 'waiting',
      value: s.tabs.count === 1 ? 'Just this one' : `${s.tabs.count} tabs`,
      meaning: 'Tabs from the same site can talk to each other without a server, so a site knows how many of its tabs you have open.',
      hint: s.tabs.count === 1 ? 'Open this page in a second tab and watch this change.' : 'Each tab announced itself to the others.',
    }
    : { id: 'tabs', label: 'open tabs', state: 'none', value: 'Not available', meaning: 'Your browser doesn\'t support BroadcastChannel.' });

  return out;
});

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
</script>
