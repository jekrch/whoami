<template>
  <div ref="container" class="map-container w-full" :class="height ? '' : 'h-full'" :style="height ? { height: height + 'px' } : undefined"></div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import 'leaflet/dist/leaflet.css';
import L, { Map as LeafletMap, Marker as LeafletMarker, LayerGroup } from 'leaflet';
import { TILE_URL, WORLD_ZOOM } from '../mapTiles';

const props = withDefaults(defineProps<{
  latitude?: number | null;
  longitude?: number | null;
  zoomLevel?: number;
  // Fixed height in px. Leave it out to fill the parent.
  height?: number;
  // Start on the whole world and fly in once the location is known.
  flyIn?: boolean;
  // With flyIn: stay on the world view while this is true. The flight is
  // smooth only when nothing else is busy on the main thread.
  hold?: boolean;
  // Optional second point: a precise GPS fix to compare with the IP-based guess.
  preciseLatitude?: number | null;
  preciseLongitude?: number | null;
  preciseAccuracy?: number | null;
}>(), {
  latitude: null,
  longitude: null,
  zoomLevel: 11,
  height: undefined,
  flyIn: false,
  hold: false,
  preciseLatitude: null,
  preciseLongitude: null,
  preciseAccuracy: null,
});

const container = ref<HTMLElement | null>(null);
let map: LeafletMap | null = null;
let marker: LeafletMarker | null = null;
let preciseLayer: LayerGroup | null = null;
let resizer: ResizeObserver | null = null;
let flyTimer: number | undefined;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const pin = (precise = false) => L.divIcon({
  className: '',
  html: `<span class="loc-pin${precise ? ' is-precise' : ''}"><span class="pin-ring"></span><span class="pin-ring late"></span><span class="pin-dot"></span></span>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const hasPoint = () => props.latitude != null && props.longitude != null;

const placeMarker = () => {
  if (!map || !hasPoint()) return;
  const at = L.latLng(props.latitude!, props.longitude!);
  if (marker) marker.setLatLng(at);
  else {
    marker = L.marker(at, { icon: pin(), keyboard: false }).addTo(map);
    if (props.preciseLatitude != null) marker.bindTooltip('Where your IP address says you are', { direction: 'top', offset: [0, -8] });
  }
};

const frame = (animate: boolean) => {
  if (!map) return;
  if (props.preciseLatitude != null && props.preciseLongitude != null) {
    drawPrecise();
    return;
  }
  if (!hasPoint()) return;
  if (animate && props.hold && !reducedMotion()) return;
  const at = L.latLng(props.latitude!, props.longitude!);
  if (animate && !reducedMotion()) {
    window.clearTimeout(flyTimer);
    flyTimer = window.setTimeout(() => map?.flyTo(at, props.zoomLevel, { duration: 2.6, easeLinearity: 0.2 }), 400);
  } else {
    map.setView(at, props.zoomLevel);
  }
};

const drawPrecise = () => {
  if (!map) return;
  preciseLayer?.remove();
  preciseLayer = null;
  if (props.preciseLatitude == null || props.preciseLongitude == null) return;
  const gps = L.latLng(props.preciseLatitude, props.preciseLongitude);
  const layers: L.Layer[] = [
    L.circle(gps, { radius: props.preciseAccuracy || 20, color: '#fb7185', weight: 1, fillOpacity: 0.12 }),
    L.marker(gps, { icon: pin(true), keyboard: false }).bindTooltip('Your browser\'s precise location', { direction: 'top', offset: [0, -8] }),
  ];
  if (hasPoint()) {
    const ip = L.latLng(props.latitude!, props.longitude!);
    layers.unshift(L.polyline([ip, gps], { color: '#fb7185', weight: 1.5, dashArray: '4 6' }));
    map.fitBounds(L.latLngBounds([ip, gps]).pad(0.3), { maxZoom: 16 });
  } else {
    map.setView(gps, 15);
  }
  preciseLayer = L.layerGroup(layers).addTo(map);
};

onMounted(() => {
  if (!container.value) return;
  map = L.map(container.value, {
    zoomControl: false,
    scrollWheelZoom: false,
    // On touch screens one finger scrolls the page; two fingers pan and zoom the map.
    dragging: !L.Browser.mobile,
    worldCopyJump: true,
    attributionControl: true,
  });
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  // OpenStreetMap's standard tiles, darkened in CSS (see .leaflet-tile-pane in main.css).
  L.tileLayer(TILE_URL, {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);

  if (hasPoint() && !props.flyIn) map.setView([props.latitude!, props.longitude!], props.zoomLevel);
  else map.setView(hasPoint() ? [props.latitude!, props.longitude!] : [25, 0], WORLD_ZOOM);
  placeMarker();
  frame(props.flyIn);

  resizer = new ResizeObserver(() => map?.invalidateSize());
  resizer.observe(container.value);
});

watch(() => [props.latitude, props.longitude], () => {
  placeMarker();
  frame(props.flyIn);
});

watch(() => props.hold, (held) => {
  if (!held && props.flyIn) frame(true);
});

watch(() => [props.preciseLatitude, props.preciseLongitude, props.preciseAccuracy], drawPrecise);

watch(() => props.zoomLevel, (zoom) => map?.setZoom(zoom));

onUnmounted(() => {
  window.clearTimeout(flyTimer);
  resizer?.disconnect();
  map?.remove();
  map = null;
  marker = null;
});
</script>

<style scoped>
.map-container {
  z-index: 0;
}
</style>
