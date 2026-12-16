<template>
  <SectionCard id="section-leak" num="06" tag="leak test" title="Does your VPN actually hide you?"
               subtitle="A VPN changes the IP address websites see. Two things often give you away anyway: WebRTC, which can reveal another address, and your computer's clock.">
    <div class="mb-5 rounded-xl border p-4 transition-[background-color,border-color] duration-700" :class="banner.class" aria-live="polite">
      <p v-alarm="verdict(userInfo.ipAddress) === 'mismatch'" class="font-medium text-snow"><ScrambleText :text="banner.title" :duration="600" /></p>
      <p class="mt-1 text-[14px] text-haze">{{ banner.detail }}</p>
    </div>

    <dl class="stagger grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.07] md:grid-cols-3">
      <div class="bg-ink-900/90 p-4">
        <dt class="label">what websites see · http</dt>
        <dd class="mt-1 break-all font-mono text-[17px] text-snow">{{ userInfo.ipAddress || '…' }}</dd>
        <dd class="mt-1 text-[12px] text-fog">{{ facts.ispName }}</dd>
      </div>
      <div class="bg-ink-900/90 p-4">
        <dt class="label">what webrtc sees · udp</dt>
        <dd v-if="rtc.status === 'running'" class="mt-1 font-mono text-[17px] text-fog">checking…</dd>
        <template v-else-if="rtc.publicIPs.length">
          <dd v-for="ip in rtc.publicIPs" :key="ip" class="mt-1 break-all font-mono text-[17px]"
              :class="ip === userInfo.ipAddress ? 'text-snow' : 'text-rose-300'">{{ ip }}</dd>
        </template>
        <dd v-else class="mt-1 font-mono text-[17px] text-fog">{{ rtc.status === 'unsupported' ? 'webrtc unavailable' : 'nothing returned' }}</dd>
        <dd class="mt-1 text-[12px] text-fog">via stun.l.google.com</dd>
      </div>
      <div class="bg-ink-900/90 p-4">
        <dt class="label">local network address</dt>
        <template v-if="rtc.exposedLocalIPs.length">
          <dd v-for="ip in rtc.exposedLocalIPs" :key="ip" class="mt-1 font-mono text-[17px] text-amber-200">{{ ip }}</dd>
        </template>
        <dd v-else-if="rtc.usesMdns" class="mt-1 font-mono text-[17px] text-snow">hidden</dd>
        <dd v-else class="mt-1 font-mono text-[17px] text-fog">{{ rtc.status === 'done' ? 'not exposed' : '…' }}</dd>
        <dd class="mt-1 text-[12px] text-fog">{{ localNote }}</dd>
      </div>
      <div class="bg-ink-900/90 p-4 md:col-span-1">
        <dt class="label">time zone of your ip</dt>
        <dd class="mt-1 font-mono text-[17px] text-snow">{{ userInfo.ipTimezone || 'unknown' }}</dd>
      </div>
      <div class="bg-ink-900/90 p-4 md:col-span-2">
        <dt class="label">time zone of your clock</dt>
        <dd class="mt-1 font-mono text-[17px]" :class="facts.tzMismatch ? 'text-rose-300' : 'text-snow'">{{ facts.jsTz }}</dd>
        <dd class="mt-1 text-[12px]" :class="facts.tzMismatch ? 'text-rose-300' : 'text-fog'">{{ facts.tzMismatch ? 'Doesn\'t match your IP: a VPN tell' : 'Matches your IP' }}</dd>
      </div>
    </dl>

    <div class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
      <button @click="run" :disabled="rtc.status === 'running'" class="btn shrink-0">Run the test again</button>
      <p class="text-[12.5px] text-fog">To find your UDP address, this test contacts Google's public STUN server, as any site can do silently. Turn your VPN on or off and run it again to compare.</p>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import SectionCard from './SectionCard.vue';
import ScrambleText from './ScrambleText.vue';
import { vAlarm } from '../directives/alarm';
import { useWebRTCLeak } from '../composables/useWebRTCLeak';
import { useDigitalFingerprint } from '../composables/useDigitalFingerprint';
import { useInferences } from '../composables/useInferences';

const { state: rtc, run, verdict } = useWebRTCLeak();
const { userInfo } = useDigitalFingerprint();
const inf = useInferences();
const facts = computed(() => inf.facts.value);

const localNote = computed(() => {
  if (rtc.exposedLocalIPs.length) return 'Your device\'s address on your home network. Not your location, but it helps single you out, even on a VPN.';
  if (rtc.usesMdns) return 'Your browser swapped it for a random name, so sites can\'t pick out your device.';
  if (rtc.status === 'done') return 'Your browser kept it private.';
  return 'Your device\'s address on your home network';
});

const banner = computed(() => {
  const v = verdict(userInfo.ipAddress);
  const vpn = facts.value.vpnLikely;
  switch (v) {
    case 'mismatch':
      return { class: 'border-rose-400/30 bg-rose-400/[0.08]', title: 'Leak: WebRTC reveals a different IP address', detail: `Websites see ${userInfo.ipAddress}, but WebRTC exposed ${rtc.publicIPs.join(', ')}. If you're using a VPN or proxy, it isn't covering WebRTC, and that's probably your real address.` };
    case 'match':
      return vpn
        ? { class: 'border-mint/25 bg-mint/[0.06]', title: 'No WebRTC leak', detail: 'WebRTC shows the same address as your web traffic, so your VPN covers it.' + (facts.value.tzMismatch ? ' Your clock still gives you away, though (see below).' : '') }
        : { class: 'border-white/10 bg-white/[0.03]', title: 'Same address everywhere, and no VPN detected', detail: 'There\'s nothing to leak past: every site already sees your real IP. Turn on a VPN and run this again.' };
    case 'different-family':
      return { class: 'border-amber-300/30 bg-amber-300/[0.07]', title: 'WebRTC found an IPv6 address', detail: `Websites see an IPv4 address, but WebRTC found ${rtc.publicIPs.join(', ')}. Some VPNs only tunnel IPv4, letting your real IPv6 address through.` };
    case 'blocked':
      return { class: 'border-mint/25 bg-mint/[0.06]', title: 'WebRTC address lookups are blocked', detail: 'Your browser or an extension stopped WebRTC from revealing your public address. Good.' };
    case 'unsupported':
      return { class: 'border-white/10 bg-white/[0.03]', title: 'WebRTC is disabled in this browser', detail: 'Nothing can leak through it.' };
    default:
      return { class: 'border-white/10 bg-white/[0.03]', title: 'Testing…', detail: 'Comparing the address your web traffic uses with the one WebRTC reveals.' };
  }
});
</script>
