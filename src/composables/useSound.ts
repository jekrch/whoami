// Optional interface sound: quiet ticks while text decodes, a soft blip when
// the pointer reaches something clickable. Off until the visitor turns it on;
// the choice is remembered.
import { ref } from 'vue';

const KEY = 'whoami_sound';
const enabled = ref(false);
try { enabled.value = localStorage.getItem(KEY) === 'on'; } catch { /* storage blocked */ }

let ctx: AudioContext | null = null;

// Browsers only start audio from a click or key press, so the context is made
// then, never on load.
const ensure = () => {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
};

const blip = (freq: number, dur: number, gain: number, type: OscillatorType = 'square') => {
  if (!enabled.value || !ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  vol.gain.setValueAtTime(gain, t);
  vol.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(vol).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.01);
};

let lastTick = 0;
/** A very short click, for each step of a decoding effect. Throttled. */
export const tick = () => {
  if (!enabled.value) return;
  const now = performance.now();
  if (now - lastTick < 45) return;
  lastTick = now;
  blip(2200 + Math.random() * 700, 0.012, 0.016);
};

/** A low two-note warning, for alarms. */
export const alarmTone = () => {
  blip(330, 0.09, 0.03, 'sawtooth');
  setTimeout(() => blip(247, 0.12, 0.03, 'sawtooth'), 90);
};

if (typeof window !== 'undefined') {
  // A remembered "on" still needs a gesture before audio can start.
  const wake = () => { if (enabled.value) ensure(); };
  window.addEventListener('pointerdown', wake, { once: true, capture: true });
  window.addEventListener('keydown', wake, { once: true, capture: true });

  // A soft blip as the pointer reaches each new clickable thing.
  let lastTarget: Element | null = null;
  document.addEventListener('pointerover', (e) => {
    if (!enabled.value || e.pointerType !== 'mouse') return;
    const el = (e.target as Element | null)?.closest?.('button, a, summary') ?? null;
    if (el && el !== lastTarget) blip(880, 0.035, 0.02, 'triangle');
    lastTarget = el;
  }, { passive: true });
}

const toggle = () => {
  enabled.value = !enabled.value;
  try { localStorage.setItem(KEY, enabled.value ? 'on' : 'off'); } catch { /* storage blocked */ }
  if (enabled.value) {
    ensure();
    setTimeout(() => blip(1320, 0.06, 0.03, 'triangle'), 40);
  }
};

export const useSound = () => ({ enabled, toggle });
