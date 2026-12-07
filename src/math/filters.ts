import type { Coefficient } from './fourier';

export type FilterMode = 'off' | 'lowpass' | 'highpass' | 'bandpass' | 'bandstop';

export function applySpectrumFilters(
  coefficients: Coefficient[],
  options: { mode: FilterMode; cutoff: number; highCutoff: number; phaseScramble: boolean; gains: Record<number, number> },
): Coefficient[] {
  const nyquist = Math.max(...coefficients.map(c => Math.abs(c.k)), 1);
  return coefficients.map(c => {
    const frequency = Math.abs(c.k) / nyquist;
    let response = 1;
    if (options.mode === 'lowpass' && frequency > options.cutoff) response = 0;
    if (options.mode === 'highpass' && frequency < options.cutoff) response = 0;
    if (options.mode === 'bandpass' && (frequency < options.cutoff || frequency > options.highCutoff)) response = 0;
    if (options.mode === 'bandstop' && frequency >= options.cutoff && frequency <= options.highCutoff) response = 0;
    const phase = options.phaseScramble ? c.phase + Math.sin((c.k + 23) * 127.1) * Math.PI : c.phase;
    return { ...c, amp: c.amp * response * (options.gains[c.k] ?? 1), phase };
  });
}
