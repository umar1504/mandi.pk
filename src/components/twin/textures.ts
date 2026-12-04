import * as THREE from 'three';

export function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/* ---------- cheap deterministic value-noise (used for terrain & colours) ---------- */
const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function vnoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
export function fbm(x: number, y: number, octaves = 4) {
  let a = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    a += vnoise(x * f, y * f) * amp;
    norm += amp;
    f *= 2;
    amp *= 0.5;
  }
  return a / norm;
}
export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ---------- tileable canvas noise textures ---------- */
function tileLattice(cells: number, random: () => number) {
  const a = new Float32Array(cells * cells);
  for (let i = 0; i < a.length; i++) a[i] = random();
  return a;
}
function tileSample(a: Float32Array, cells: number, x: number, y: number) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const w = (v: number) => ((v % cells) + cells) % cells;
  const v00 = a[w(y0) * cells + w(x0)], v10 = a[w(y0) * cells + w(x0 + 1)];
  const v01 = a[w(y0 + 1) * cells + w(x0)], v11 = a[w(y0 + 1) * cells + w(x0 + 1)];
  return lerp(lerp(v00, v10, sx), lerp(v01, v11, sx), sy);
}
const hexToRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export function makeNoiseTexture(opts: {
  stops: [number, string][];
  repeat: number;
  seed?: number;
  size?: number;
  octaves?: number[];
  speckle?: number;
  srgb?: boolean;
}) {
  const size = opts.size ?? 512;
  const octaves = opts.octaves ?? [4, 8, 16, 32];
  const random = rng(opts.seed ?? 7);
  const lattices = octaves.map((c) => tileLattice(c, random));
  const stops = opts.stops.map(([t, c]) => [t, hexToRgb(c)] as [number, [number, number, number]]);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable for texture generation.');
  const image = ctx.createImageData(size, size);
  const speckle = (opts.speckle ?? 0.05) * 255;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 0, amp = 0.5, norm = 0;
      for (let o = 0; o < octaves.length; o++) {
        const c = octaves[o];
        v += tileSample(lattices[o], c, (x / size) * c, (y / size) * c) * amp;
        norm += amp;
        amp *= 0.62;
      }
      v /= norm;
      v = Math.min(1, Math.max(0, (v - 0.5) * 1.7 + 0.5));
      let i = 0;
      while (i < stops.length - 2 && v > stops[i + 1][0]) i++;
      const [t0, c0] = stops[i];
      const [t1, c1] = stops[i + 1];
      const k = Math.min(1, Math.max(0, (v - t0) / (t1 - t0 || 1)));
      const jitter = (random() - 0.5) * speckle;
      const p = (y * size + x) * 4;
      image.data[p] = Math.min(255, Math.max(0, lerp(c0[0], c1[0], k) + jitter));
      image.data[p + 1] = Math.min(255, Math.max(0, lerp(c0[1], c1[1], k) + jitter));
      image.data[p + 2] = Math.min(255, Math.max(0, lerp(c0[2], c1[2], k) + jitter));
      image.data[p + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(opts.repeat, opts.repeat);
  texture.colorSpace = opts.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}