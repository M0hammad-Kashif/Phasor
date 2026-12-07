import { useMemo, useRef } from 'react';
import type { PointerEvent } from 'react';
import { useStudio } from '../store/studio';
import { applySpectrumFilters } from '../math/filters';
import { orderCoefficients } from '../math/fourier';

export function Spectrum() {
  const coefficients = useStudio(s => s.coefficients), muted = useStudio(s => s.muted), harmonics = useStudio(s => s.harmonics);
  const gains = useStudio(s => s.gains), toggleMute = useStudio(s => s.toggleMute), setGain = useStudio(s => s.setGain);
  const filterMode=useStudio(s=>s.filterMode),cutoff=useStudio(s=>s.cutoff),highCutoff=useStudio(s=>s.highCutoff),phaseScramble=useStudio(s=>s.phaseScramble),order=useStudio(s=>s.order);
  const pointer = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const data = useMemo(() => [...coefficients].sort((a,b) => a.k-b.k).filter(c => Math.abs(c.k) < 70), [coefficients]);
  const max = Math.max(...data.map(c => c.amp * (gains[c.k] ?? 1)), 1);
  const total = coefficients.reduce((sum,c) => sum + c.amp*c.amp, 0) || 1;
  const active = orderCoefficients(applySpectrumFilters(coefficients,{mode:filterMode,cutoff,highCutoff,phaseScramble,gains}),order).filter(c=>c.amp>0&&!muted.includes(c.k)).slice(0,harmonics);
  const retained = active.reduce((sum,c)=>sum+c.amp*c.amp,0)/total*100;

  const sculptAt = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const position = Math.max(0, Math.min(0.999, (event.clientX - rect.left) / rect.width));
    const index = Math.round(position * (data.length - 1));
    const gain = Math.max(0, Math.min(2, 2 * (1 - (event.clientY - rect.top) / rect.height)));
    if (data[index]) setGain(data[index].k, gain);
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = pointer.current;
    if (!current || current.id !== event.pointerId) return;
    if (!current.moved && Math.hypot(event.clientX - current.x, event.clientY - current.y) > 4) current.moved = true;
    if (current.moved) sculptAt(event);
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const current = pointer.current;
    if (current?.id === event.pointerId) suppressClick.current = current.moved;
    pointer.current = null;
  };

  return <section className="spectrum-panel" id="spectrum">
    <div className="section-heading"><div><div className="eyebrow">FREQUENCY DOMAIN</div><h2>Magnitude spectrum</h2></div><div className="spectrum-legend"><i/> Active <span className="legend-dim"/> Muted</div></div>
    <div className="chart"><div className="chart-y"><span>1.0</span><span>0.5</span><span>0</span></div><div className="chart-plot"><div className="chart-grid"><i/><i/><i/></div><div className="bars" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>{data.map(c => <button key={c.k} aria-label={`Toggle frequency ${c.k}`} title={`k = ${c.k} · amplitude ${c.amp.toFixed(2)} · click to mute, drag to sculpt`} onClick={event => { if (suppressClick.current) { suppressClick.current = false; event.preventDefault(); return; } toggleMute(c.k); }} className={`bar ${muted.includes(c.k)?'is-muted':''} ${c.k===0?'dc-bar':''} ${(gains[c.k] ?? 1)!==1?'is-sculpted':''}`} style={{height:`${Math.max((c.amp * (gains[c.k] ?? 1))/max*100,1.3)}%`}}/>)}</div><div className="chart-x"><span>−70</span><span>−35</span><b>FREQUENCY (k)</b><span>35</span><span>70</span></div></div></div>
    <div className="spectrum-foot"><span>CLICK MUTE <span className="foot-divider">│</span> DRAG TO SCULPT</span><span>ENERGY RETAINED <b>{retained.toFixed(1)}%</b></span></div>
  </section>;
}
