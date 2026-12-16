<template>
  <SectionCard id="section-auction" num="09" tag="ad auction" title="What happens to all of this"
               subtitle="When a page with ads loads, a description of you goes out to dozens of companies, which bid on showing you an ad. This all takes about a tenth of a second. Here's that description, built from what this page found, and the auction it would go into.">
    <div ref="root" class="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <!-- The record a broker keeps. -->
      <div ref="dossierEl" class="tile flex flex-col p-4 sm:p-5 lg:col-span-2">
        <header class="flex items-start gap-3">
          <div class="min-w-0 flex-1">
            <h3 class="label">subject record</h3>
            <p class="mt-1 truncate font-mono text-[15px] text-snow">{{ recordId }}</p>
          </div>
          <button @click="printDossier" class="btn-ghost h-9 min-h-0 px-3 text-[12px] print:hidden">print</button>
        </header>
        <p class="mt-1 text-[13px] text-haze">A data broker files this under an ID, then adds to it every time you turn up somewhere new.</p>
        <dl class="mt-3 flex-1">
          <div v-for="row in dossier" :key="row.k" class="kv">
            <dt>{{ row.k }}</dt>
            <span class="kv-leader" aria-hidden="true"></span>
            <dd :class="row.flag ? 'text-rose-300' : ''">{{ row.v }}</dd>
          </div>
        </dl>
        <div class="mt-4 rounded-lg border border-dashed border-white/15 px-3 py-2.5">
          <p class="kv !py-0"><span class="font-mono text-[13px] text-fog">name</span><span class="kv-leader" aria-hidden="true"></span><span class="font-mono text-[13px] text-amber-200">not linked yet</span></p>
          <p class="mt-1.5 text-[12.5px] leading-relaxed text-haze">One login, purchase or newsletter signup on a site that shares data is enough to attach your email to everything above.</p>
        </div>
      </div>

      <!-- The bid request. -->
      <div class="tile flex min-w-0 flex-col overflow-hidden lg:col-span-3">
        <header class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-white/[0.07] px-4 py-3">
          <span class="chip chip-good">POST</span>
          <span class="font-mono text-[12.5px] text-[#e9eef2]">/openrtb2/auction</span>
          <span class="ml-auto font-mono text-[11.5px] tabular-nums text-fog">{{ requestKb }} KB · sent to {{ bidders.length }} companies</span>
        </header>
        <pre class="no-scrollbar max-h-[460px] flex-1 overflow-auto px-0 py-3 font-mono text-[12px] leading-[1.65]" aria-label="The bid request, as JSON" tabindex="0"><code><span v-for="(line, i) in requestLines" :key="i" class="flex px-4 hover:bg-white/[0.03]"><span class="mr-4 w-6 shrink-0 select-none text-right text-white/20">{{ i + 1 }}</span><span class="whitespace-pre"><span v-for="(tok, j) in line" :key="j" :class="tok.c">{{ tok.t }}</span></span></span></code></pre>
        <p class="border-t border-white/[0.07] px-4 py-2.5 text-[12.5px] text-fog">
          The format is OpenRTB, the industry standard. Real requests also carry cookie IDs and IDs from earlier data matches. <span class="text-haze">user.id</span> here is your fingerprint.
        </p>
      </div>
    </div>

    <!-- The auction. -->
    <div class="tile mt-4 p-4 sm:p-5">
      <div class="flex flex-wrap items-center gap-3">
        <div class="min-w-0 flex-1">
          <h3 class="font-medium text-snow">The auction</h3>
          <p class="mt-1 text-[13.5px] text-haze">Each bidder has {{ TMAX }} ms to decide what you're worth. All of them get the request, whether they bid or not.</p>
        </div>
        <button @click="run" :disabled="running" class="btn">{{ ran ? 'Run it again' : 'Run the auction' }}</button>
      </div>

      <ol class="mt-4 divide-y divide-white/[0.05] rounded-lg border border-white/[0.07] bg-ink-950/40">
        <li v-for="b in rows" :key="b.name" class="grid h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-3 font-mono text-[12.5px] sm:grid-cols-[15.5rem_3.5rem_minmax(0,1fr)_11.5rem]"
            :class="b.won ? 'bg-mint/[0.06]' : ''">
          <span class="flex min-w-0 items-center gap-2">
            <span class="truncate" :class="b.won ? 'text-mint-100' : 'text-[#e9eef2]'">{{ b.name }}</span>
            <span class="hidden shrink-0 text-[10.5px] uppercase tracking-[0.08em] text-fog xl:inline">{{ b.kind }}</span>
          </span>
          <span class="hidden text-right tabular-nums text-fog sm:block">{{ b.status === 'waiting' ? '' : b.status === 'timeout' ? `>${TMAX}` : b.latency }}<span v-if="b.status !== 'waiting'" class="text-white/25"> ms</span></span>
          <span class="hidden h-1.5 overflow-hidden rounded-full bg-white/[0.05] sm:block">
            <span v-if="b.status === 'waiting' && running" class="block h-full w-1/4 animate-[scan-x_1.1s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-white/25 to-transparent"></span>
            <span v-else-if="b.status === 'bid'" class="block h-full rounded-full transition-[width] duration-700 ease-[cubic-bezier(.2,.7,.2,1)]"
                  :class="b.won ? 'bg-mint shadow-[0_0_10px_rgba(124,242,176,.6)]' : 'bg-white/30'" :style="{ width: barWidth(b.bid) }"></span>
          </span>
          <span class="text-right tabular-nums">
            <template v-if="b.status === 'waiting'"><span class="text-fog">{{ running ? '…' : '' }}</span></template>
            <template v-else-if="b.status === 'bid'">
              <span v-if="b.won" class="chip chip-good mr-2 !py-0">won</span><span :class="b.won ? 'text-mint' : 'text-snow'">${{ b.bid.toFixed(2) }}</span><span class="text-fog"> cpm</span>
            </template>
            <span v-else class="text-[11.5px]" :class="b.status === 'data' ? 'text-amber-200' : 'text-fog'">{{ resultLabel[b.status][0] }}<span class="hidden sm:inline"> · {{ resultLabel[b.status][1] }}</span></span>
          </span>
        </li>
      </ol>

      <dl class="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.07] md:grid-cols-4">
        <div v-for="tile in summary" :key="tile.label" class="bg-ink-900/90 p-4">
          <dt class="label">{{ tile.label }}</dt>
          <dd class="mt-1 font-mono text-[22px] tabular-nums" :class="tile.accent ? 'text-mint' : 'text-snow'">{{ tile.value }}</dd>
          <dd class="mt-0.5 font-mono text-[11.5px] text-fog">{{ tile.note }}</dd>
        </div>
      </dl>

      <div class="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
        <div>
          <h4 class="label">why you're worth this much</h4>
          <dl class="mt-2">
            <div class="kv"><dt>{{ priceModel.baseLabel }}</dt><span class="kv-leader" aria-hidden="true"></span><dd>${{ priceModel.base.toFixed(2) }} cpm</dd></div>
            <div v-for="fac in priceModel.factors" :key="fac.label" class="kv">
              <dt>{{ fac.label }}</dt><span class="kv-leader" aria-hidden="true"></span>
              <dd :class="fac.mult >= 1 ? 'text-mint-200' : 'text-rose-300'">×{{ fac.mult.toFixed(2) }}</dd>
            </div>
          </dl>
        </div>
        <div class="text-[14px] leading-relaxed text-haze">
          <p>
            <span class="text-snow">CPM</span> is the price per thousand ad views. At about {{ DAILY_SLOTS }} auctioned ad slots a day,
            a profile like yours brings in roughly <span class="font-mono text-snow">${{ yearly }}</span> a year. That's a rough figure, and it covers ad auctions only, not data sales.
          </p>
          <p class="mt-3">
            The {{ losers }} companies that lost or didn't bid still received the request. Researchers call this the
            <span class="text-snow">bidstream</span>: some of those companies take part mainly to collect the data.
          </p>
        </div>
      </div>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
import { computed, onUnmounted, reactive, ref, watch } from 'vue';
import SectionCard from './SectionCard.vue';
import { useInferences, formatDuration } from '../composables/useInferences';
import { useDigitalFingerprint } from '../composables/useDigitalFingerprint';
import { useLocalContext } from '../composables/useLocalContext';
import { useDeviceSignals } from '../composables/useDeviceSignals';
import { useBehaviorTracker, logEvent } from '../composables/useBehaviorTracker';
import { useInView, reducedMotion } from '../composables/useMotion';

const TMAX = 120;
const FLOOR = 0.5;
const DAILY_SLOTS = 300;
// Real auctions finish in a tenth of a second. Played back 14 times slower, so you can watch.
const SLOWDOWN = 14;

const inf = useInferences();
const fp = useDigitalFingerprint();
const local = useLocalContext();
const { signals } = useDeviceSignals();
const { state: tracker } = useBehaviorTracker();

const root = ref<HTMLElement | null>(null);
const seen = useInView(root);
const now = ref(Date.now());
const clock = window.setInterval(() => { now.value = Date.now(); }, 5000);

const facts = computed(() => inf.facts.value);
const byId = computed(() => new Map(inf.inferences.value.map(i => [i.id, i])));
const has = (id: string) => byId.value.has(id);

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const regionName = (code?: string) => {
  if (!code) return '';
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code; } catch { return code; }
};
const langName = (code: string) => {
  try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code; } catch { return code; }
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

const recordId = computed(() => {
  const h = fp.fingerprint.hash;
  return h ? (h.slice(0, 16).match(/.{1,4}/g) || []).join('·') : 'assigning…';
});

// ---- The dossier ------------------------------------------------------------
const dossier = computed(() => {
  const f = facts.value;
  const u = f.u;
  const d = inf.device.value;
  const rows: Array<{ k: string; v: string; flag?: boolean }> = [];

  const visits = fp.history.visitCount;
  rows.push({ k: 'first seen', v: visits > 1 ? `${fp.history.firstVisit} · ${visits} visits` : 'today · first visit' });

  if (f.vpnLikely && f.tzMismatch && f.jsTz) rows.push({ k: 'location', v: `${(f.jsTz.split('/').pop() || '').replace(/_/g, ' ')} time zone (hiding behind a VPN)` });
  else if (f.vpnLikely) rows.push({ k: 'location', v: `Unknown: VPN exit in ${u.city || 'another city'}` });
  else if (u.city) rows.push({ k: 'location', v: [u.city, u.region, regionName(u.country)].filter(Boolean).join(', ') });

  const net = has('home') ? 'home broadband' : has('cellular') ? 'mobile data' : has('university') ? 'university network' : f.vpnLikely ? 'VPN' : null;
  if (f.ispName) rows.push({ k: 'network', v: f.ispName + (net ? ` · ${net}` : '') });

  if (local.summary.value && !f.vpnLikely) rows.push({ k: 'outside', v: cap(local.summary.value) + (local.daylight.value ? ` · ${local.daylight.value.short}` : '') });

  rows.push({ k: 'device', v: cap(d.name.replace(/^(a|an) /, '')) });
  if (d.tier) rows.push({ k: 'income signal', v: d.tier === 'premium' ? 'Above average (expensive device)' : d.tier === 'budget' ? 'Below average (budget device)' : 'Middle (mid-range device)' });

  const work: string[] = [];
  if (has('developer')) work.push(byId.value.get('developer')!.confidence === 'low' ? 'Tech (maybe)' : 'Software developer');
  if (has('creative') || has('stylus')) work.push('Creative work');
  if (has('office')) work.push('Office worker');
  if (has('university')) work.push('University');
  if (has('chromebook')) work.push('Student or teacher');
  if (byId.value.get('home')?.segments?.includes('Remote worker')) work.push('Works from home');
  if (work.length) rows.push({ k: 'work', v: [...new Set(work)].join(', ') });

  const langs = [...new Set(f.languages.map(l => langName(l.split('-')[0])))];
  const kb = signals.keyboard.layout;
  if (langs.length || kb) rows.push({ k: 'languages', v: [langs.join(', '), kb ? `${kb} keyboard` : ''].filter(Boolean).join(' · ') });

  const interests: string[] = [];
  if (has('crypto')) interests.push('Crypto');
  if (has('gamer')) interests.push('Gaming');
  if (has('privacy-minded')) interests.push('Privacy');
  if (interests.length) rows.push({ k: 'interests', v: interests.join(', ') });

  const habits: string[] = [];
  if (has('night')) habits.push('Up late');
  if (has('work-hours')) habits.push('Browses in work hours');
  if (has('multitasking')) habits.push('Multitasker');
  if (signals.pointer.kind === 'trackpad') habits.push('Trackpad');
  if (signals.pointer.kind === 'mouse') habits.push('At a desk with a mouse');
  if (signals.motion.posture) habits.push(cap(signals.motion.posture));
  if (habits.length) rows.push({ k: 'habits', v: habits.join(', ') });

  const health: string[] = [];
  if (has('reduced-motion')) health.push('Motion sensitivity');
  if (has('contrast')) health.push('Low vision');
  if (has('big-text')) health.push('Enlarged text');
  if (health.length) rows.push({ k: 'health flags', v: health.join(', '), flag: true });

  rows.push({ k: 'right now', v: `${formatDuration(now.value - tracker.startedAt)} on this page${signals.tabs.count > 1 ? ` · ${signals.tabs.count} tabs open` : ''}` });
  return rows;
});

// ---- Price model ------------------------------------------------------------
// Rough open-market display CPMs by country, in US dollars.
const BASE: Record<string, number> = {
  US: 3.2, CA: 2.4, GB: 2.4, AU: 2.6, NZ: 2.0, IE: 2.0, DE: 2.0, AT: 1.8, CH: 2.8, NO: 2.6, SE: 2.0,
  DK: 2.2, FI: 1.8, NL: 2.0, BE: 1.7, FR: 1.6, JP: 2.0, SG: 1.9, KR: 1.6, IL: 1.5, ES: 1.2, IT: 1.2,
  PT: 1.0, PL: 0.9, CZ: 0.9,
};

const priceModel = computed(() => {
  const f = facts.value;
  const d = inf.device.value;
  const country = f.u.country || '';
  const base = BASE[country] ?? 0.7;
  const factors: Array<{ label: string; mult: number }> = [];
  if (d.tier === 'premium') factors.push({ label: 'expensive device', mult: 1.45 });
  if (d.tier === 'budget') factors.push({ label: 'budget device', mult: 0.75 });
  if (f.isMac || f.isIOS || f.isIPad) factors.push({ label: 'Apple user', mult: 1.15 });
  if (has('crypto')) factors.push({ label: 'crypto holder', mult: 1.35 });
  if (has('developer') && byId.value.get('developer')!.confidence !== 'low') factors.push({ label: 'B2B tech audience', mult: 1.3 });
  if (has('creative') || has('stylus')) factors.push({ label: 'creative professional', mult: 1.1 });
  if (has('gamer')) factors.push({ label: 'gamer', mult: 1.1 });
  if (fp.history.visitCount > 1) factors.push({ label: 'returning visitor (retargeting)', mult: 1.15 });
  if (inf.inferences.value.find(i => i.id === 'weather')?.segments?.length) factors.push({ label: 'weather-targeted campaigns', mult: 1.05 });
  if (f.hour >= 19 && f.hour < 23) factors.push({ label: 'evening prime time', mult: 1.1 });
  if (f.vpnLikely) factors.push({ label: 'VPN traffic, flagged as fraud risk', mult: 0.6 });
  if (fp.security.incognito) factors.push({ label: 'private window, no cookie history', mult: 0.8 });
  if (f.u.webdriver) factors.push({ label: 'automated browser', mult: 0.05 });
  const expected = factors.reduce((p, x) => p * x.mult, base);
  return { base, baseLabel: `${country ? regionName(country) : 'unknown country'} audience`, factors, expected };
});

// ---- Bidders -----------------------------------------------------------------
type Kind = 'dsp' | 'brand' | 'agency' | 'data';
interface Bidder { name: string; kind: Kind; likes: string[] | '*'; weight: number }
const BIDDERS: Bidder[] = [
  { name: 'Retargeting DSP', kind: 'dsp', likes: '*', weight: 1.0 },
  { name: 'Agency trading desk', kind: 'agency', likes: '*', weight: 0.9 },
  { name: 'Big-box retail network', kind: 'dsp', likes: ['Value shopper', 'Price-sensitive', 'Mobile-first', 'Rainy-day audience'], weight: 0.8 },
  { name: 'Luxury & travel desk', kind: 'agency', likes: ['Affluent', 'Premium tech buyer', 'Apple ecosystem', 'Expat / traveller', 'Multilingual'], weight: 1.2 },
  { name: 'Fintech & crypto advertiser', kind: 'brand', likes: ['Crypto investor', 'High-risk financial products', 'Affluent'], weight: 1.15 },
  { name: 'B2B software network', kind: 'dsp', likes: ['Software developer', 'B2B tech decision maker', 'Office worker', 'Remote worker', 'Power user'], weight: 1.3 },
  { name: 'Games publisher', kind: 'brand', likes: ['PC gamer', 'Night owl', 'Mobile-first'], weight: 0.9 },
  { name: 'Creative tools brand', kind: 'brand', likes: ['Creative professional'], weight: 1.0 },
  { name: 'Online courses', kind: 'brand', likes: ['Education', 'Higher education', 'Software developer'], weight: 0.7 },
  { name: 'Food delivery app', kind: 'brand', likes: ['Rainy-day audience', 'Cold-weather audience', 'Night owl', 'Remote worker'], weight: 0.85 },
  { name: 'Insurance lead-gen', kind: 'dsp', likes: '*', weight: 0.6 },
  { name: 'Privacy & VPN brand', kind: 'brand', likes: ['Privacy-conscious'], weight: 0.8 },
  { name: 'Identity-resolution vendor', kind: 'data', likes: [], weight: 0 },
  { name: 'Audience data broker', kind: 'data', likes: [], weight: 0 },
  { name: 'Measurement & verification', kind: 'data', likes: [], weight: 0 },
];
const bidders = BIDDERS;

type Status = 'waiting' | 'bid' | 'pass' | 'floor' | 'timeout' | 'data';
// What happened, then what they walked away with. Phones show only the first part.
const resultLabel: Record<Status, [string, string]> = {
  waiting: ['', ''], bid: ['', ''],
  pass: ['passed', 'has your data'],
  floor: ['too low', 'has your data'],
  timeout: ['too slow', 'has your data'],
  data: ['never bids', 'collects'],
};

const rows = reactive(BIDDERS.map(b => ({ name: b.name, kind: b.kind, status: 'waiting' as Status, bid: 0, latency: 0, won: false })));
const running = ref(false);
const ran = ref(false);
const timers: number[] = [];
const rand = (a: number, b: number) => a + Math.random() * (b - a);

const run = () => {
  timers.forEach(t => window.clearTimeout(t));
  timers.length = 0;
  running.value = true;
  const segs = new Set(inf.segments.value);
  const expected = priceModel.value.expected;
  const plan = BIDDERS.map((b) => {
    const latency = Math.round(rand(14, 150));
    if (b.kind === 'data') return { status: 'data' as Status, bid: 0, latency: Math.round(rand(8, 60)) };
    if (latency > TMAX) return { status: 'timeout' as Status, bid: 0, latency };
    const matches = b.likes === '*' ? 0 : b.likes.filter(l => segs.has(l)).length;
    let bid: number;
    if (b.likes === '*') bid = expected * b.weight * rand(0.65, 1.1);
    else if (matches) bid = expected * b.weight * (1 + 0.3 * matches) * rand(0.75, 1.15);
    else if (Math.random() < 0.35) bid = expected * 0.45 * rand(0.6, 1.1);
    else return { status: 'pass' as Status, bid: 0, latency };
    return { status: (bid < FLOOR ? 'floor' : 'bid') as Status, bid, latency };
  });
  const top = Math.max(0, ...plan.filter(p => p.status === 'bid').map(p => p.bid));
  rows.forEach(r => Object.assign(r, { status: 'waiting', bid: 0, latency: 0, won: false }));

  const finish = () => {
    plan.forEach((p, i) => { if (p.status === 'bid' && p.bid === top) rows[i].won = true; });
    running.value = false;
    ran.value = true;
    const winner = rows.find(r => r.won);
    logEvent('info', winner
      ? `Your ad slot sold to "${winner.name}" for $${winner.bid.toFixed(2)} CPM. ${plan.length} companies received your profile.`
      : `Nobody bid above the floor. ${plan.length} companies still received your profile.`);
  };
  if (reducedMotion()) {
    plan.forEach((p, i) => Object.assign(rows[i], p));
    finish();
    return;
  }
  plan.forEach((p, i) => {
    timers.push(window.setTimeout(() => Object.assign(rows[i], p), Math.min(p.latency, TMAX) * SLOWDOWN));
  });
  timers.push(window.setTimeout(finish, TMAX * SLOWDOWN + 150));
};

// The first auction runs on its own, once you scroll to it.
watch(seen, (on) => { if (on && !ran.value && !running.value) run(); });

const maxBid = computed(() => Math.max(0.01, ...rows.filter(r => r.status === 'bid').map(r => r.bid)));
const barWidth = (bid: number) => `${Math.max(4, (bid / maxBid.value) * 100)}%`;

const winner = computed(() => rows.find(r => r.won));
const losers = computed(() => BIDDERS.length - (winner.value ? 1 : 0));
const yearly = computed(() => {
  const cpm = winner.value?.bid ?? priceModel.value.expected;
  return ((cpm / 1000) * DAILY_SLOTS * 365).toFixed(2);
});

const summary = computed(() => {
  const w = winner.value;
  const done = ran.value && !running.value;
  const answered = rows.filter(r => r.status !== 'waiting').length;
  const bids = rows.filter(r => r.status === 'bid').length;
  return [
    { label: 'winning bid', value: done ? (w ? `$${w.bid.toFixed(2)}` : 'none') : '…', note: w && done ? `per 1,000 views · ${w.name}` : 'cpm', accent: !!w && done },
    { label: 'this one ad', value: done ? (w ? `$${(w.bid / 1000).toFixed(4)}` : '—') : '…', note: 'what this single view sold for' },
    { label: 'got your data', value: String(answered || BIDDERS.length), note: `${bids} bid, ${BIDDERS.length - bids} didn't` },
    { label: 'auction time', value: `${TMAX} ms`, note: `shown ${SLOWDOWN}× slower here` },
  ];
});

// ---- Bid request ---------------------------------------------------------------
onUnmounted(() => {
  window.clearInterval(clock);
  timers.forEach(t => window.clearTimeout(t));
});

const request = computed(() => {
  const f = facts.value;
  const u = f.u;
  const d = inf.device.value;
  const ch = f.ch;
  const devicetype = d.formFactor === 'phone' ? 4 : d.formFactor === 'tablet' ? 5 : 2;
  const conn = ({ wifi: 2, ethernet: 1, cellular: 3 } as Record<string, number>)[u.connectionType] ?? undefined;
  const make = f.isMac || f.isIOS || f.isIPad ? 'Apple' : undefined;
  const os = f.isIOS || f.isIPad ? 'iOS' : f.isAndroid ? 'Android' : f.isMac ? 'macOS' : f.isWindows ? 'Windows' : f.isChromeOS ? 'ChromeOS' : f.isLinux ? 'Linux' : undefined;
  const hash = fp.fingerprint.hash || '';
  const seg = inf.segments.value;

  const req: Record<string, any> = {
    id: hash ? `${hash.slice(0, 8)}-${(now.value % 1e6).toString(36)}` : 'pending',
    at: 1,
    tmax: TMAX,
    cur: ['USD'],
    imp: [{ id: '1', banner: { w: 300, h: 250 }, bidfloor: FLOOR, bidfloorcur: 'USD', secure: 1 }],
    site: { domain: location.hostname || 'localhost', page: location.origin + location.pathname, ref: document.referrer || undefined },
    device: {
      ua: u.userAgent,
      ip: f.ipOk ? u.ipAddress : undefined,
      geo: f.ipOk ? {
        type: 2,
        lat: u.latitude != null ? +u.latitude.toFixed(4) : undefined,
        lon: u.longitude != null ? +u.longitude.toFixed(4) : undefined,
        city: u.city, region: u.region, country: u.country,
        utcoffset: -new Date().getTimezoneOffset(),
      } : undefined,
      devicetype,
      make,
      model: ch.model || undefined,
      os,
      osv: ch.platformVersion || undefined,
      hwv: f.gpu || undefined,
      w: u.screenWidth, h: u.screenHeight,
      pxratio: u.devicePixelRatio,
      js: 1,
      language: (u.language || '').split('-')[0] || undefined,
      connectiontype: conn,
      ext: {
        cores: typeof u.cpuCores === 'number' ? u.cpuCores : undefined,
        memory_gb: typeof u.deviceMemory === 'number' ? u.deviceMemory : undefined,
        battery: f.battery ? { level: Math.round(f.battery.level), charging: f.battery.charging } : undefined,
        timezone: f.jsTz || undefined,
        refresh_hz: signals.display.refreshHz || undefined,
        keyboard: signals.keyboard.layout || undefined,
      },
    },
    user: {
      id: hash || undefined,
      buyeruid: hash ? hash.split('').reverse().join('').slice(0, 20) : undefined,
      keywords: seg.length ? seg.join(',') : undefined,
      data: seg.length ? [{ id: 'whoami', name: 'inferred-segments', segment: seg.map(s => ({ id: slug(s), name: s })) }] : undefined,
      ext: {
        visits: fp.history.visitCount,
        first_seen: fp.history.firstVisit,
      },
    },
    regs: { coppa: 0, ext: { gdpr: 0 } },
    source: { tid: hash ? hash.slice(8, 24) : undefined },
  };
  return req;
});

const requestJson = computed(() => JSON.stringify(request.value, null, 2));
const requestKb = computed(() => (new Blob([requestJson.value]).size / 1024).toFixed(1));

// Colours JSON by token: keys, strings, numbers, literals, punctuation.
const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],])/g;
const requestLines = computed(() => requestJson.value.split('\n').map((line) => {
  const toks: Array<{ t: string; c: string }> = [];
  let last = 0;
  for (const m of line.matchAll(TOKEN)) {
    const i = m.index ?? 0;
    if (i > last) toks.push({ t: line.slice(last, i), c: '' });
    if (m[1] && m[2]) { toks.push({ t: m[1], c: 'text-mint/80' }); toks.push({ t: m[2], c: 'text-white/30' }); }
    else if (m[1]) toks.push({ t: m[1], c: 'text-[#e9eef2]' });
    else if (m[3]) toks.push({ t: m[3], c: 'text-amber-200' });
    else if (m[4]) toks.push({ t: m[4], c: 'text-rose-300' });
    else toks.push({ t: m[5], c: 'text-white/30' });
    last = i + m[0].length;
  }
  if (last < line.length) toks.push({ t: line.slice(last), c: '' });
  return toks;
}));

// Prints the record on its own: a copy goes straight under <body>, and the
// print stylesheet hides everything else.
const dossierEl = ref<HTMLElement | null>(null);
const printDossier = () => {
  if (!dossierEl.value) return;
  const copy = dossierEl.value.cloneNode(true) as HTMLElement;
  copy.className = 'print-root hidden p-6 font-sans';
  document.body.appendChild(copy);
  document.body.classList.add('print-dossier');
  const done = () => {
    document.body.classList.remove('print-dossier');
    copy.remove();
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
};
</script>
