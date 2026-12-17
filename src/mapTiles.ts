// OpenStreetMap's standard tiles. MapDisplay draws with them, and the intro
// fetches the ones the opening flight lands on before the map exists, so the
// flight ends on tiles already in the browser's cache.
export const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const SUBDOMAINS = 'abc';
const TILE = 256;

/** The zoom a flying map starts from, showing the whole world. */
export const WORLD_ZOOM = 2;
/** The zoom the location panel's map flies in to. */
export const HERO_ZOOM = 11;

// Leaflet's own choices, matched so a preloaded tile has the same URL as the
// one the map asks for: subdomain from (x + y), x wrapped around the world.
const tileUrl = (x: number, y: number, z: number) =>
  TILE_URL.replace('{s}', SUBDOMAINS[Math.abs(x + y) % SUBDOMAINS.length])
    .replace('{z}', String(z))
    .replace('{x}', String(x))
    .replace('{y}', String(y));

/**
 * Fetch the tiles a map of `width` × `height` px centred on lat/lon shows at
 * each of `zooms`. Resolves once they have all loaded or failed, or after
 * `timeoutMs`, whichever comes first.
 */
export function preloadTiles(lat: number, lon: number, zooms: number[], width: number, height: number, timeoutMs = 2500): Promise<void> {
  const urls = new Set<string>();
  const sin = Math.max(-0.9999, Math.min(0.9999, Math.sin((lat * Math.PI) / 180)));
  for (const z of zooms) {
    const n = 2 ** z;
    const scale = TILE * n;
    // Web Mercator, in pixels at this zoom (floored, as Leaflet does).
    const cx = Math.floor(((lon + 180) / 360) * scale);
    const cy = Math.floor((0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale);
    const x0 = Math.floor((cx - width / 2) / TILE);
    const x1 = Math.ceil((cx + width / 2) / TILE) - 1;
    const y0 = Math.max(0, Math.floor((cy - height / 2) / TILE));
    const y1 = Math.min(n - 1, Math.ceil((cy + height / 2) / TILE) - 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) urls.add(tileUrl(((x % n) + n) % n, y, z));
    }
  }
  return new Promise((resolve) => {
    let left = urls.size;
    if (!left) return resolve();
    const timer = window.setTimeout(resolve, timeoutMs);
    const settle = () => {
      if (--left > 0) return;
      window.clearTimeout(timer);
      resolve();
    };
    for (const url of urls) {
      const img = new Image();
      img.onload = img.onerror = settle;
      img.src = url;
    }
  });
}
