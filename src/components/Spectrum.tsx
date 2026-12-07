import { useMemo, useRef } from 'react';
import type { PointerEvent } from 'react';
import { useStudio } from '../store/studio';
import { applySpectrumFilters } from '../math/filters';
import { orderCoefficients } from '../math/fourier';

export function Spectrum() {
  const coefficients = useStudio(s => s.coefficients), muted = useStudio(s => s.muted), harmonics = useStudio(s => s.harmonics);
  const gains = useStudio(s => s.gains), toggleMute = useStudio(s => s.toggleMute), setGain = useStudio(s => s.setGain);
  const filterMode=useStudio(s=>s.filterMode),cutoff=useStudio(s=>s.cutoff),highCutoff=useStudio(s=>s.highCutoff),phaseScramble=useStudio(s=>s.phaseScramble),order=useStudio(s=>s.order);
  const rolloff=useStudio(s=>s.rolloff),phaseShift=useStudio(s=>s.phaseShift),timeShift=useStudio(s=>s.timeShift),quantization=useStudio(s=>s.quantization);
  const spectrumView=useStudio(s=>s.spectrumView),setSpectrumView=useStudio(s=>s.setSpectrumView),logScale=useStudio(s=>s.logScale),setLogScale=useStudio(s=>s.setLogScale);
  const pointer = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const data = useMemo(() => [...coefficients].sort((a,b) => a.k-b.k).filter(c => Math.abs(c.k) < 70), [coefficients]);
  const displayCoefficients = applySpectrumFilters(coefficients,{mode:filterMode,cutoff,highCutoff,phaseScramble,gains,rolloff,phaseShift,timeShift,quantization});
  const byK = new Map(displayCoefficients.map(c=>[c.k,c]));
  const max = Math.max(...data.map(c => (byK.get(c.k)?.amp ?? c.amp)), 1);
  const total = coefficients.reduce((sum,c) => sum + c.amp*c.amp, 0) || 1;
  const active = orderCoefficients(displayCoefficients,order).filter(c=>c.amp>0&&!muted.includes(c.k)).slice(0,harmonics);
  const retained = active.reduce((sum,c)=>sum+c.amp*c.amp,0)/total*100;
  const phasePoints = data.map((c,i) => { const coeff=byK.get(c.k)!; return `${data.length>1?i/(data.length-1)*1000:500},${(Math.PI-coeff.phase)/(2*Math.PI)*90}`; }).join(' ');

  const sculptAt = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const position = Math.max(0, Math.min(0.999, (event.clientX - rect.left) / rect.width));
    const index = Math.round(position * (data.length - 1));
    const gain = Math.max(0, Math.min(2, 2 * (1 - (event.clientY - rect.top) / rect.height)));
    if (data[index]) setGain(data[index].k, gain);
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (spectrumView !== 'magnitude') return;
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

  return <section className="spectrum-panel" id="spectrum" data-tour="spectrum">
    <div className="section-heading"><div><div className="eyebrow">FREQUENCY DOMAIN</div><h2>{spectrumView==='magnitude'?'Magnitude spectrum':'Phase spectrum'}</h2></div><div className="spectrum-tools"><div className="chart-tabs"><button className={spectrumView==='magnitude'?'active':''} onClick={()=>setSpectrumView('magnitude')}>MAG</button><button className={spectrumView==='phase'?'active':''} onClick={()=>setSpectrumView('phase')}>PHASE</button></div>{spectrumView==='magnitude'&&<button className={`log-toggle ${logScale?'active':''}`} onClick={()=>setLogScale(!logScale)}>{logScale?'dB':'LIN'}</button>}</div></div>
    <div className="chart"><div className="chart-y">{spectrumView==='phase'?<><span>π</span><span>0</span><span>−π</span></>:logScale?<><span>0 dB</span><span>−30</span><span>−60</span></>:<><span>1.0</span><span>0.5</span><span>0</span></>}</div><div className="chart-plot"><div className="chart-grid"><i/><i/><i/></div>{spectrumView==='phase'?<svg className="phase-plot" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-label="Phase by frequency"><polyline points={phasePoints} fill="none" stroke="#bda1ff" strokeWidth="1.7" vectorEffect="non-scaling-stroke"/></svg>:<div className="bars" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>{data.map(c => {const filtered=byK.get(c.k)!;const magnitude=filtered.amp;const relative=Math.max(magnitude/max,1e-3);const height=logScale?Math.max(0,(Math.max(-60,20*Math.log10(relative))+60)/60*100):Math.max(magnitude/max*100,1.3);return <button key={c.k} aria-label={`Toggle frequency ${c.k}`} title={`k = ${c.k} · amplitude ${magnitude.toFixed(2)} · click to mute, drag to sculpt`} onClick={event => { if (suppressClick.current) { suppressClick.current = false; event.preventDefault(); return; } toggleMute(c.k); }} className={`bar ${muted.includes(c.k)?'is-muted':''} ${c.k===0?'dc-bar':''} ${(gains[c.k] ?? 1)!==1?'is-sculpted':''}`} style={{height:`${height}%`}}/>;})}</div>}<div className="chart-x"><span>−70</span><span>−35</span><b>FREQUENCY (k)</b><span>35</span><span>70</span></div></div></div>
    <div className="spectrum-foot"><span>{spectrumView==='phase'?'PHASE ANGLE':'CLICK MUTE'} <span className="foot-divider">│</span> {spectrumView==='phase'?'RADIANS':'DRAG TO SCULPT'}</span><span>ENERGY VS SOURCE <b>{retained.toFixed(1)}%</b></span></div>
  </section>;
}
