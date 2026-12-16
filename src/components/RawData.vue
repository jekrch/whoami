<template>
  <SectionCard id="section-raw" num="11" tag="raw data" title="The raw data"
               subtitle="The signals everything above was built from. Any website can read all of this, with no prompt.">
    <div class="stagger grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-2">
      <div>
        <h3 class="label mb-2 text-mint/90">ip &amp; location</h3>
        <dl>
          <LabelValueItem label="ip address" :value="userInfo.ipAddress" />
          <LabelValueItem label="city" :value="userInfo.city" />
          <LabelValueItem label="region" :value="userInfo.region" />
          <LabelValueItem label="country" :value="userInfo.country" />
          <LabelValueItem label="latitude" :value="userInfo.latitude?.toFixed(4)" />
          <LabelValueItem label="longitude" :value="userInfo.longitude?.toFixed(4)" />
          <LabelValueItem label="isp / organization" :value="userInfo.isp" />
          <LabelValueItem label="time zone (ip)" :value="userInfo.ipTimezone" />
          <LabelValueItem label="time zone (clock)" :value="timezoneInfo.timezone" />
          <LabelValueItem label="time zone abbr" :value="timezoneInfo.timezoneAbbr" />
          <LabelValueItem v-if="localIPs.length" label="local ips" :value="localIPs.join(', ')" />
        </dl>
        <p v-if="ipError" class="mt-2 text-[13px] text-rose-300">{{ ipError }}</p>
      </div>

      <div>
        <h3 class="label mb-2 text-mint/90">browser &amp; os</h3>
        <dl>
          <LabelValueItem label="browser" :value="userInfo.browserNameVersion" />
          <LabelValueItem label="os" :value="userInfo.osNameVersion" />
          <LabelValueItem label="platform" :value="userInfo.platform" />
          <LabelValueItem label="language" :value="userInfo.language" />
          <LabelValueItem label="languages" :value="userInfo.languages" />
          <template v-if="clientHints.available">
            <LabelValueItem label="os version (hints)" :value="clientHints.platformVersion" />
            <LabelValueItem label="cpu architecture" :value="[clientHints.architecture, clientHints.bitness && clientHints.bitness + '-bit'].filter(Boolean).join(', ')" />
            <LabelValueItem v-if="clientHints.model" label="device model" :value="clientHints.model" />
            <LabelValueItem label="full version" :value="clientHints.fullVersion" />
          </template>
        </dl>
        <p class="label mt-3">user agent</p>
        <p class="mt-1 break-all font-mono text-[12.5px] leading-relaxed text-haze">{{ userInfo.userAgent }}</p>
      </div>

      <div>
        <h3 class="label mb-2 text-mint/90">display</h3>
        <dl>
          <LabelValueItem label="screen" :value="`${userInfo.screenWidth} × ${userInfo.screenHeight}`" />
          <LabelValueItem label="window" :value="`${userInfo.windowInnerWidth} × ${userInfo.windowInnerHeight}`" />
          <LabelValueItem label="pixel ratio" :value="userInfo.devicePixelRatio" unit="×" />
          <LabelValueItem label="color depth" :value="userInfo.colorDepth" unit="-bit" />
          <LabelValueItem label="orientation" :value="userInfo.screenOrientation" />
        </dl>
        <h3 class="label mb-2 mt-6 text-mint/90">hardware</h3>
        <dl>
          <LabelValueItem label="cpu cores" :value="userInfo.cpuCores" />
          <LabelValueItem label="memory" :value="userInfo.deviceMemory" :unit="typeof userInfo.deviceMemory === 'number' ? ' GB' : ''" />
          <LabelValueItem label="touch points" :value="userInfo.maxTouchPoints" />
        </dl>
      </div>

      <div>
        <h3 class="label mb-2 text-mint/90">network</h3>
        <dl>
          <LabelValueItem label="connection" :value="userInfo.connectionType" />
          <LabelValueItem label="effective type" :value="userInfo.effectiveConnectionType" />
          <LabelValueItem label="downlink" :value="userInfo.downlink" :unit="typeof userInfo.downlink === 'number' ? ' Mb/s' : ''" />
          <LabelValueItem label="round trip" :value="userInfo.rtt" :unit="typeof userInfo.rtt === 'number' ? ' ms' : ''" />
          <LabelValueItem label="data saver" :value="userInfo.saveData" />
          <LabelValueItem label="online" :value="userInfo.isOnline" />
        </dl>
        <h3 class="label mb-2 mt-6 text-mint/90">date &amp; time</h3>
        <dl>
          <LabelValueItem label="local" :value="userInfo.localDateTime" />
          <LabelValueItem label="utc" :value="userInfo.utcDateTime" />
          <LabelValueItem label="offset" :value="userInfo.timezoneOffset" unit=" min from utc" />
          <LabelValueItem label="session" :value="history.sessionDuration" />
        </dl>
      </div>

      <div>
        <h3 class="label mb-2 text-mint/90">permissions</h3>
        <dl>
          <LabelValueItem v-for="p in permissionRows" :key="p.label" :label="p.label" :value="p.value">
            <span class="inline-flex items-center gap-2"><span class="h-1.5 w-1.5 rounded-full" :class="permDot(p.value)"></span>{{ p.value || 'n/a' }}</span>
          </LabelValueItem>
        </dl>
        <h3 class="label mb-2 mt-6 text-mint/90">security</h3>
        <dl>
          <LabelValueItem label="https" :value="security.isHttps" />
          <LabelValueItem label="content security policy" :value="cspText" />
          <LabelValueItem label="referrer policy" :value="security.referrerPolicy || 'none'" />
          <LabelValueItem label="ad blocker" :value="security.adBlocker ? 'detected' : 'not detected'" />
          <LabelValueItem label="private window" :value="security.incognito ? 'likely' : 'likely not'" />
          <LabelValueItem label="cookies" :value="userInfo.cookiesEnabled" />
        </dl>
      </div>

      <div>
        <h3 class="label mb-2 text-mint/90">canvas, audio &amp; graphics</h3>
        <dl>
          <LabelValueItem label="canvas" :value="canvasFingerprint.supported && canvasFingerprint.fingerprint ? truncate(canvasFingerprint.fingerprint, 22) : 'not supported'" />
          <LabelValueItem label="audio" :value="audioFingerprint.supported && audioFingerprint.fingerprint ? truncate(audioFingerprint.fingerprint, 22) : 'not supported'" />
          <template v-if="webglFingerprint.supported">
            <LabelValueItem label="gpu vendor" :value="webglFingerprint.vendor" />
            <LabelValueItem label="gpu renderer" :value="webglFingerprint.renderer" />
            <LabelValueItem label="max texture" :value="webglFingerprint.maxTextureSize" />
            <LabelValueItem label="webgl extensions" :value="webglFingerprint.extensions?.length || 0" />
          </template>
          <LabelValueItem v-else label="webgl" value="not supported" />
          <template v-if="mediaDevices.available">
            <LabelValueItem label="microphones" :value="mediaDevices.audioInputs" />
            <LabelValueItem label="speakers" :value="mediaDevices.audioOutputs" />
            <LabelValueItem label="cameras" :value="mediaDevices.videoInputs" />
          </template>
          <LabelValueItem label="tts voices" :value="speechVoices.available ? speechVoices.count : 'n/a'" />
          <LabelValueItem label="plugins" :value="plugins.length" />
        </dl>
        <div class="mt-3 flex flex-wrap gap-x-4">
          <button v-if="canvasFingerprint.fingerprint" class="link min-h-[44px]" @click="openModal(canvasFingerprint.fingerprint, 'Canvas fingerprint')">canvas data</button>
          <button v-if="webglFingerprint.extensions?.length" class="link min-h-[44px]" @click="openModal(webglFingerprint.extensions, 'WebGL extensions')">webgl extensions</button>
          <button v-if="mediaDevices.deviceIds.length" class="link min-h-[44px]" @click="openModal(mediaDevices.deviceIds, 'Media device IDs')">device ids</button>
          <button v-if="speechVoices.available && speechVoices.voices.length" class="link min-h-[44px]" @click="openModal(speechVoices.voices, 'Speech synthesis voices')">voices</button>
          <button v-if="plugins.length" class="link min-h-[44px]" @click="openModal(plugins, 'Browser plugins')">plugins</button>
        </div>
      </div>
    </div>

    <div class="mt-8">
      <h3 class="label mb-3 text-mint/90">api support</h3>
      <ul class="stagger flex flex-wrap gap-2">
        <li v-for="(supported, api) in apiSupport" :key="api" class="chip" :class="supported ? 'chip-good' : 'chip-low'">
          <span aria-hidden="true">{{ supported ? '+' : '–' }}</span>{{ apiName(String(api)) }}<span class="sr-only">{{ supported ? 'supported' : 'not supported' }}</span>
        </li>
      </ul>
    </div>

    <div class="mt-8">
      <h3 class="label mb-2 text-mint/90">performance</h3>
      <dl class="grid grid-cols-1 gap-x-12 sm:grid-cols-2">
        <LabelValueItem label="page load" :value="ms(performanceMetrics.pageLoadTime)" />
        <LabelValueItem label="dom content loaded" :value="ms(performanceMetrics.domContentLoaded)" />
        <LabelValueItem label="first paint" :value="ms(performanceMetrics.firstPaint)" />
        <LabelValueItem label="first contentful paint" :value="ms(performanceMetrics.firstContentfulPaint)" />
      </dl>
      <div v-if="performanceMetrics.resources.length" class="tile mt-4 overflow-x-auto">
        <table class="w-full font-mono text-[12.5px]">
          <caption class="sr-only">Slowest resources this page loaded</caption>
          <thead class="label">
            <tr class="border-b border-white/[0.07]">
              <th class="px-4 py-2.5 text-left font-normal">resource</th>
              <th class="px-4 py-2.5 text-right font-normal">ms</th>
              <th class="px-4 py-2.5 text-right font-normal">size</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in performanceMetrics.resources.slice(0, 5)" :key="i" class="border-b border-white/[0.04] transition-colors last:border-0 hover:bg-white/[0.03]">
              <td class="max-w-[14rem] truncate px-4 py-2 text-haze sm:max-w-md">{{ r.name }}</td>
              <td class="px-4 py-2 text-right tabular-nums text-snow">{{ r.duration }}</td>
              <td class="whitespace-nowrap px-4 py-2 text-right tabular-nums text-fog">{{ r.size }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <button v-if="performanceMetrics.resources.length" class="link mt-2 min-h-[44px]" @click="openModal(performanceMetrics.resources, 'All resource timings')">all resource timings</button>
    </div>

    <teleport to="body">
      <transition name="modal-fade">
        <div v-if="modal.open" @click.self="modal.open = false" role="dialog" aria-modal="true" :aria-label="modal.title"
             class="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div class="modal-panel glass flex max-h-[85vh] w-full max-w-2xl bg-ink-900 flex-col overflow-hidden rounded-b-none sm:rounded-2xl">
            <header class="flex items-center justify-between border-b border-white/[0.07] px-5 py-3">
              <h3 class="font-mono text-[13px] text-snow"><span class="mr-2 text-mint" aria-hidden="true">$ cat</span>{{ modal.title }}</h3>
              <button @click="modal.open = false" class="btn-ghost h-10 min-h-0 w-10 px-0" aria-label="Close">
                <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </header>
            <pre class="flex-1 overflow-y-auto whitespace-pre-wrap break-all p-5 font-mono text-[12.5px] leading-relaxed text-haze">{{ modalText }}</pre>
            <footer class="flex justify-end gap-2 border-t border-white/[0.07] px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <button @click="copyModal" class="btn">{{ modal.copied ? 'copied' : 'copy' }}</button>
              <button @click="modal.open = false" class="btn-ghost">close</button>
            </footer>
          </div>
        </div>
      </transition>
    </teleport>
  </SectionCard>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive } from 'vue';
import SectionCard from './SectionCard.vue';
import LabelValueItem from './LabelValueItem.vue';
import { useDigitalFingerprint } from '../composables/useDigitalFingerprint';

const {
  ipError, userInfo, permissions, apiSupport, performanceMetrics, security, history,
  canvasFingerprint, audioFingerprint, webglFingerprint, mediaDevices, timezoneInfo,
  speechVoices, localIPs, plugins, clientHints,
} = useDigitalFingerprint();

const truncate = (s: string, n: number) => (s.length > n ? s.slice(0, n) + '…' : s);
const ms = (v: number) => (v >= 0 ? `${v} ms` : 'n/a');
const apiName = (api: string) => api.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();

const permissionRows = computed(() => [
  { label: 'geolocation', value: permissions.geolocation },
  { label: 'notifications', value: permissions.notifications },
  { label: 'camera', value: permissions.camera },
  { label: 'microphone', value: permissions.microphone },
]);
const permDot = (v?: string) =>
  v === 'granted' ? 'bg-rose-400' : v === 'denied' ? 'bg-mint' : v === 'prompt' ? 'bg-amber-300' : 'bg-fog';

const cspText = computed(() => {
  const v = security.csp;
  if (!v) return 'not detected';
  return v.startsWith('Set') ? 'enabled' : v;
});

const modal = reactive({ open: false, title: '', value: null as unknown, copied: false });
const modalText = computed(() =>
  typeof modal.value === 'string' ? modal.value : modal.value == null ? 'n/a' : JSON.stringify(modal.value, null, 2));

const openModal = (value: unknown, title: string) => {
  modal.value = value;
  modal.title = title;
  modal.copied = false;
  modal.open = true;
};

const copyModal = async () => {
  try {
    await navigator.clipboard.writeText(modalText.value);
    modal.copied = true;
    setTimeout(() => { modal.copied = false; }, 2000);
  } catch (err) {
    console.error('Failed to copy:', err);
  }
};

const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') modal.open = false; };
onMounted(() => document.addEventListener('keydown', onKey));
onUnmounted(() => document.removeEventListener('keydown', onKey));
</script>

<style scoped>
.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: opacity 0.3s ease;
}
.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
}
/* The panel rises and settles while the backdrop fades. */
.modal-fade-enter-active .modal-panel,
.modal-fade-leave-active .modal-panel {
  transition: transform 0.4s cubic-bezier(.2,.7,.2,1);
}
.modal-fade-enter-from .modal-panel,
.modal-fade-leave-to .modal-panel {
  transform: translateY(24px) scale(0.97);
}
</style>
