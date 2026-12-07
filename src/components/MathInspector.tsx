import { useEffect, useMemo, useState } from 'react';
import { Activity, ChevronDown, Sigma } from 'lucide-react';
import { applySpectrumFilters } from '../math/filters';
import { evaluate, orderCoefficients, resample } from '../math/fourier';
import { useStudio } from '../store/studio';
import 'katex/dist/katex.min.css';

type KatexApi=typeof import('katex').default;
function formula(api:KatexApi|null,tex:string){return {__html:api?api.renderToString(tex,{throwOnError:false,displayMode:false,output:'html'}):`<span>${tex.replaceAll('&','&amp;').replaceAll('<','&lt;')}</span>`};}
export function MathInspector(){
  const [expanded,setExpanded]=useState(false),[katex,setKatex]=useState<KatexApi|null>(null);
  useEffect(()=>{if(expanded&&!katex)import('katex').then(module=>setKatex(()=>module.default))},[expanded,katex]);
  const points=useStudio(s=>s.points),coefficients=useStudio(s=>s.coefficients),harmonics=useStudio(s=>s.harmonics),muted=useStudio(s=>s.muted),gains=useStudio(s=>s.gains),filterMode=useStudio(s=>s.filterMode),cutoff=useStudio(s=>s.cutoff),highCutoff=useStudio(s=>s.highCutoff),phaseScramble=useStudio(s=>s.phaseScramble),rolloff=useStudio(s=>s.rolloff),phaseShift=useStudio(s=>s.phaseShift),timeShift=useStudio(s=>s.timeShift),quantization=useStudio(s=>s.quantization),order=useStudio(s=>s.order);
  const metrics=useMemo(()=>{
    const effective=orderCoefficients(applySpectrumFilters(coefficients,{mode:filterMode,cutoff,highCutoff,phaseScramble,gains,rolloff,phaseShift,timeShift,quantization}),order).filter(c=>c.amp>0&&!muted.includes(c.k));
    const active=effective.slice(0,harmonics), sorted=coefficients.slice().sort((a,b)=>b.amp-a.amp),total=coefficients.reduce((sum,c)=>sum+c.amp*c.amp,0)||1;
    const source=resample(points,128),center=source.reduce((sum,p)=>({x:sum.x+p.x/source.length,y:sum.y+p.y/source.length}),{x:0,y:0});
    const errors=source.map((point,i)=>{const actual={x:point.x-center.x,y:point.y-center.y},reconstructed=evaluate(active,2*Math.PI*i/source.length);return Math.hypot(actual.x-reconstructed.x,actual.y-reconstructed.y)});
    const energyCurve=sorted.slice(0,128).reduce((acc,c)=>{const energy=acc.energy+c.amp*c.amp;return {energy,curve:[...acc.curve,energy/total*100]}},{energy:0,curve:[] as number[]}).curve;
    const activeEnergy=active.reduce((sum,c)=>sum+c.amp*c.amp,0)/total*100;
    return {active,rmse:Math.sqrt(errors.reduce((sum,value)=>sum+value*value,0)/source.length),maxError:Math.max(...errors),energyCurve,activeEnergy,compression:active.length?points.length/active.length:0};
  },[points,coefficients,harmonics,muted,gains,filterMode,cutoff,highCutoff,phaseScramble,rolloff,phaseShift,timeShift,quantization,order]);
  const terms=metrics.active.slice(0,5).map(c=>`${c.amp.toFixed(1)}e^{i(${c.k}t${c.phase<0?'−':'+'}${Math.abs(c.phase).toFixed(2)})}`).join(' + ');
  const path=metrics.energyCurve.map((y,i)=>`${i/127*100},${100-y}`).join(' ');
  return <details className="math-inspector" data-tour="math" id="math-inspector" onToggle={event=>setExpanded(event.currentTarget.open)}><summary><span className="math-summary-icon"><Sigma size={14}/></span><span><b>Show the math</b><small>COEFFICIENTS · ENERGY · RECONSTRUCTION ERROR</small></span><ChevronDown size={14} className="math-chevron"/></summary>
    <div className="math-inspector-body"><div className="math-intro"><div><div className="eyebrow">LIVE MATHEMATICAL INSPECTOR</div><h3>The drawing, in numbers.</h3></div><div className="math-pill"><Activity size={11}/> {metrics.active.length} ACTIVE TERMS</div></div>
      <div className="math-equation" dangerouslySetInnerHTML={formula(katex,String.raw`z(t)=\sum_{k=-N/2}^{N/2-1} c_k e^{ikt},\quad c_k=\frac{1}{N}\sum_{n=0}^{N-1}z_n e^{-i2\pi kn/N}`)}/>
      <div className="series-label">CURRENT SERIES <span>FIRST {Math.min(5,metrics.active.length)} TERMS</span></div><div className="series-expression" dangerouslySetInnerHTML={formula(katex,terms?`z(t)=${terms}${metrics.active.length>5?'+\\cdots':''}`:'z(t)=0')}/>
      <div className="math-metrics"><div><small>RECONSTRUCTION RMSE</small><b>{metrics.rmse.toFixed(2)}<em> px</em></b></div><div><small>MAX POINT ERROR</small><b>{metrics.maxError.toFixed(2)}<em> px</em></b></div><div><small>ACTIVE ENERGY</small><b>{metrics.activeEnergy.toFixed(1)}<em>%</em></b></div><div><small>COMPRESSION</small><b>{metrics.compression.toFixed(1)}<em>×</em></b></div></div>
      <div className="energy-head"><span>PARSEVAL ENERGY COMPACTION</span><span>HARMONICS <b>→</b> RETAINED ENERGY</span></div><div className="energy-chart"><div className="energy-grid"><i/><i/><i/></div><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points={path} fill="none" stroke="#b7f47b" strokeWidth="1.7" vectorEffect="non-scaling-stroke"/></svg></div><div className="energy-caption"><span>1</span><span>NUMBER OF COEFFICIENTS</span><span>128</span></div>
    </div>
  </details>;
}
