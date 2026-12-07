import { useEffect } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
const steps=[
  {target:'[data-tour="input"]',label:'01 · INPUT',title:'Start with a shape.',body:'Choose a built-in curve, sketch with the pointer, or import SVG, image, text, and parametric input.'},
  {target:'[data-tour="canvas"]',label:'02 · EPICYCLES',title:'See the Fourier series move.',body:'Each circle is one rotating complex coefficient. Their vector sum draws the curve as the phase advances.'},
  {target:'[data-tour="spectrum"]',label:'03 · FILTER',title:'Sculpt the frequency content.',body:'Mute a frequency or drag the spectrum. Filter controls reshape the same signal in real time.'},
  {target:'[data-tour="math"]',label:'04 · MEASURE',title:'Inspect the reconstruction.',body:'The math drawer reports live series terms, retained energy, RMSE, maximum error, and compression.'},
];
export function RecruiterTour({step,onStep,onClose}:{step:number;onStep:(step:number)=>void;onClose:()=>void}){
  const current=steps[step];
  useEffect(()=>{const target=document.querySelector<HTMLElement>(current.target);target?.scrollIntoView({behavior:'smooth',block:'center'});target?.classList.add('tour-focus');return()=>target?.classList.remove('tour-focus')},[current]);
  return <><div className="tour-scrim"/><section className="tour-card" role="dialog" aria-modal="true" aria-label={`Recruiter tour step ${step+1} of ${steps.length}`}><div className="tour-card-top"><span>{current.label}</span><button aria-label="End tour" onClick={onClose}><X size={14}/></button></div><h2>{current.title}</h2><p>{current.body}</p><div className="tour-controls"><div className="tour-progress">{steps.map((_,i)=><i key={i} className={i===step?'active':''}/>)}</div><div><button className="tour-back" disabled={step===0} onClick={()=>onStep(step-1)}><ArrowLeft size={13}/></button>{step<steps.length-1?<button className="tour-next" onClick={()=>onStep(step+1)}>NEXT <ArrowRight size={13}/></button>:<button className="tour-next" onClick={onClose}>FINISH <span>✓</span></button>}</div></div></section></>;
}
