export type Point = { x: number; y: number };
export type Coefficient = { k: number; re: number; im: number; amp: number; phase: number };
export type WindowType = 'rectangular' | 'hann' | 'hamming' | 'blackman';

export function resample(points: Point[], count = 512): Point[] {
  if (points.length < 2) return points;
  const path = points[0].x === points[points.length - 1].x && points[0].y === points[points.length - 1].y
    ? points
    : [...points, points[0]];
  const lengths = [0];
  for (let i = 1; i < path.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
  }
  const total = lengths[lengths.length - 1];
  if (!total) return Array.from({ length: count }, () => ({ ...points[0] }));
  const out: Point[] = [];
  let segment = 1;
  for (let n = 0; n < count; n++) {
    const target = (n / count) * total;
    while (segment < lengths.length - 1 && lengths[segment] < target) segment++;
    const start = lengths[segment - 1], span = lengths[segment] - start;
    const t = span ? (target - start) / span : 0;
    out.push({ x: path[segment - 1].x + (path[segment].x - path[segment - 1].x) * t, y: path[segment - 1].y + (path[segment].y - path[segment - 1].y) * t });
  }
  return out;
}

export function computeFourier(input: Point[], windowType: WindowType = 'rectangular'): Coefficient[] {
  const points = resample(input, 512);
  if (points.length < 2) return [];
  const center = points.reduce((a, p) => ({ x: a.x + p.x / points.length, y: a.y + p.y / points.length }), { x: 0, y: 0 });
  const centered = points.map((p, n) => {
    const angle = 2 * Math.PI * n / points.length;
    const window = windowType === 'hann' ? 0.5 * (1 - Math.cos(angle))
      : windowType === 'hamming' ? 0.54 - 0.46 * Math.cos(angle)
      : windowType === 'blackman' ? 0.42 - 0.5 * Math.cos(angle) + 0.08 * Math.cos(2 * angle) : 1;
    return { x: (p.x - center.x) * window, y: (p.y - center.y) * window };
  });
  const N = centered.length;
  const re = centered.map(point => point.x), im = centered.map(point => point.y);
  fft(re, im);
  const result: Coefficient[] = [];
  for (let j = 0; j < N; j++) {
    const k = j < N / 2 ? j : j - N;
    const real = re[j] / N, imaginary = im[j] / N;
    result.push({ k, re: real, im: imaginary, amp: Math.hypot(real, imaginary), phase: Math.atan2(imaginary, real) });
  }
  return result;
}

/** In-place radix-2 Cooley-Tukey transform. */
function fft(re: number[], im: number[]): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = -2 * Math.PI / size, stepRe = Math.cos(angle), stepIm = Math.sin(angle);
    for (let start = 0; start < n; start += size) {
      let wr = 1, wi = 0;
      for (let offset = 0; offset < size / 2; offset++) {
        const even = start + offset, odd = even + size / 2;
        const tr = wr * re[odd] - wi * im[odd], ti = wr * im[odd] + wi * re[odd];
        re[odd] = re[even] - tr; im[odd] = im[even] - ti;
        re[even] += tr; im[even] += ti;
        [wr, wi] = [wr * stepRe - wi * stepIm, wr * stepIm + wi * stepRe];
      }
    }
  }
}

export function evaluate(coefficients: Coefficient[], t: number, active?: Set<number>): Point {
  let x = 0, y = 0;
  for (const c of coefficients) {
    if (active && !active.has(c.k)) continue;
    const angle = c.k * t + c.phase;
    x += c.amp * Math.cos(angle); y += c.amp * Math.sin(angle);
  }
  return { x, y };
}

export function orderCoefficients(coefficients: Coefficient[], order: 'amplitude' | 'frequency' | 'alternating'): Coefficient[] {
  if (order === 'amplitude') return [...coefficients].sort((a, b) => b.amp - a.amp);
  if (order === 'frequency') return [...coefficients].sort((a, b) => Math.abs(a.k) - Math.abs(b.k) || a.k - b.k);
  const byK = new Map(coefficients.map(c => [c.k, c]));
  const keys = [...byK.keys()].sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
  return keys.map(k => byK.get(k)!);
}
