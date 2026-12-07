export type Point = { x: number; y: number };
export type Coefficient = { k: number; re: number; im: number; amp: number; phase: number };
export type WindowType = 'rectangular' | 'hann' | 'hamming' | 'blackman';

export function resample(points: Point[], count = 512): Point[] {
  if (points.length < 2) return points;
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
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
    out.push({ x: points[segment - 1].x + (points[segment].x - points[segment - 1].x) * t, y: points[segment - 1].y + (points[segment].y - points[segment - 1].y) * t });
  }
  return out;
}

export function computeFourier(input: Point[], windowType: WindowType = 'rectangular'): Coefficient[] {
  const points = resample(input, 512);
  if (points.length < 2) return [];
  const center = points.reduce((a, p) => ({ x: a.x + p.x / points.length, y: a.y + p.y / points.length }), { x: 0, y: 0 });
  const centered = points.map((p, n) => {
    const angle = 2 * Math.PI * n / Math.max(points.length - 1, 1);
    const window = windowType === 'hann' ? 0.5 * (1 - Math.cos(angle))
      : windowType === 'hamming' ? 0.54 - 0.46 * Math.cos(angle)
      : windowType === 'blackman' ? 0.42 - 0.5 * Math.cos(angle) + 0.08 * Math.cos(2 * angle) : 1;
    return { x: (p.x - center.x) * window, y: (p.y - center.y) * window };
  });
  const N = centered.length;
  const result: Coefficient[] = [];
  for (let j = 0; j < N; j++) {
    const k = j < N / 2 ? j : j - N;
    let re = 0, im = 0;
    for (let n = 0; n < N; n++) {
      const angle = -2 * Math.PI * k * n / N;
      re += (centered[n].x * Math.cos(angle) - centered[n].y * Math.sin(angle)) / N;
      im += (centered[n].x * Math.sin(angle) + centered[n].y * Math.cos(angle)) / N;
    }
    result.push({ k, re, im, amp: Math.hypot(re, im), phase: Math.atan2(im, re) });
  }
  return result;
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
