import { reactive, readonly } from 'vue';
import { logEvent } from './useBehaviorTracker';

// Small, overlooked signals about your hardware and how you're holding it.
// None of them needs a permission prompt (except motion on iPhone), and most
// of them work in every modern browser.

export type PointerKind = 'mouse' | 'trackpad' | 'touch' | 'pen';

export interface KeyboardSignal {
  layout: string | null;     // "QWERTZ", "Dvorak"…
  region: string | null;     // where that layout is used
  source: 'api' | 'typing' | null;
  rare: boolean;             // an alternative layout few people use
  keys: Array<[string, string]>; // a few physical keys and what they type
}

export interface PostureSignal {
  status: 'idle' | 'unsupported' | 'needs-permission' | 'asking' | 'denied' | 'live';
  asked: boolean;            // whether a permission prompt stood in the way
  posture: string | null;
  detail: string | null;
  still: boolean;
}

const state = reactive({
  keyboard: { layout: null, region: null, source: null, rare: false, keys: [] } as KeyboardSignal,
  pointer: {
    kind: null as PointerKind | null,
    evidence: [] as string[],
    pollingHz: null as number | null,
    touchscreen: false,
    finePointer: false,
    wheelEvents: 0,
  },
  display: {
    refreshHz: null as number | null,
    gamut: 'srgb' as 'srgb' | 'p3' | 'rec2020',
    hdr: false,
  },
  gpu: {
    status: 'pending' as 'pending' | 'unsupported' | 'done',
    vendor: null as string | null,
    architecture: null as string | null,
    device: null as string | null,
    description: null as string | null,
    features: 0,
    fallback: false,
  },
  gamepad: { id: null as string | null, name: null as string | null, buttons: 0 },
  motion: { status: 'idle', posture: null, detail: null, still: false, asked: false } as PostureSignal,
  tabs: { supported: false, count: 1 },
});

// ---- Keyboard layout --------------------------------------------------------
// The physical key in the top-left letter position, and so on, compared with
// the character each one types.

type KeyMap = Partial<Record<string, string>>;

function classifyLayout(m: KeyMap): { layout: string; region: string | null; rare: boolean } | null {
  const q = m.KeyQ, w = m.KeyW, e = m.KeyE, r = m.KeyR, s = m.KeyS, y = m.KeyY, z = m.KeyZ;
  const semi = m.Semicolon, quote = m.Quote, minus = m.Minus, back = m.Backslash, bracket = m.BracketLeft;

  if (q && /[а-яё]/i.test(q)) return { layout: 'ЙЦУКЕН (Cyrillic)', region: 'Russia, Ukraine, Belarus or Kazakhstan', rare: false };
  if (q === "'" && w === ',') return { layout: 'Dvorak', region: null, rare: true };
  if (e === 'f' && r === 'p' && s === 'r') return { layout: 'Colemak', region: null, rare: true };
  if (q === 'a' && w === 'z') return { layout: 'AZERTY', region: 'France or Belgium', rare: false };
  if (y === 'z' && z === 'y') {
    if (minus === "'") return { layout: 'QWERTZ (Swiss)', region: 'Switzerland', rare: false };
    if (semi === 'ö') return { layout: 'QWERTZ (German)', region: 'Germany or Austria', rare: false };
    if (semi === 'ů') return { layout: 'QWERTZ (Czech)', region: 'the Czech Republic', rare: false };
    if (semi === 'é') return { layout: 'QWERTZ (Hungarian)', region: 'Hungary', rare: false };
    if (semi === 'č') return { layout: 'QWERTZ (Croatian / Slovenian)', region: 'Croatia, Slovenia or Bosnia', rare: false };
    if (semi === 'ô') return { layout: 'QWERTZ (Slovak)', region: 'Slovakia', rare: false };
    return { layout: 'QWERTZ', region: 'Central Europe', rare: false };
  }
  if (!q && !semi && !back) return null;
  if (semi === 'ñ') return { layout: 'QWERTY (Spanish)', region: 'Spain or Latin America', rare: false };
  if (semi === 'ö' && quote === 'ä') return { layout: 'QWERTY (Nordic)', region: 'Sweden or Finland', rare: false };
  if (semi === 'ø' && quote === 'æ') return { layout: 'QWERTY (Norwegian)', region: 'Norway', rare: false };
  if (semi === 'æ' && quote === 'ø') return { layout: 'QWERTY (Danish)', region: 'Denmark', rare: false };
  if (semi === 'ò' && quote === 'à') return { layout: 'QWERTY (Italian)', region: 'Italy', rare: false };
  if (semi === 'ç' && quote === '~') return { layout: 'QWERTY (ABNT2)', region: 'Brazil', rare: false };
  if (semi === 'ç') return { layout: 'QWERTY (Portuguese)', region: 'Portugal', rare: false };
  if (semi === 'ş') return { layout: 'QWERTY (Turkish)', region: 'Turkey', rare: false };
  if (bracket === 'ü' && semi === 'ö') return { layout: 'QWERTY (Estonian)', region: 'Estonia', rare: false };
  if (back === '#') return { layout: 'QWERTY (UK)', region: 'the UK or Ireland', rare: false };
  if (quote === ':' && bracket === '@') return { layout: 'QWERTY (JIS)', region: 'Japan', rare: false };
  if (q === 'q' && w === 'w' && (semi === ';' || back === '\\')) return { layout: 'QWERTY (US)', region: 'the US, Canada, or much of Asia', rare: false };
  return null;
}

const SHOWN_KEYS = ['KeyQ', 'KeyW', 'KeyY', 'KeyZ', 'Semicolon', 'Quote'];

function setKeyboard(m: KeyMap, source: 'api' | 'typing') {
  const result = classifyLayout(m);
  if (!result) return;
  const prev = state.keyboard.layout;
  Object.assign(state.keyboard, result, {
    source,
    keys: SHOWN_KEYS.filter(k => m[k]).map(k => [k, m[k]!] as [string, string]),
  });
  if (prev !== result.layout) {
    logEvent('detect', `Your keyboard is ${result.layout}${result.region ? `, the layout used in ${result.region}` : ''}.`);
  }
}

async function readKeyboard() {
  const kb = (navigator as any).keyboard;
  if (kb?.getLayoutMap) {
    try {
      const map: Map<string, string> = await kb.getLayoutMap();
      const m: KeyMap = {};
      map.forEach((v, k) => { m[k] = v; });
      setKeyboard(m, 'api');
      if (state.keyboard.layout) return;
    } catch { /* not allowed here (e.g. in a frame) */ }
  }
  // Elsewhere, learn it from typing: which character each physical key produced.
  // Only the code-to-character pairs are kept, never what you typed.
  const typed: KeyMap = {};
  let letters = 0;
  const onKey = (e: KeyboardEvent) => {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
    if (!/^(Key[A-Z]|Semicolon|Quote|Minus|Backslash|BracketLeft)$/.test(e.code)) return;
    const ch = e.key.toLowerCase();
    if (typed[e.code] === ch) return;
    typed[e.code] = ch;
    letters++;
    // A key in the "wrong" place is decisive at once. All-QWERTY needs a few letters first.
    const expected = e.code.startsWith('Key') ? e.code.slice(3).toLowerCase() : null;
    if ((expected && ch !== expected) || (!expected && /[^\x00-\x7f]/.test(ch)) || letters >= 12) {
      setKeyboard(typed, 'typing');
    }
  };
  window.addEventListener('keydown', onKey, { passive: true });
}

// ---- Pointer and wheel --------------------------------------------------------
// A mouse wheel moves in fixed notches; a trackpad streams small, uneven,
// two-dimensional deltas, and pinching on one arrives as a ctrl+wheel.

function watchPointer() {
  const mq = (q: string) => window.matchMedia(q).matches;
  state.pointer.touchscreen = mq('(any-pointer: coarse)');
  state.pointer.finePointer = mq('(any-pointer: fine)');
  if (mq('(pointer: coarse)') && !state.pointer.finePointer) state.pointer.kind = 'touch';

  let mouseVotes = 0;
  let padVotes = 0;
  let decided: PointerKind | null = null;
  const decide = (kind: PointerKind, why: string) => {
    if (decided === kind || decided === 'pen') return;
    decided = kind;
    state.pointer.kind = kind;
    state.pointer.evidence = [why];
    const name = { mouse: 'a mouse wheel', trackpad: 'a trackpad', touch: 'a touchscreen', pen: 'a stylus' }[kind];
    logEvent('detect', `You're scrolling with ${name}. ${why}`);
  };

  window.addEventListener('wheel', (e) => {
    state.pointer.wheelEvents++;
    const legacy = (e as any).wheelDeltaY as number | undefined;
    if (e.ctrlKey && e.deltaMode === 0 && !Number.isInteger(e.deltaY)) {
      decide('trackpad', 'You pinched to zoom, which only a trackpad does.');
      return;
    }
    if (e.deltaMode === 1) mouseVotes += 2;
    else if (Math.abs(e.deltaY) % 4.000244140625 === 0 && e.deltaY !== 0 && Math.abs(e.deltaX) === 0) mouseVotes++;
    else if (legacy && legacy % 120 === 0 && Math.abs(e.deltaY) >= 50) mouseVotes++;
    else if (legacy !== undefined && legacy === -3 * e.deltaY && Math.abs(e.deltaY) < 50) padVotes++;
    if (e.deltaX !== 0 && e.deltaY !== 0) padVotes++;
    const total = mouseVotes + padVotes;
    if (total >= 10) {
      if (padVotes / total >= 0.7) decide('trackpad', 'The scroll arrived as smooth, uneven, two-axis movement.');
      else if (mouseVotes / total >= 0.7) decide('mouse', 'The scroll arrived in fixed notches.');
    }
  }, { passive: true });

  // Stylus and touch announce themselves on every pointer event.
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'pen') decide('pen', 'Your last tap came from a pen, with pressure data.');
    else if (e.pointerType === 'touch' && !decided) {
      state.pointer.kind = 'touch';
    }
  }, { passive: true });

  // Mouse polling rate, from the coalesced pointer samples behind each frame.
  // Office mice report 125 times a second; gaming mice 1,000 or more.
  let stamps: number[] = [];
  const RATES = [60, 90, 125, 250, 500, 1000, 2000, 4000, 8000];
  let best = 0;
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || typeof e.getCoalescedEvents !== 'function') return;
    for (const c of e.getCoalescedEvents()) {
      const last = stamps[stamps.length - 1];
      if (last !== undefined && c.timeStamp - last > 40) stamps = [];
      if (last === undefined || c.timeStamp > last) stamps.push(c.timeStamp);
    }
    const span = stamps.length > 1 ? stamps[stamps.length - 1] - stamps[0] : 0;
    if (span >= 300) {
      const rate = ((stamps.length - 1) / span) * 1000;
      stamps = [];
      if (rate > best * 1.05) {
        best = rate;
        const snapped = RATES.reduce((a, b) => Math.abs(b - rate) < Math.abs(a - rate) ? b : a);
        if (snapped !== state.pointer.pollingHz) {
          state.pointer.pollingHz = snapped;
          if (snapped >= 500) logEvent('detect', `Your mouse reports its position ${snapped.toLocaleString()} times a second. That's a gaming mouse.`);
        }
      }
    }
  }, { passive: true });
}

// ---- Display ----------------------------------------------------------------

const HZ = [30, 48, 50, 60, 72, 75, 85, 90, 100, 120, 144, 165, 170, 180, 200, 240, 280, 360, 480];

function measureRefresh(): Promise<number | null> {
  return new Promise((resolve) => {
    if (document.visibilityState !== 'visible') return resolve(null);
    const deltas: number[] = [];
    let last = 0;
    const step = (t: number) => {
      if (last) deltas.push(t - last);
      last = t;
      if (deltas.length < 90) requestAnimationFrame(step);
      else {
        deltas.sort((a, b) => a - b);
        const median = deltas[Math.floor(deltas.length / 2)];
        if (!median) return resolve(null);
        const raw = 1000 / median;
        // Below this the browser is throttling frames (power saving, a busy
        // moment), and the number says nothing about the screen.
        if (raw < 45) return resolve(null);
        const snapped = HZ.reduce((a, b) => Math.abs(b - raw) < Math.abs(a - raw) ? b : a);
        resolve(Math.abs(snapped - raw) / raw < 0.08 ? snapped : Math.round(raw));
      }
    };
    requestAnimationFrame(step);
  });
}

function readDisplay() {
  const mq = (q: string) => window.matchMedia(q).matches;
  state.display.gamut = mq('(color-gamut: rec2020)') ? 'rec2020' : mq('(color-gamut: p3)') ? 'p3' : 'srgb';
  state.display.hdr = mq('(dynamic-range: high)') || mq('(video-dynamic-range: high)');
  // Measured a few times: the first try can land on a busy moment.
  const run = async () => {
    const hz = await measureRefresh();
    if (hz && (state.display.refreshHz === null || hz > state.display.refreshHz)) {
      const first = state.display.refreshHz === null;
      state.display.refreshHz = hz;
      if (hz >= 100 && first) logEvent('detect', `Your screen refreshes ${hz} times a second. Most screens manage 60.`);
    }
  };
  setTimeout(run, 1500);
  setTimeout(run, 6000);
  setTimeout(run, 15000);
}

// ---- WebGPU -------------------------------------------------------------------

async function readGpu() {
  const gpu = (navigator as any).gpu;
  if (!gpu) { state.gpu.status = 'unsupported'; return; }
  try {
    const adapter = await Promise.race([
      gpu.requestAdapter(),
      new Promise(r => setTimeout(() => r(null), 3000)),
    ]) as any;
    if (!adapter) { state.gpu.status = 'unsupported'; return; }
    const info = adapter.info ?? (await adapter.requestAdapterInfo?.()) ?? {};
    Object.assign(state.gpu, {
      status: 'done',
      vendor: info.vendor || null,
      architecture: info.architecture || null,
      device: info.device || null,
      description: info.description || null,
      features: adapter.features?.size ?? 0,
      fallback: !!(info.isFallbackAdapter ?? adapter.isFallbackAdapter),
    });
  } catch {
    state.gpu.status = 'unsupported';
  }
}

// ---- Gamepad ------------------------------------------------------------------

const PAD_MAKERS: Array<[RegExp, string]> = [
  [/dualsense|0ce6|0df2/i, 'PlayStation 5 DualSense controller'],
  [/dualshock|05c4|09cc|054c/i, 'PlayStation DualShock controller'],
  [/xbox|045e|x-?input/i, 'Xbox controller'],
  [/pro controller|joy-?con|057e/i, 'Nintendo Switch controller'],
  [/steam|28de/i, 'Steam Controller or Steam Deck'],
  [/8bitdo|2dc8/i, '8BitDo controller'],
  [/stadia|18d1/i, 'Stadia controller'],
  [/logitech|046d/i, 'Logitech controller'],
];

function watchGamepads() {
  const seen = (pad: Gamepad | null) => {
    if (!pad || state.gamepad.id === pad.id) return;
    const name = PAD_MAKERS.find(([re]) => re.test(pad.id))?.[1] ?? null;
    Object.assign(state.gamepad, { id: pad.id, name, buttons: pad.buttons.length });
    logEvent('detect', `A game controller just introduced itself: ${name ?? pad.id}.`);
  };
  window.addEventListener('gamepadconnected', (e) => seen((e as GamepadEvent).gamepad));
  try { for (const pad of navigator.getGamepads?.() ?? []) seen(pad); } catch { /* blocked by policy */ }
}

// ---- Motion -------------------------------------------------------------------
// The accelerometer feels gravity, so it knows which way the screen faces and
// whether a hand is holding it (a hand is never perfectly still).

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

let listening = false;
function startMotion() {
  listening = true;
  const samples: Array<{ t: number; x: number; y: number; z: number }> = [];
  const flip = isIOS() ? -1 : 1;
  let lastPosture: string | null = null;

  const onMotion = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x === null || a.y === null || a.z === null) return;
    if (state.motion.status !== 'live') state.motion.status = 'live';
    const now = performance.now();
    samples.push({ t: now, x: a.x * flip, y: a.y * flip, z: a.z * flip });
    while (samples.length && now - samples[0].t > 2000) samples.shift();
  };
  window.addEventListener('devicemotion', onMotion);

  // Read a posture once a second from the last two seconds.
  setInterval(() => {
    if (samples.length < 10) return;
    const n = samples.length;
    const mean = samples.reduce((acc, s) => ({ x: acc.x + s.x / n, y: acc.y + s.y / n, z: acc.z + s.z / n }), { x: 0, y: 0, z: 0 });
    const mags = samples.map(s => Math.hypot(s.x, s.y, s.z));
    const mMean = mags.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(mags.reduce((a, b) => a + (b - mMean) ** 2, 0) / n);

    let posture: string;
    let detail: string;
    if (sd > 1.4) {
      posture = 'walking or on the move';
      detail = 'Your phone is bouncing in a steady rhythm.';
    } else if (sd < 0.025 && Math.abs(mean.z) > 9.3) {
      posture = mean.z > 0 ? 'lying flat on a table' : 'face down';
      detail = 'Perfectly still: nobody is holding it.';
    } else if (mean.z < -6) {
      posture = 'lying down, holding it above you';
      detail = 'The screen faces the floor, which is how people hold a phone in bed.';
    } else if (Math.abs(mean.x) > 7) {
      posture = 'held sideways';
      detail = 'Landscape, usually for video or games.';
    } else if (mean.y > 7.5) {
      posture = 'held upright';
      detail = 'Standing, or sitting up straight.';
    } else if (mean.z > 4 && mean.y > 2) {
      posture = 'in your hand, tilted toward you';
      detail = 'The way people hold a phone sitting down or slouching.';
    } else {
      posture = 'in your hand';
      detail = 'The small tremor of a hand holding it.';
    }
    state.motion.posture = posture;
    state.motion.detail = detail;
    state.motion.still = sd < 0.025;
    if (posture !== lastPosture) {
      logEvent('detect', lastPosture ? `Your phone is now ${posture}.` : `Your phone is ${posture}.`);
      lastPosture = posture;
    }
  }, 1000);
}

function watchMotion() {
  if (typeof DeviceMotionEvent === 'undefined') { state.motion.status = 'unsupported'; return; }
  const canAsk = typeof (DeviceMotionEvent as any).requestPermission === 'function';
  // iOS holds motion back until the visitor agrees. Chrome has the same
  // method, but on Android the data flows without it.
  if (canAsk && isIOS()) {
    state.motion.status = 'needs-permission';
    return;
  }
  startMotion();
  // Desktops expose the event but never fire it with data.
  setTimeout(() => {
    if (state.motion.status === 'live') return;
    state.motion.status = canAsk && navigator.maxTouchPoints > 0 ? 'needs-permission' : 'unsupported';
  }, 2500);
}

async function requestMotion() {
  state.motion.status = 'asking';
  state.motion.asked = true;
  try {
    const answer = await (DeviceMotionEvent as any).requestPermission();
    if (answer === 'granted') {
      if (!listening) startMotion();
      logEvent('permission', 'You let the page read your motion sensors.');
    } else {
      state.motion.status = 'denied';
    }
  } catch {
    state.motion.status = 'denied';
  }
}

// ---- Open tabs ----------------------------------------------------------------
// Tabs of the same site can talk to each other without a server.

function watchTabs() {
  if (typeof BroadcastChannel === 'undefined') return;
  state.tabs.supported = true;
  const me = Math.random().toString(36).slice(2);
  const peers = new Map<string, number>();
  const bc = new BroadcastChannel('whoami-tabs');
  const update = () => {
    const now = Date.now();
    for (const [id, seen] of peers) if (now - seen > 7000) peers.delete(id);
    const count = peers.size + 1;
    if (count !== state.tabs.count) {
      if (count > state.tabs.count) logEvent('detect', `You now have this page open in ${count} tabs. Each tab can see the others.`);
      state.tabs.count = count;
    }
  };
  bc.onmessage = (e) => {
    const { type, id } = e.data || {};
    if (!id || id === me) return;
    if (type === 'bye') peers.delete(id);
    else peers.set(id, Date.now());
    if (type === 'hello') bc.postMessage({ type: 'here', id: me });
    update();
  };
  bc.postMessage({ type: 'hello', id: me });
  setInterval(() => { bc.postMessage({ type: 'here', id: me }); update(); }, 3000);
  window.addEventListener('pagehide', () => bc.postMessage({ type: 'bye', id: me }));
}

// ---- Wiring -------------------------------------------------------------------

let started = false;
function start() {
  if (started || typeof window === 'undefined') return;
  started = true;
  readKeyboard();
  watchPointer();
  readDisplay();
  readGpu();
  watchGamepads();
  watchMotion();
  watchTabs();
}

export function useDeviceSignals() {
  start();
  return { signals: readonly(state), requestMotion };
}
