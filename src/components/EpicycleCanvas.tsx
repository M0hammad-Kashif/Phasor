import { useEffect, useRef } from 'react';
import { orderCoefficients, type Point } from '../math/fourier';
import { applySpectrumFilters } from '../math/filters';
import { useStudio } from '../store/studio';

export function EpicycleCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({ drawing: false, points: [] as Point[], t: 0, last: 0, trail: [] as Point[] });
  const playing = useStudio(s => s.playing), points = useStudio(s => s.points);
  const previousShape = useRef(points);
  const coefficients = useStudio(s => s.coefficients), harmonics = useStudio(s => s.harmonics);
  const speed = useStudio(s => s.speed), muted = useStudio(s => s.muted), showCircles = useStudio(s => s.showCircles);
  const filterMode = useStudio(s => s.filterMode), cutoff = useStudio(s => s.cutoff), highCutoff = useStudio(s => s.highCutoff);
  const rolloff=useStudio(s=>s.rolloff),phaseShift=useStudio(s=>s.phaseShift),timeShift=useStudio(s=>s.timeShift),quantization=useStudio(s=>s.quantization);
  const phaseScramble = useStudio(s => s.phaseScramble), gains = useStudio(s => s.gains);
  const showOriginal = useStudio(s => s.showOriginal), order = useStudio(s => s.order);
  const setPoints = useStudio(s => s.setPoints);

  useEffect(() => {
    const canvas = canvasRef.current, overlay = drawRef.current;
    if (!canvas || !overlay) return;
    const ctx = canvas.getContext('2d'), ink = overlay.getContext('2d');
    if (!ctx || !ink) return;
    let raf = 0;
    if (previousShape.current !== points) {
      previousShape.current = points;
      stateRef.current.t = 0; stateRef.current.last = 0; stateRef.current.trail = [];
    }
    const resize = () => {
      const rect = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = rect.width * dpr; canvas.height = rect.height * dpr;
      overlay.width = rect.width * dpr; overlay.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ink.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize(); const observer = new ResizeObserver(resize); observer.observe(canvas);
    const render = (now: number) => {
      const rect = canvas.getBoundingClientRect(), w = rect.width, h = rect.height, s = stateRef.current;
      ctx.clearRect(0, 0, w, h);
      // Low contrast plotting grid
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(153,177,200,.045)';
      for (let x = w / 2 % 40; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = h / 2 % 40; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(166,190,212,.12)'; ctx.beginPath(); ctx.moveTo(w/2, 0); ctx.lineTo(w/2, h); ctx.moveTo(0, h/2); ctx.lineTo(w, h/2); ctx.stroke();
      const centerX = w / 2, centerY = h / 2;
      const scale = Math.min(w / 550, h / 430, 1.15);
      const filtered = applySpectrumFilters(coefficients, { mode: filterMode, cutoff, highCutoff, phaseScramble, gains, rolloff, phaseShift, timeShift, quantization }).filter(c => !muted.includes(c.k) && c.amp > 0);
      const ordered = orderCoefficients(filtered, order);
      const active = ordered.slice(0, Math.max(1, Math.min(harmonics, ordered.length)));
      const elapsed = s.last ? Math.min((now - s.last) / 1000, .05) : 0; s.last = now;
      if (playing && !s.drawing) { s.t = (s.t + elapsed * speed * Math.PI * 2) % (Math.PI * 2); }
      let x = centerX, y = centerY;
      active.forEach(c => {
        const radius = c.amp * scale, angle = c.k * s.t + c.phase;
        if (showCircles && radius > 1.2) {
          ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(124, 156, 178, .16)'; ctx.lineWidth = 1; ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(x, y); x += radius * Math.cos(angle); y += radius * Math.sin(angle); ctx.lineTo(x, y);
        ctx.strokeStyle = 'rgba(189, 208, 220, .48)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, 1.7, 0, Math.PI * 2); ctx.fillStyle = '#b7f47b'; ctx.fill();
      });
      const tip = { x, y };
      if (playing && !s.drawing) { s.trail.push(tip); if (s.trail.length > 2000) s.trail.shift(); }
      if (!playing && s.trail.length === 0) s.trail.push(tip);
      ctx.beginPath(); s.trail.forEach((p, i) => { if (!i) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      ctx.strokeStyle = '#b8f47b'; ctx.lineWidth = 2.2; ctx.shadowColor = '#b8f47b'; ctx.shadowBlur = 12; ctx.stroke(); ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(tip.x, tip.y, 3.5, 0, Math.PI * 2); ctx.fillStyle = '#e6ffc7'; ctx.fill();
      if (showOriginal && points.length) {
        ctx.beginPath(); points.forEach((p, i) => { const px = centerX + p.x * scale, py = centerY + p.y * scale; if (!i) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
        ctx.closePath(); ctx.setLineDash([4, 7]); ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => { cancelAnimationFrame(raf); observer.disconnect(); };
  }, [playing, points, coefficients, harmonics, speed, muted, showCircles, showOriginal, order, filterMode, cutoff, highCutoff, phaseScramble, gains, rolloff, phaseShift, timeShift, quantization]);

  const pointFromEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scale = Math.min(rect.width / 550, rect.height / 430, 1.15);
    return { x: (e.clientX - rect.left - rect.width / 2) / scale, y: (e.clientY - rect.top - rect.height / 2) / scale };
  };
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => { stateRef.current.drawing = true; stateRef.current.points = [pointFromEvent(e)]; stateRef.current.trail = []; e.currentTarget.setPointerCapture(e.pointerId); useStudio.getState().setPlaying(false); };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => { if (!stateRef.current.drawing) return; stateRef.current.points.push(pointFromEvent(e)); const ctx = drawRef.current?.getContext('2d'); if (ctx) { const rect = e.currentTarget.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2); ctx.clearRect(0,0,rect.width,rect.height); ctx.beginPath(); stateRef.current.points.forEach((p,i) => { const sc=Math.min(rect.width/550,rect.height/430,1.15); const x=rect.width/2+p.x*sc,y=rect.height/2+p.y*sc; if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y); }); ctx.strokeStyle='#e3f3d5'; ctx.lineWidth=2; ctx.lineCap='round'; ctx.stroke(); void dpr; } };
  const onUp = () => { const s = stateRef.current; if (!s.drawing) return; s.drawing = false; if (s.points.length > 12) { setPoints(s.points); s.trail = []; useStudio.getState().setPlaying(true); } s.points = []; const ctx = drawRef.current?.getContext('2d'); if (ctx && drawRef.current) ctx.clearRect(0,0,drawRef.current.width,drawRef.current.height); };
  return <div className="canvas-wrap" data-tour="canvas"><canvas ref={canvasRef} className="render-canvas"/><canvas ref={drawRef} className="draw-overlay" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} aria-label="Draw a path"/><div className="canvas-hud"><span className="live-dot"/> LIVE RENDER <span className="hud-sep">/</span> 60 FPS</div><div className="canvas-coordinate">COMPLEX PLANE <span>Re(z) · Im(z)</span></div><div className="draw-hint">✳ &nbsp; Draw on canvas to create your own path</div></div>;
}
