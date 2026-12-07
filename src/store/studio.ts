import { create } from 'zustand';
import type { Point, Coefficient } from '../math/fourier';
import { computeFourier } from '../math/fourier';
import { presets } from '../presets';
import type { FilterMode } from '../math/filters';

type StudioState = {
  points: Point[]; coefficients: Coefficient[]; presetId: string; presetName: string;
  playing: boolean; speed: number; harmonics: number; muted: number[];
  filterMode: FilterMode; cutoff: number; highCutoff: number; phaseScramble: boolean; gains: Record<number, number>;
  showCircles: boolean; showOriginal: boolean; order: 'amplitude' | 'frequency' | 'alternating';
  setPreset: (id: string) => void; setPoints: (points: Point[]) => void; setPlaying: (playing: boolean) => void;
  setSpeed: (speed: number) => void; setHarmonics: (count: number) => void; setFilterMode: (mode: FilterMode) => void;
  setCutoff: (cutoff: number) => void; setHighCutoff: (cutoff: number) => void; setGain: (k: number, gain: number) => void;
  togglePhaseScramble: () => void; toggleMute: (k: number) => void; toggleCircles: () => void; toggleOriginal: () => void;
  setOrder: (order: 'amplitude' | 'frequency' | 'alternating') => void; reset: () => void;
};
const first = presets[0];
const defaultFilters = { filterMode: 'off' as FilterMode, cutoff: 0.24, highCutoff: 0.6, phaseScramble: false, gains: {} as Record<number, number> };
const clearStudioFilters = () => ({ ...defaultFilters, muted: [] as number[] });

export const useStudio = create<StudioState>((set, get) => ({
  points: first.points, coefficients: computeFourier(first.points), presetId: first.id, presetName: first.name,
  playing: true, speed: 0.1, harmonics: 96, ...clearStudioFilters(), showCircles: true, showOriginal: false, order: 'amplitude',
  setPreset: id => { const p = presets.find(item => item.id === id); if (p) set({ presetId: p.id, presetName: p.name, points: p.points, coefficients: computeFourier(p.points), harmonics: 96, ...clearStudioFilters() }); },
  setPoints: points => set({ presetId: 'custom', presetName: 'Your drawing', points, coefficients: computeFourier(points), harmonics: 96, ...clearStudioFilters() }),
  setPlaying: playing => set({ playing }), setSpeed: speed => set({ speed }), setHarmonics: harmonics => set({ harmonics }),
  setFilterMode: filterMode => set(s => ({ filterMode, highCutoff: (filterMode === 'bandpass' || filterMode === 'bandstop') ? Math.max(s.cutoff, s.highCutoff) : s.highCutoff })), setCutoff: cutoff => set(s => ({ cutoff, highCutoff: (s.filterMode === 'bandpass' || s.filterMode === 'bandstop') ? Math.max(cutoff, s.highCutoff) : s.highCutoff })), setHighCutoff: highCutoff => set(s => ({ highCutoff: Math.max(s.cutoff, highCutoff) })),
  setGain: (k, gain) => set(s => ({ gains: { ...s.gains, [k]: Math.max(0, Math.min(2, gain)) } })),
  togglePhaseScramble: () => set(s => ({ phaseScramble: !s.phaseScramble })),
  toggleMute: k => set(s => ({ muted: s.muted.includes(k) ? s.muted.filter(x => x !== k) : [...s.muted, k] })),
  toggleCircles: () => set(s => ({ showCircles: !s.showCircles })), toggleOriginal: () => set(s => ({ showOriginal: !s.showOriginal })), setOrder: order => set({ order }),
  reset: () => { const p = presets.find(item => item.id === get().presetId) ?? first; set({ points: p.points, coefficients: computeFourier(p.points), harmonics: 96, ...clearStudioFilters() }); },
}));
