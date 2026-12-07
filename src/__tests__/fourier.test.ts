import { describe, expect, it } from 'vitest';
import { computeFourier, evaluate, resample, type Point } from '../math/fourier';
import { applySpectrumFilters } from '../math/filters';

const circle = (count=80):Point[]=>Array.from({length:count},(_,i)=>({x:100*Math.cos(2*Math.PI*i/count),y:100*Math.sin(2*Math.PI*i/count)}));

describe('Fourier geometry',()=>{
  it('resamples a polyline to the requested point count',()=>{expect(resample(circle(40),128)).toHaveLength(128)});
  it('closes an open stroke while resampling the final segment',()=>{
    const result=resample([{x:0,y:0},{x:10,y:0},{x:10,y:10}],4);
    expect(result).toHaveLength(4);
    expect(result[3].x).toBeLessThan(10);
  });
  it('reconstructs a smooth contour closely with the full coefficient set',()=>{
    const points=circle(),sampled=resample(points,512),coefficients=computeFourier(points);let error=0;
    for(let i=0;i<64;i++){const actual=sampled[i*8],rebuilt=evaluate(coefficients,2*Math.PI*i/64);error+=Math.hypot(actual.x-rebuilt.x,actual.y-rebuilt.y);}
    expect(error/64).toBeLessThan(2);
  });
  it('satisfies Parseval energy for the centered resampled sequence',()=>{
    const points=resample(circle(),512),mean=points.reduce((s,p)=>({x:s.x+p.x/512,y:s.y+p.y/512}),{x:0,y:0});
    const sourceEnergy=points.reduce((sum,p)=>sum+(p.x-mean.x)**2+(p.y-mean.y)**2,0)/512;
    const coefficients=computeFourier(circle()),spectralEnergy=coefficients.reduce((sum,c)=>sum+c.amp*c.amp,0);
    expect(Math.abs(sourceEnergy-spectralEnergy)).toBeLessThan(.02);
  });
});

describe('spectrum filters',()=>{
  const coefficients=[0,1,2,4].map(k=>({k,re:1,im:0,amp:1,phase:0}));
  const defaults={cutoff:.3,highCutoff:.7,phaseScramble:false,gains:{},rolloff:'ideal' as const,phaseShift:0,timeShift:0,quantization:0 as const};
  it('applies an ideal low-pass cutoff at the selected normalized frequency',()=>{
    const result=applySpectrumFilters(coefficients,{...defaults,mode:'lowpass'});
    expect(result.find(c=>c.k===1)?.amp).toBe(1);expect(result.find(c=>c.k===4)?.amp).toBe(0);
  });
  it('keeps coefficient magnitudes when scrambling phases',()=>{
    const result=applySpectrumFilters(coefficients,{...defaults,mode:'off',phaseScramble:true});
    expect(result.map(c=>c.amp)).toEqual([1,1,1,1]);expect(result.some(c=>Math.abs(c.phase)>0)).toBe(true);
  });
});
