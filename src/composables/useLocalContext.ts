import { computed, reactive, readonly, ref, watch } from 'vue';
import { useDigitalFingerprint } from './useDigitalFingerprint';

// What it's like outside where you are: the weather and the daylight, looked
// up from the IP location. Ad platforms sell weather targeting as a standard
// option, and it makes a page feel uncomfortably present.

const WMO: Record<number, string> = {
  0: 'clear skies', 1: 'mostly clear', 2: 'partly cloudy', 3: 'overcast',
  45: 'fog', 48: 'freezing fog',
  51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 56: 'freezing drizzle', 57: 'freezing drizzle',
  61: 'light rain', 63: 'rain', 65: 'heavy rain', 66: 'freezing rain', 67: 'freezing rain',
  71: 'light snow', 73: 'snow', 75: 'heavy snow', 77: 'snow grains',
  80: 'rain showers', 81: 'rain showers', 82: 'violent rain showers',
  85: 'snow showers', 86: 'heavy snow showers',
  95: 'a thunderstorm', 96: 'a thunderstorm with hail', 99: 'a thunderstorm with hail',
};

// Countries that read temperatures in Fahrenheit.
const FAHRENHEIT = ['US', 'LR', 'MM', 'BS', 'KY', 'PW', 'FM', 'MH', 'PR', 'GU', 'VI'];

const state = reactive({
  status: 'idle' as 'idle' | 'loading' | 'done' | 'error',
  tempC: null as number | null,
  feelsC: null as number | null,
  code: null as number | null,
  windKmh: null as number | null,
  isDay: true,
  // Epoch ms of the sun events around now.
  sunrise: null as number | null,
  sunset: null as number | null,
  nextSunrise: null as number | null,
});

// "2026-12-15T07:42" in a place that is offsetSec ahead of UTC, as epoch ms.
const placeTime = (iso: string, offsetSec: number) => {
  const [d, t] = iso.split('T');
  const [y, mo, da] = d.split('-').map(Number);
  const [h, mi] = (t || '0:0').split(':').map(Number);
  return Date.UTC(y, mo - 1, da, h, mi) - offsetSec * 1000;
};

const span = (ms: number) => {
  const m = Math.round(Math.abs(ms) / 60000);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest && h < 6 ? `${h}h ${rest}m` : `${h} hour${h > 1 ? 's' : ''}`;
};

let started = false;
let instance: ReturnType<typeof create> | null = null;

function create() {
  const fp = useDigitalFingerprint();
  const now = ref(Date.now());
  setInterval(() => { now.value = Date.now(); }, 30_000);

  const load = async (lat: number, lon: number) => {
    state.status = 'loading';
    try {
      const url = 'https://api.open-meteo.com/v1/forecast'
        + `?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}`
        + '&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m'
        + '&daily=sunrise,sunset&timezone=auto&forecast_days=2';
      const res = await fetch(url);
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      const off = data.utc_offset_seconds ?? 0;
      const c = data.current ?? {};
      Object.assign(state, {
        status: 'done',
        tempC: c.temperature_2m ?? null,
        feelsC: c.apparent_temperature ?? null,
        code: c.weather_code ?? null,
        windKmh: c.wind_speed_10m ?? null,
        isDay: c.is_day !== 0,
        sunrise: data.daily?.sunrise?.[0] ? placeTime(data.daily.sunrise[0], off) : null,
        sunset: data.daily?.sunset?.[0] ? placeTime(data.daily.sunset[0], off) : null,
        nextSunrise: data.daily?.sunrise?.[1] ? placeTime(data.daily.sunrise[1], off) : null,
      });
    } catch {
      state.status = 'error';
    }
  };

  if (!started) {
    started = true;
    watch(() => [fp.userInfo.latitude, fp.userInfo.longitude] as const, ([lat, lon]) => {
      if (lat != null && lon != null && state.status === 'idle') load(lat, lon);
    }, { immediate: true });
  }

  const fahrenheit = computed(() => FAHRENHEIT.includes(fp.userInfo.country || ''));
  const temp = (c: number | null) => {
    if (c === null) return null;
    return fahrenheit.value ? `${Math.round(c * 9 / 5 + 32)}°F` : `${Math.round(c)}°C`;
  };

  const conditions = computed(() => (state.code !== null ? WMO[state.code] ?? null : null));
  const wet = computed(() => state.code !== null && state.code >= 51 && state.code <= 99 && !(state.code >= 71 && state.code <= 77) && state.code !== 85 && state.code !== 86);
  const snowy = computed(() => state.code !== null && ((state.code >= 71 && state.code <= 77) || state.code === 85 || state.code === 86));

  // "The sun set 2 hours ago", "Sunset in 40 min", "Sunrise in 3 hours".
  const daylight = computed(() => {
    const t = now.value;
    const { sunrise, sunset, nextSunrise } = state;
    if (!sunrise || !sunset) return null;
    if (t < sunrise) return { dark: true, short: `sunrise in ${span(sunrise - t)}`, sentence: `the sun won't be up for another ${span(sunrise - t)}` };
    if (t < sunset) {
      const left = sunset - t;
      return { dark: false, short: `sunset in ${span(left)}`, sentence: left < 90 * 60000 ? `the sun sets in ${span(left)}` : `there are ${span(left)} of daylight left` };
    }
    return {
      dark: true,
      short: `dark for ${span(t - sunset)}`,
      sentence: `it got dark ${span(t - sunset)} ago`,
      ...(nextSunrise ? { untilLight: span(nextSunrise - t) } : {}),
    };
  });

  // One line for the profile: "4°C and light rain".
  const summary = computed(() => {
    if (state.status !== 'done' || state.tempC === null) return null;
    return [temp(state.tempC), conditions.value].filter(Boolean).join(' and ');
  });

  return {
    weather: readonly(state),
    temp,
    conditions,
    wet,
    snowy,
    daylight,
    summary,
  };
}

export function useLocalContext() {
  if (!instance) instance = create();
  return instance;
}
