import type { Coefficient } from './fourier';

export type FilterMode = 'off' | 'lowpass' | 'highpass' | 'bandpass' | 'bandstop';
export type RolloffType = 'ideal' | 'gaussian' | 'butterworth';

export function applySpectrumFilters(
  coefficients: Coefficient[],
  options: { mode: FilterMode; cutoff: number; highCutoff: number; phaseScramble: boolean; gains: Record<number, number>; rolloff: RolloffType; phaseShift: number; timeShift: number; quantization: 0 | 4 | 8 | 16 },
): Coefficient[] {
  const nyquist = Math.max(...coefficients.map(c => Math.abs(c.k)), 1);
  const maxAmplitude = Math.max(...coefficients.map(c => c.amp), 1);
  const lowpass = (frequency: number, cutoff: number) => {
    if (options.rolloff === 'ideal') return frequency <= cutoff ? 1 : 0;
    if (options.rolloff === 'gaussian') return Math.exp(-0.5 * (frequency / Math.max(cutoff, 0.001)) ** 2);
    return 1 / Math.sqrt(1 + (frequency / Math.max(cutoff, 0.001)) ** 8);
  };
  return coefficients.map(c => {
    const frequency = Math.abs(c.k) / nyquist;
    const lpLow = lowpass(frequency, options.cutoff);
    const lpHigh = lowpass(frequency, options.highCutoff);
    const hpLow = 1 - lpLow;
    let response = 1;
    if (options.mode === 'lowpass') response = lpLow;
    if (options.mode === 'highpass') response = hpLow;
    if (options.mode === 'bandpass') response = hpLow * lpHigh;
    if (options.mode === 'bandstop') response = 1 - hpLow * lpHigh;
    let phase = c.phase + (options.phaseScramble ? Math.sin((c.k + 23) * 127.1) * Math.PI : 0);
    phase += options.phaseShift + c.k * options.timeShift;
    let amp = c.amp * response * (options.gains[c.k] ?? 1);
    if (options.quantization) {
      const levels = 2 ** options.quantization - 1;
      amp = Math.min(levels, Math.round(amp / maxAmplitude * levels)) / levels * maxAmplitude;
      const wrapped = ((phase + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
      phase = Math.round(wrapped / (2 * Math.PI) * levels) / levels * (2 * Math.PI) - Math.PI;
    }
    const re = amp * Math.cos(phase), im = amp * Math.sin(phase);
    return { ...c, re, im, amp, phase };
  });
}
