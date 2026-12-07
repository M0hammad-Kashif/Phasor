import { useMemo } from 'react';
import { useStudio } from '../store/studio';
export function Spectrum() {
  const coefficients = useStudio(s => s.coefficients), muted = useStudio(s => s.muted), harmonics = useStudio(s => s.harmonics), toggleMute = useStudio(s => s.toggleMute);
  const data = useMemo(() => [...coefficients].sort((a,b) => a.k-b.k).filter(c => Math.abs(c.k) < 70), [coefficients]);
  const max = Math.max(...data.map(c => c.amp), 1);
  const total = coefficients.reduce((sum,c) => sum + c.amp*c.amp, 0) || 1;
  const retained = coefficients.slice().sort((a,b)=>b.amp-a.amp).slice(0,harmonics).reduce((sum,c)=>sum+c.amp*c.amp,0)/total*100;
  return <section className="spectrum-panel">
    <div className="section-heading"><div><div className="eyebrow">FREQUENCY DOMAIN</div><h2>Magnitude spectrum</h2></div><div className="spectrum-legend"><i/> Active <span className="legend-dim"/> Muted</div></div>
    <div className="chart"><div className="chart-y"><span>1.0</span><span>0.5</span><span>0</span></div><div className="chart-plot"><div className="chart-grid"><i/><i/><i/></div><div className="bars">{data.map(c => <button key={c.k} aria-label={`Toggle frequency ${c.k}`} title={`k = ${c.k} · amplitude ${c.amp.toFixed(2)} · click to mute`} onClick={()=>toggleMute(c.k)} className={`bar ${muted.includes(c.k)?'is-muted':''} ${c.k===0?'dc-bar':''}`} style={{height:`${Math.max(c.amp/max*100,1.3)}%`}}/>)}</div><div className="chart-x"><span>−70</span><span>−35</span><b>FREQUENCY (k)</b><span>35</span><span>70</span></div></div></div>
    <div className="spectrum-foot"><span>− FREQUENCY <span className="foot-divider">│</span> + FREQUENCY</span><span>ENERGY RETAINED <b>{retained.toFixed(1)}%</b></span></div>
  </section>;
}
