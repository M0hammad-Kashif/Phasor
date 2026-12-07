import { create } from 'zustand';
import type { Point, Coefficient, WindowType } from '../math/fourier';
import { computeFourier } from '../math/fourier';
import { presets } from '../presets';
import type { FilterMode, RolloffType } from '../math/filters';

export type SpectrumView = 'magnitude' | 'phase';
type StudioState = {
  points: Point[]; coefficients: Coefficient[]; presetId: string; presetName: string;
  playing: boolean; speed: number; harmonics: number; muted: number[];
  filterMode: FilterMode; cutoff: number; highCutoff: number; phaseScramble: boolean; gains: Record<number, number>;
  rolloff: RolloffType; phaseShift: number; timeShift: number; quantization: 0 | 4 | 8 | 16;
  noiseLevel: number; windowType: WindowType; spectrumView: SpectrumView; logScale: boolean;
  showCircles: boolean; showOriginal: boolean; order: 'amplitude' | 'frequency' | 'alternating';
  setPreset: (id: string) => void; setPoints: (points: Point[]) => void; setLiveAudioCoefficients: (coefficients: Coefficient[], name?: string) => void; setPlaying: (playing: boolean) => void;
  setSpeed: (speed: number) => void; setHarmonics: (count: number) => void; setFilterMode: (mode: FilterMode) => void;
  setCutoff: (cutoff: number) => void; setHighCutoff: (cutoff: number) => void; setGain: (k: number, gain: number) => void;
  togglePhaseScramble: () => void; setRolloff: (rolloff: RolloffType) => void; setPhaseShift: (shift: number) => void;
  setTimeShift: (shift: number) => void; setQuantization: (bits: 0 | 4 | 8 | 16) => void;
  setNoiseLevel: (level: number) => void; setWindowType: (type: WindowType) => void;
  setSpectrumView: (view: SpectrumView) => void; setLogScale: (enabled: boolean) => void;
  toggleMute: (k: number) => void; toggleCircles: () => void; toggleOriginal: () => void;
  setOrder: (order: 'amplitude' | 'frequency' | 'alternating') => void; reset: () => void;
};
const first = presets[0];
const defaultFilters = { filterMode: 'off' as FilterMode, cutoff: 0.24, highCutoff: 0.6, phaseScramble: false, gains: {} as Record<number, number>, rolloff: 'ideal' as RolloffType, phaseShift: 0, timeShift: 0, quantization: 0 as 0 | 4 | 8 | 16, noiseLevel: 0, windowType: 'rectangular' as WindowType, spectrumView: 'magnitude' as SpectrumView, logScale: false };
const clearStudioFilters = () => ({ ...defaultFilters, muted: [] as number[] });
function buildCoefficients(points: Point[], windowType: WindowType, noiseLevel: number) {
  if (!noiseLevel) return computeFourier(points, windowType);
  const xs = points.map(p=>p.x), ys = points.map(p=>p.y);
  const scale = Math.max(Math.max(...xs)-Math.min(...xs), Math.max(...ys)-Math.min(...ys), 1) * noiseLevel;
  const random = (seed: number) => { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
  const noisy = points.map((p,i) => {
    let gx=0,gy=0; for(let j=0;j<6;j++){gx+=random(i*13+j+1);gy+=random(i*17+j+101);}
    return { x:p.x + gx/Math.sqrt(2)*scale, y:p.y + gy/Math.sqrt(2)*scale };
  });
  return computeFourier(noisy, windowType);
}

export const useStudio = create<StudioState>((set, get) => ({
  points: first.points, coefficients: computeFourier(first.points), presetId: first.id, presetName: first.name,
  playing: true, speed: 0.1, harmonics: 96, ...clearStudioFilters(), showCircles: true, showOriginal: false, order: 'amplitude',
  setPreset: id => { const p = presets.find(item => item.id === id); if (p) set({ presetId: p.id, presetName: p.name, points: p.points, coefficients: computeFourier(p.points), harmonics: 96, ...clearStudioFilters() }); },
  setPoints: points => set({ presetId: 'custom', presetName: 'Your drawing', points, coefficients: computeFourier(points), harmonics: 96, ...clearStudioFilters() }),
  setLiveAudioCoefficients: (coefficients, name='Microphone input') => set({ coefficients, presetName: name }),
  setPlaying: playing => set({ playing }), setSpeed: speed => set({ speed }), setHarmonics: harmonics => set({ harmonics }),
  setFilterMode: filterMode => set(s => ({ filterMode, highCutoff: (filterMode === 'bandpass' || filterMode === 'bandstop') ? Math.max(s.cutoff, s.highCutoff) : s.highCutoff })), setCutoff: cutoff => set(s => ({ cutoff, highCutoff: (s.filterMode === 'bandpass' || s.filterMode === 'bandstop') ? Math.max(cutoff, s.highCutoff) : s.highCutoff })), setHighCutoff: highCutoff => set(s => ({ highCutoff: Math.max(s.cutoff, highCutoff) })),
  setGain: (k, gain) => set(s => ({ gains: { ...s.gains, [k]: Math.max(0, Math.min(2, gain)) } })),
  togglePhaseScramble: () => set(s => ({ phaseScramble: !s.phaseScramble })), setRolloff: rolloff => set({ rolloff }),
  setPhaseShift: phaseShift => set({ phaseShift }), setTimeShift: timeShift => set({ timeShift }), setQuantization: quantization => set({ quantization }),
  setNoiseLevel: noiseLevel => set(s => ({ noiseLevel, coefficients: buildCoefficients(s.points, s.windowType, noiseLevel) })),
  setWindowType: windowType => set(s => ({ windowType, coefficients: buildCoefficients(s.points, windowType, s.noiseLevel) })),
  setSpectrumView: spectrumView => set({ spectrumView }), setLogScale: logScale => set({ logScale }),
  toggleMute: k => set(s => ({ muted: s.muted.includes(k) ? s.muted.filter(x => x !== k) : [...s.muted, k] })),
  toggleCircles: () => set(s => ({ showCircles: !s.showCircles })), toggleOriginal: () => set(s => ({ showOriginal: !s.showOriginal })), setOrder: order => set({ order }),
  reset: () => { const state = get(); const preset = presets.find(item => item.id === state.presetId); const points = preset?.points ?? state.points; set({ points, coefficients: computeFourier(points), harmonics: 96, ...clearStudioFilters() }); },
}));
