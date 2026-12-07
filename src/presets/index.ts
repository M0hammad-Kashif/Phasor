import type { Point } from '../math/fourier';

export type Preset = { id: string; name: string; category: string; color: string; points: Point[] };
const sample = (fn: (t: number) => Point, count = 600) => Array.from({ length: count }, (_, i) => fn(i * Math.PI * 2 / count));

const square = Array.from({ length: 600 }, (_, i) => {
  const t = (i / 600) * 4, side = Math.floor(t), f = t - side;
  const corners: Point[] = [{x:-160,y:-160},{x:160,y:-160},{x:160,y:160},{x:-160,y:160},{x:-160,y:-160}];
  return { x: corners[side].x + (corners[side+1].x-corners[side].x)*f, y: corners[side].y + (corners[side+1].y-corners[side].y)*f };
});

export const presets: Preset[] = [
  { id: 'wave', name: 'Sine study', category: 'SIGNAL', color: '#b5f36d', points: sample(t => ({ x: Math.cos(t) * 210, y: Math.sin(t) * 115 + Math.sin(3 * t) * 22 })) },
  { id: 'square', name: 'Square contour', category: 'GIBBS', color: '#ffc86b', points: square },
  { id: 'heart', name: 'Heartline', category: 'SHAPE', color: '#ff758f', points: sample(t => ({ x: 16 * Math.sin(t) ** 3 * 10, y: -(13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t)) * 10 })) },
  { id: 'infinity', name: 'Infinity loop', category: 'SHAPE', color: '#8faeff', points: sample(t => ({ x: 195 * Math.cos(t) / (1 + Math.sin(t) ** 2), y: 195 * Math.sin(t) * Math.cos(t) / (1 + Math.sin(t) ** 2) })) },
  { id: 'flower', name: 'Petal engine', category: 'CURVE', color: '#c4a4ff', points: sample(t => { const r = 150 + 42 * Math.cos(5*t); return { x: r * Math.cos(t), y: r * Math.sin(t) }; }) },
];
