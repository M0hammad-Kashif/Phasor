import { useRef, useState } from 'react';
import { Braces, FileImage, FileUp, LoaderCircle, Sparkles, Type } from 'lucide-react';
import { extractImage, extractParametric, extractSvg, extractText } from '../api/extract';
import type { Point } from '../math/fourier';
import { useStudio } from '../store/studio';

type Mode = 'svg' | 'image' | 'parametric' | 'text';
export function ExtractorTools() {
  const [mode, setMode] = useState<Mode>('parametric');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [xExpression, setXExpression] = useState('160 * cos(t)');
  const [yExpression, setYExpression] = useState('110 * sin(t)');
  const [text, setText] = useState('EPI');
  const [lowThreshold, setLowThreshold] = useState(70), [highThreshold, setHighThreshold] = useState(160);
  const fileRef = useRef<HTMLInputElement>(null);
  const setPoints = useStudio(s => s.setPoints);
  const deliver = (points: Point[]) => {
    if (points.length < 3) throw new Error('The extractor returned too few points.');
    const xs=points.map(p=>p.x), ys=points.map(p=>p.y);
    const cx=(Math.min(...xs)+Math.max(...xs))/2, cy=(Math.min(...ys)+Math.max(...ys))/2;
    const scale=340/Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys),1);
    setPoints(points.map(p=>({x:(p.x-cx)*scale,y:(p.y-cy)*scale})));
    useStudio.getState().setPlaying(true);
    setError(''); setOpen(false);
  };
  const withBusy = async (operation:()=>Promise<Point[]>) => {
    setBusy(true); setError('');
    try { deliver(await operation()); } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not extract that shape.'); }
    finally { setBusy(false); }
  };
  const onFile = async (file?: File) => {
    if (!file) return;
    const allowed = mode === 'svg' ? file.name.toLowerCase().endsWith('.svg') : file.type.startsWith('image/');
    if (!allowed) { setError(mode === 'svg' ? 'Choose an SVG file.' : 'Choose a PNG, JPEG, or WebP image.'); return; }
    if (file.size > 5 * 1024 * 1024) { setError('Files are limited to 5 MB.'); return; }
    await withBusy(async()=>{
      if(mode==='svg') return (await extractSvg(await file.text())).points;
      return (await extractImage(file,lowThreshold,highThreshold)).points;
    });
  };
  const generate = () => withBusy(async()=> (mode==='text' ? await extractText(text) : await extractParametric(xExpression,yExpression)).points);
  return <div className={`extractor-card ${open?'expanded':''}`}>
    <div className="extractor-head"><div><span className="extractor-icon"><FileUp size={14}/></span><span><b>Import a shape</b><small>SVG · IMAGE · FUNCTION · TEXT</small></span></div><button onClick={()=>{setOpen(!open);setError('')}} aria-expanded={open}>{open?'CLOSE':'OPEN'} <span>{open?'−':'＋'}</span></button></div>
    {open&&<><div className="extractor-tabs">{(['svg','image','parametric','text'] as const).map(item=><button key={item} className={mode===item?'selected':''} onClick={()=>{setMode(item);setError('')}}>{item==='svg'?<FileImage size={12}/>:item==='image'?<FileImage size={12}/>:item==='text'?<Type size={12}/>:<Braces size={12}/>} {item==='parametric'?'FUNCTION':item.toUpperCase()}</button>)}</div>
      {mode==='text'?<div className="param-form text-form"><label>TEXT<input value={text} onChange={e=>setText(e.target.value)} aria-label="Text to convert" maxLength={24}/></label><small>Rendered as a vector-like silhouette, up to 24 characters.</small><button className="extract-submit" disabled={busy} onClick={generate}>{busy?<LoaderCircle className="spin" size={13}/>:<Sparkles size={13}/>} TRACE TEXT</button></div>:mode==='parametric'?<div className="param-form"><label>x(t)<input value={xExpression} onChange={e=>setXExpression(e.target.value)} aria-label="x of t expression" spellCheck={false}/></label><label>y(t)<input value={yExpression} onChange={e=>setYExpression(e.target.value)} aria-label="y of t expression" spellCheck={false}/></label><small>Safe math only: sin, cos, sqrt, exp, pi and arithmetic.</small><button className="extract-submit" disabled={busy} onClick={generate}>{busy?<LoaderCircle className="spin" size={13}/>:<Sparkles size={13}/>} GENERATE CURVE</button></div>:<div className="file-drop" onClick={()=>fileRef.current?.click()}><input ref={fileRef} type="file" accept={mode==='svg'?'.svg,image/svg+xml':'image/png,image/jpeg,image/webp'} hidden onChange={e=>{void onFile(e.target.files?.[0]);e.currentTarget.value=''}}/><FileImage size={18}/><span><b>{mode==='svg'?'Choose an SVG file':'Choose a raster image'}</b><small>{mode==='svg'?'Paths and basic shapes · 5 MB max':'PNG, JPEG, WebP · 5 MB max'}</small></span><span className="browse-file">BROWSE</span></div>}{mode==='image'&&<div className="canny-controls"><label>EDGE LOW <b>{lowThreshold}</b><input type="range" min="0" max={highThreshold-1} value={lowThreshold} onChange={e=>setLowThreshold(+e.target.value)}/></label><label>EDGE HIGH <b>{highThreshold}</b><input type="range" min={lowThreshold+1} max="255" value={highThreshold} onChange={e=>setHighThreshold(+e.target.value)}/></label></div>}
      {error&&<div className="extract-error" role="alert">{error}</div>}
    </>}
  </div>;
}
