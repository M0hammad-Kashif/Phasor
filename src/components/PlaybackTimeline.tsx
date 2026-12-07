import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useStudio } from '../store/studio';

const seek = (detail: number | { step: number }) => window.dispatchEvent(new CustomEvent('epispec-seek', { detail }));

export function PlaybackTimeline() {
  const [phase, setPhase] = useState(0);
  const sampleCount = useStudio(state => state.coefficients.length || 512);
  useEffect(() => {
    const update = (event: Event) => setPhase((event as CustomEvent<number>).detail);
    window.addEventListener('epispec-phase', update);
    return () => window.removeEventListener('epispec-phase', update);
  }, []);
  const degrees = Math.round(phase * 180 / Math.PI) % 360;
  return <div className="transport-track">
    <button className="phase-step" aria-label="Step backward one sample" onClick={() => seek({ step: -1 })}><ChevronLeft size={12}/></button>
    <span className="time-readout">{phase.toFixed(2)}<small>RAD</small></span>
    <input className="timeline" type="range" min="0" max={String(2 * Math.PI)} step={String(2 * Math.PI / sampleCount)} value={phase} aria-label="Playback timeline" onChange={event => seek(Number(event.target.value))}/>
    <span className="time-readout">{degrees}<small>°</small></span>
    <button className="phase-step" aria-label="Step forward one sample" onClick={() => seek({ step: 1 })}><ChevronRight size={12}/></button>
  </div>;
}
