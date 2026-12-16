// How much each signal narrows down who you are, in bits. Each bit halves the
// crowd you could be hiding in. These are rough figures in the range public
// fingerprinting studies report; the real numbers depend on who else visits.
export const PROBES = [
  { key: 'screen', label: 'screen', what: 'size, depth, pixel ratio', bits: 4.8 },
  { key: 'network', label: 'network', what: 'connection type and IP lookup', bits: 6.0 },
  { key: 'canvas', label: 'canvas', what: 'drawing hidden text and shapes', bits: 8.0 },
  { key: 'audio', label: 'audio', what: 'rendering a silent waveform', bits: 3.1 },
  { key: 'webgl', label: 'webgl', what: 'asking the GPU for its name', bits: 6.2 },
  { key: 'fonts', label: 'fonts', what: 'measuring 60+ typefaces', bits: 6.9 },
] as const;

export type ProbeKey = typeof PROBES[number]['key'];

export const TOTAL_BITS = PROBES.reduce((sum, p) => sum + p.bits, 0);

/** log2 of the world's population: enough bits to single out one person. */
export const UNIQUE_BITS = Math.log2(8e9);

/** "1 in N" for a number of bits, in words once it gets large. */
export const formatOneIn = (bits: number) => {
  const n = Math.max(1, 2 ** bits);
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)} billion`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} million`;
  return Math.round(n).toLocaleString('en-US');
};

/** The 7×7 mirrored pattern drawn from the first 28 bits of a fingerprint hash. */
export const glyphCells = (hash: string | null): boolean[] => {
  const bits = hash ? parseInt(hash.slice(0, 7), 16) : 0;
  const out: boolean[] = [];
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
      const col = c < 4 ? c : 6 - c;
      out.push(!!hash && ((bits >> (r * 4 + col)) & 1) === 1);
    }
  }
  return out;
};

/** The short form of the hash shown as "your id": xxxx-xxxx-xxxx. */
export const shortId = (hash: string | null) =>
  hash ? hash.slice(0, 12).match(/.{4}/g)!.join('-') : '';

export const timeAgo = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} second${s === 1 ? '' : 's'} ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  return `${d} days ago`;
};
