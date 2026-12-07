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
  setPreset: (id: string) => void; setPoints: (points: Point[]) => void; restoreProject: (points: Point[], title: string, config?: Record<string, unknown>) => void; setLiveAudioCoefficients: (coefficients: Coefficient[], name?: string) => void; setPlaying: (playing: boolean) => void;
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
  restoreProject: (points,title,config={}) => {
    const modes=['off','lowpass','highpass','bandpass','bandstop'];
    const windows=['rectangular','hann','hamming','blackman'];
    const rolloffs=['ideal','gaussian','butterworth'];
    const windowType=windows.includes(String(config.windowType))?String(config.windowType) as WindowType:'rectangular';
    const noiseLevel=typeof config.noiseLevel==='number'?Math.max(0,Math.min(.15,config.noiseLevel)):0;
    const filterMode=modes.includes(String(config.filterMode))?String(config.filterMode) as FilterMode:'off';
    const rolloff=rolloffs.includes(String(config.rolloff))?String(config.rolloff) as RolloffType:'ideal';
    const cutoff=typeof config.cutoff==='number'?Math.max(.02,Math.min(1,config.cutoff)):.24;
    const highCutoff=Math.max(cutoff,typeof config.highCutoff==='number'?Math.max(.02,Math.min(1,config.highCutoff)):.6);
    const muted=Array.isArray(config.muted)?config.muted.filter((k):k is number=>typeof k==='number'&&Number.isFinite(k)).slice(0,512):[];
    const gains=typeof config.gains==='object'&&config.gains!==null?Object.fromEntries(Object.entries(config.gains).slice(0,1024).map(([k,v])=>[Number(k),typeof v==='number'?Math.max(0,Math.min(2,v)):1]).filter(([k])=>Number.isFinite(k))):{};
    const orders=['amplitude','frequency','alternating'];
    const spectrumViews=['magnitude','phase'];
    set({points,presetId:'shared',presetName:title,coefficients:buildCoefficients(points,windowType,noiseLevel),harmonics:typeof config.harmonics==='number'?Math.max(1,Math.min(512,config.harmonics)):96,filterMode,cutoff,highCutoff,phaseScramble:config.phaseScramble===true,gains,muted,rolloff,phaseShift:typeof config.phaseShift==='number'?Math.max(-100*Math.PI,Math.min(100*Math.PI,config.phaseShift)):0,timeShift:typeof config.timeShift==='number'?Math.max(-100*Math.PI,Math.min(100*Math.PI,config.timeShift)):0,quantization:([0,4,8,16].includes(Number(config.quantization))?Number(config.quantization):0) as 0|4|8|16,noiseLevel,windowType,order:orders.includes(String(config.order))?String(config.order) as StudioState['order']:'amplitude',speed:typeof config.speed==='number'?Math.max(.03,Math.min(.4,config.speed)):.1,showCircles:config.showCircles!==false,showOriginal:config.showOriginal===true,logScale:config.logScale===true,spectrumView:spectrumViews.includes(String(config.spectrumView))?String(config.spectrumView) as SpectrumView:'magnitude',playing:true});
  },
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
