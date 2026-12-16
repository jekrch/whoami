<template>
  <SectionCard id="section-permissions-lab" num="07" tag="permissions" title="What clicking &quot;Allow&quot; gives away"
               subtitle="Everything above needed no permission. Here's what one click on a permission prompt adds. Each test is opt-in, and nothing is sent anywhere.">
    <div class="space-y-4">
      <!-- Precise location -->
      <div class="tile overflow-hidden">
        <div class="p-4 sm:p-5">
          <h3 class="font-medium text-snow"><span class="font-mono text-mint">a.</span> Your precise location</h3>
          <p class="mt-1 text-[14px] text-haze">Weather, store-locator and delivery sites ask for this constantly. Compare it with the IP-based guess at the top of the page.</p>
          <div class="mt-3 flex flex-wrap items-center gap-3">
            <button @click="requestLocation" :disabled="geo.status === 'asking'" class="btn">
              {{ geo.status === 'got' ? 'Locate me again' : 'Share my location' }}
            </button>
            <span v-if="geo.status === 'asking'" class="text-[14px] text-fog">Waiting for your answer…</span>
            <span v-if="geo.status === 'error'" class="text-[14px] text-amber-200">{{ geo.error }}</span>
          </div>
          <template v-if="geo.status === 'got' && geo.lat !== null && geo.lng !== null">
            <p class="mt-4 text-snow">
              <template v-if="distanceKm !== null">
                IP geolocation was off by <strong class="font-mono text-rose-300">{{ formatDistance(distanceKm) }}</strong>. Your browser just narrowed you down to within <strong class="font-mono text-rose-300">{{ Math.round(geo.accuracy || 0) }} m</strong>.
              </template>
              <template v-else>Your browser placed you within <strong class="font-mono text-rose-300">{{ Math.round(geo.accuracy || 0) }} m</strong>.</template>
            </p>
            <p class="mt-1 font-mono text-[12px] text-fog">{{ geo.lat.toFixed(5) }}, {{ geo.lng.toFixed(5) }}</p>
          </template>
        </div>
        <template v-if="geo.status === 'got' && geo.lat !== null && geo.lng !== null">
          <div class="h-[300px] border-y border-white/[0.07] sm:h-[360px]">
            <MapDisplay :latitude="userInfo.latitude ?? null" :longitude="userInfo.longitude ?? null"
                        :precise-latitude="geo.lat" :precise-longitude="geo.lng" :precise-accuracy="geo.accuracy" />
          </div>
          <p class="flex flex-wrap gap-x-5 gap-y-1 px-4 py-3 font-mono text-[12px] text-fog sm:px-5">
            <span><span class="mr-1.5 inline-block h-2 w-2 rounded-full bg-mint align-middle"></span>ip guess</span>
            <span><span class="mr-1.5 inline-block h-2 w-2 rounded-full bg-rose-400 align-middle"></span>browser location</span>
          </p>
          <p class="px-4 pb-4 text-[12.5px] text-fog sm:px-5">At this precision, a site can tell your home from your office, and a few visits reveal both. Once granted, the permission usually sticks for future visits.</p>
        </template>
      </div>

      <!-- Device names -->
      <div class="tile p-4 sm:p-5">
        <h3 class="font-medium text-snow"><span class="font-mono text-mint">b.</span> The names of your camera, microphone and headphones</h3>
        <p class="mt-1 text-[14px] text-haze">Before permission, a site only sees how many devices you have. After you allow a video call once, it sees their names on every visit. We switch the camera and mic off immediately; your camera light may blink.</p>
        <div class="mt-3 flex flex-wrap items-center gap-3">
          <button @click="requestDevices" :disabled="devices.status === 'asking'" class="btn">Allow camera &amp; microphone</button>
          <span v-if="devices.status === 'asking'" class="text-[14px] text-fog">Waiting for your answer…</span>
          <span v-if="devices.status === 'error'" class="text-[14px] text-amber-200">{{ devices.error }}</span>
        </div>
        <dl v-if="devices.list.length" class="mt-3">
          <LabelValueItem v-for="(d, i) in devices.list" :key="i" :label="kindLabel[d.kind] || d.kind" :value="d.label || '(no name given)'" />
        </dl>
        <p v-if="devices.list.length" class="mt-2 text-[12.5px] text-fog">Names like "AirPods Pro" or "Logitech BRIO" say what you own. Each device also gets an ID that stays the same for this site.</p>
      </div>

      <!-- Autofill harvesting -->
      <div class="tile p-4 sm:p-5">
        <h3 class="font-medium text-snow"><span class="font-mono text-mint">c.</span> What autofill hands over without showing you</h3>
        <p class="mt-1 text-[14px] text-haze">
          This form looks like it asks for your name and email. Click into the name field and pick a saved address from your browser's autofill menu.
          Then reveal what else the form collected. This works best in Chrome and Edge.
        </p>
        <form @submit.prevent class="mt-3 grid max-w-xl grid-cols-1 gap-3 sm:grid-cols-2" autocomplete="on">
          <label class="block">
            <span class="label">name</span>
            <input name="name" autocomplete="name" v-model="visible.name" class="field" />
          </label>
          <label class="block">
            <span class="label">email</span>
            <input name="email" type="email" autocomplete="email" v-model="visible.email" class="field" />
          </label>
          <!-- The trick: real, autofill-able fields, moved off screen. -->
          <div class="hidden-fields" aria-hidden="true">
            <input v-for="f in HIDDEN_FIELDS" :key="f.autocomplete" :name="f.autocomplete" :autocomplete="f.autocomplete"
                   v-model="hidden[f.autocomplete]" @input="onHiddenInput(f.label)" tabindex="-1" />
          </div>
        </form>
        <div class="mt-3 flex flex-wrap gap-3">
          <button @click="revealed = true" class="btn">Reveal the hidden fields</button>
          <button @click="clearForm" class="btn-ghost">Clear form</button>
        </div>
        <div v-if="revealed" class="mt-3 animate-rise rounded-lg border border-dashed border-rose-400/40 p-3 sm:p-4">
          <p class="mb-2 text-[14px]" :class="filledCount ? 'text-rose-200' : 'text-fog'">
            {{ filledCount ? `${filledCount} hidden field${filledCount > 1 ? 's were' : ' was'} filled without you seeing ${filledCount > 1 ? 'them' : 'it'}:` : 'No hidden fields filled yet. Use your browser\'s autofill suggestion on the Name field, not typing.' }}
          </p>
          <dl class="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
            <LabelValueItem v-for="f in HIDDEN_FIELDS" :key="f.autocomplete" :label="f.label.toLowerCase()" :value="hidden[f.autocomplete] || 'empty'"
                            :value-class="hidden[f.autocomplete] ? 'text-snow' : 'text-fog'" />
          </dl>
          <p class="mt-2 text-[12.5px] text-fog">A real phishing or tracking form would send these on submit, or as soon as they're filled. This page only shows them to you.</p>
        </div>
      </div>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import SectionCard from './SectionCard.vue';
import MapDisplay from './MapDisplay.vue';
import LabelValueItem from './LabelValueItem.vue';
import { useDigitalFingerprint } from '../composables/useDigitalFingerprint';
import { logEvent } from '../composables/useBehaviorTracker';

const { userInfo } = useDigitalFingerprint();

// ---- Location ----
const geo = reactive({
  status: 'idle' as 'idle' | 'asking' | 'got' | 'error',
  lat: null as number | null,
  lng: null as number | null,
  accuracy: null as number | null,
  error: '',
});

const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const distanceKm = computed(() => {
  if (geo.lat === null || geo.lng === null || userInfo.latitude == null || userInfo.longitude == null) return null;
  return haversineKm(userInfo.latitude, userInfo.longitude, geo.lat, geo.lng);
});

const formatDistance = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`);

const requestLocation = () => {
  if (!navigator.geolocation) {
    geo.status = 'error';
    geo.error = 'This browser has no geolocation API.';
    return;
  }
  geo.status = 'asking';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      geo.lat = pos.coords.latitude;
      geo.lng = pos.coords.longitude;
      geo.accuracy = pos.coords.accuracy;
      geo.status = 'got';
      logEvent('permission', `You shared your precise location (±${Math.round(pos.coords.accuracy)} m).`);
    },
    (err) => {
      geo.status = 'error';
      geo.error = err.code === err.PERMISSION_DENIED ? 'You said no. Good instinct.' : `Couldn't get a location: ${err.message}`;
      if (err.code === err.PERMISSION_DENIED) logEvent('permission', 'You refused to share your location.');
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
  );
};

// ---- Devices ----
const devices = reactive({
  status: 'idle' as 'idle' | 'asking' | 'got' | 'error',
  list: [] as Array<{ kind: string; label: string }>,
  error: '',
});

const kindLabel: Record<string, string> = { audioinput: 'microphone', audiooutput: 'speaker', videoinput: 'camera' };

const requestDevices = async () => {
  if (!navigator.mediaDevices?.getUserMedia) {
    devices.status = 'error';
    devices.error = 'This browser has no media devices API (it may require HTTPS).';
    return;
  }
  devices.status = 'asking';
  let stream: MediaStream | null = null;
  for (const constraints of [{ audio: true, video: true }, { audio: true }, { video: true }]) {
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints);
      break;
    } catch (e: any) {
      if (e?.name === 'NotAllowedError') break;
    }
  }
  if (!stream) {
    devices.status = 'error';
    devices.error = 'Permission refused, or no camera or microphone found.';
    logEvent('permission', 'You refused camera and microphone access.');
    return;
  }
  stream.getTracks().forEach(t => t.stop());
  const all = await navigator.mediaDevices.enumerateDevices();
  const seen = new Set<string>();
  devices.list = all
    .filter(d => d.deviceId !== 'default' && d.deviceId !== 'communications')
    .filter(d => {
      const key = d.kind + d.label;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map(d => ({ kind: d.kind, label: d.label }));
  devices.status = 'got';
  logEvent('permission', `You allowed camera/mic access. Now we know your devices: ${devices.list.map(d => d.label).filter(Boolean).slice(0, 4).join(', ')}.`);
};

// ---- Autofill ----
const HIDDEN_FIELDS = [
  { autocomplete: 'tel', label: 'Phone' },
  { autocomplete: 'organization', label: 'Company' },
  { autocomplete: 'street-address', label: 'Street address' },
  { autocomplete: 'address-level2', label: 'City' },
  { autocomplete: 'address-level1', label: 'State / region' },
  { autocomplete: 'postal-code', label: 'Postal code' },
  { autocomplete: 'country-name', label: 'Country' },
];

const visible = reactive({ name: '', email: '' });
const hidden = reactive<Record<string, string>>(Object.fromEntries(HIDDEN_FIELDS.map(f => [f.autocomplete, ''])));
const revealed = ref(false);
const logged = new Set<string>();

const filledCount = computed(() => HIDDEN_FIELDS.filter(f => hidden[f.autocomplete]).length);

const onHiddenInput = (label: string) => {
  if (logged.has(label)) return;
  logged.add(label);
  logEvent('permission', `Autofill filled the hidden "${label}" field.`);
};

const clearForm = () => {
  visible.name = '';
  visible.email = '';
  for (const f of HIDDEN_FIELDS) hidden[f.autocomplete] = '';
  revealed.value = false;
  logged.clear();
};
</script>

<style scoped>
/* Off screen rather than display:none, because browsers skip display:none fields when autofilling. */
.hidden-fields {
  position: absolute;
  left: -10000px;
  top: auto;
  width: 1px;
  height: 1px;
  overflow: hidden;
}
</style>
