import { useStudio } from '../store/studio';

export function projectConfig() {
  const state=useStudio.getState();
  return {harmonics:state.harmonics,filterMode:state.filterMode,cutoff:state.cutoff,highCutoff:state.highCutoff,phaseScramble:state.phaseScramble,rolloff:state.rolloff,phaseShift:state.phaseShift,timeShift:state.timeShift,quantization:state.quantization,noiseLevel:state.noiseLevel,windowType:state.windowType,order:state.order,muted:state.muted,gains:state.gains,showCircles:state.showCircles,showOriginal:state.showOriginal,speed:state.speed,logScale:state.logScale,spectrumView:state.spectrumView};
}
