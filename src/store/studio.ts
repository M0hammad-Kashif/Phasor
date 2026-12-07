import { create } from 'zustand';
import type { Point, Coefficient } from '../math/fourier';
import { computeFourier } from '../math/fourier';
import { presets } from '../presets';

type StudioState = {
  points: Point[]; coefficients: Coefficient[]; presetId: string; presetName: string;
  playing: boolean; speed: number; harmonics: number; lowPass: number; muted: number[];
  showCircles: boolean; showOriginal: boolean; order: 'amplitude' | 'frequency' | 'alternating';
  setPreset: (id: string) => void; setPoints: (points: Point[]) => void; setPlaying: (playing: boolean) => void;
  setSpeed: (speed: number) => void; setHarmonics: (count: number) => void; setLowPass: (cutoff: number) => void;
  toggleMute: (k: number) => void; toggleCircles: () => void; toggleOriginal: () => void;
  setOrder: (order: 'amplitude' | 'frequency' | 'alternating') => void; reset: () => void;
};
const first = presets[0];
export const useStudio = create<StudioState>((set, get) => ({
  points: first.points, coefficients: computeFourier(first.points), presetId: first.id, presetName: first.name,
  playing: true, speed: 0.1, harmonics: 96, lowPass: 1, muted: [], showCircles: true, showOriginal: false, order: 'amplitude',
  setPreset: id => { const p = presets.find(item => item.id === id); if (p) set({ presetId: p.id, presetName: p.name, points: p.points, coefficients: computeFourier(p.points), muted: [], harmonics: 96, lowPass: 1 }); },
  setPoints: points => set({ presetId: 'custom', presetName: 'Your drawing', points, coefficients: computeFourier(points), muted: [], harmonics: 96 }),
  setPlaying: playing => set({ playing }), setSpeed: speed => set({ speed }), setHarmonics: harmonics => set({ harmonics }), setLowPass: lowPass => set({ lowPass }),
  toggleMute: k => set(s => ({ muted: s.muted.includes(k) ? s.muted.filter(x => x !== k) : [...s.muted, k] })),
  toggleCircles: () => set(s => ({ showCircles: !s.showCircles })), toggleOriginal: () => set(s => ({ showOriginal: !s.showOriginal })), setOrder: order => set({ order }),
  reset: () => { const p = presets.find(item => item.id === get().presetId) ?? first; set({ points: p.points, coefficients: computeFourier(p.points), muted: [], harmonics: 96, lowPass: 1 }); },
}));
