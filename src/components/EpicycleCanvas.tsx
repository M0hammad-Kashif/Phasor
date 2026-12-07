import { useEffect, useRef, useState } from 'react';
import { orderCoefficients, type Coefficient, type Point } from '../math/fourier';
import { applySpectrumFilters } from '../math/filters';
import { useStudio } from '../store/studio';

function activeCoefficients(state: ReturnType<typeof useStudio.getState>) {
  const filtered = applySpectrumFilters(state.coefficients, {
    mode: state.filterMode, cutoff: state.cutoff, highCutoff: state.highCutoff,
    phaseScramble: state.phaseScramble, gains: state.gains, rolloff: state.rolloff,
    phaseShift: state.phaseShift, timeShift: state.timeShift, quantization: state.quantization,
  }).filter(coefficient => !state.muted.includes(coefficient.k) && coefficient.amp > 0);
  return orderCoefficients(filtered, state.order).slice(0, Math.max(1, Math.min(state.harmonics, filtered.length)));
}

export function EpicycleCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef({ drawing: false, points: [] as Point[], t: 0, last: 0, trail: [] as Point[] });
  const studioRef = useRef(useStudio.getState());
  const activeRef = useRef<Coefficient[]>([]);
  const [fps, setFps] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current, overlay = drawRef.current;
    if (!canvas || !overlay) return;
    const ctx = canvas.getContext('2d'), ink = overlay.getContext('2d');
    if (!ctx || !ink) return;
    let raf = 0, frames = 0, fpsUpdatedAt = 0, phaseSentAt = 0;
    let previousPoints = studioRef.current.points;
    const sync = (state: ReturnType<typeof useStudio.getState>) => {
      studioRef.current = state;
      activeRef.current = activeCoefficients(state);
      if (state.points !== previousPoints) {
        previousPoints = state.points;
        animationRef.current.t = 0;
        animationRef.current.last = 0;
        animationRef.current.trail = [];
      }
    };
    sync(studioRef.current);
    const unsubscribe = useStudio.subscribe(sync);
    const seek = (event: Event) => {
      const detail = (event as CustomEvent<number | { step: number }>).detail;
      const count = Math.max(1, studioRef.current.coefficients.length);
      const requested = typeof detail === 'number' ? detail : animationRef.current.t + detail.step * 2 * Math.PI / count;
      animationRef.current.t = ((requested % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      animationRef.current.trail = [];
    };
    window.addEventListener('epispec-seek', seek);
    const resize = () => {
      const rect = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = rect.width * dpr; canvas.height = rect.height * dpr;
      overlay.width = rect.width * dpr; overlay.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ink.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const render = (now: number) => {
      const rect = canvas.getBoundingClientRect(), w = rect.width, h = rect.height;
      const animation = animationRef.current, state = studioRef.current, active = activeRef.current;
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(153,177,200,.045)';
      for (let x = w / 2 % 40; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = h / 2 % 40; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(166,190,212,.12)'; ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
      const centerX = w / 2, centerY = h / 2;
      const scale = Math.min(w / 550, h / 430, 1.15);
      const elapsed = animation.last ? Math.min((now - animation.last) / 1000, .05) : 0;
      animation.last = now;
      if (state.playing && !animation.drawing) animation.t = (animation.t + elapsed * state.speed * Math.PI * 2) % (Math.PI * 2);
      if (now - phaseSentAt >= 100) { phaseSentAt = now; window.dispatchEvent(new CustomEvent('epispec-phase', { detail: animation.t })); }
      let x = centerX, y = centerY;
      active.forEach(coefficient => {
        const radius = coefficient.amp * scale, angle = coefficient.k * animation.t + coefficient.phase;
        if (state.showCircles && radius > 1.2) {
          ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(124, 156, 178, .16)'; ctx.lineWidth = 1; ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(x, y); x += radius * Math.cos(angle); y += radius * Math.sin(angle); ctx.lineTo(x, y);
        ctx.strokeStyle = 'rgba(189, 208, 220, .48)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, 1.7, 0, Math.PI * 2); ctx.fillStyle = '#b7f47b'; ctx.fill();
      });
      const tip = { x, y };
      if (state.playing && !animation.drawing) { animation.trail.push(tip); if (animation.trail.length > 2000) animation.trail.shift(); }
      if (!state.playing && animation.trail.length === 0) animation.trail.push(tip);
      ctx.beginPath(); animation.trail.forEach((point, i) => { if (!i) ctx.moveTo(point.x, point.y); else ctx.lineTo(point.x, point.y); });
      ctx.strokeStyle = '#b8f47b'; ctx.lineWidth = 2.2; ctx.shadowColor = '#b8f47b'; ctx.shadowBlur = 12; ctx.stroke(); ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.arc(tip.x, tip.y, 3.5, 0, Math.PI * 2); ctx.fillStyle = '#e6ffc7'; ctx.fill();
      if (state.showOriginal && state.points.length) {
        ctx.beginPath(); state.points.forEach((point, i) => { const px = centerX + point.x * scale, py = centerY + point.y * scale; if (!i) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
        ctx.closePath(); ctx.setLineDash([4, 7]); ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
      }
      frames++;
      if (!fpsUpdatedAt) fpsUpdatedAt = now;
      if (now - fpsUpdatedAt >= 500) { setFps(Math.round(frames * 1000 / (now - fpsUpdatedAt))); frames = 0; fpsUpdatedAt = now; }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => { cancelAnimationFrame(raf); observer.disconnect(); unsubscribe(); window.removeEventListener('epispec-seek', seek); };
  }, []);

  const pointFromEvent = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const scale = Math.min(rect.width / 550, rect.height / 430, 1.15);
    return { x: (event.clientX - rect.left - rect.width / 2) / scale, y: (event.clientY - rect.top - rect.height / 2) / scale };
  };
  const onDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    animationRef.current.drawing = true; animationRef.current.points = [pointFromEvent(event)]; animationRef.current.trail = [];
    event.currentTarget.setPointerCapture(event.pointerId); useStudio.getState().setPlaying(false);
  };
  const onMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const animation = animationRef.current;
    if (!animation.drawing) return;
    animation.points.push(pointFromEvent(event));
    const context = drawRef.current?.getContext('2d');
    if (context) {
      const rect = event.currentTarget.getBoundingClientRect(); context.clearRect(0, 0, rect.width, rect.height); context.beginPath();
      animation.points.forEach((point, i) => { const scale = Math.min(rect.width / 550, rect.height / 430, 1.15); const x = rect.width / 2 + point.x * scale, y = rect.height / 2 + point.y * scale; if (i) context.lineTo(x, y); else context.moveTo(x, y); });
      context.strokeStyle = '#e3f3d5'; context.lineWidth = 2; context.lineCap = 'round'; context.stroke();
    }
  };
  const onUp = () => {
    const animation = animationRef.current;
    if (!animation.drawing) return;
    animation.drawing = false;
    if (animation.points.length > 12) { useStudio.getState().setPoints(animation.points); animation.trail = []; useStudio.getState().setPlaying(true); }
    animation.points = [];
    const context = drawRef.current?.getContext('2d');
    if (context && drawRef.current) context.clearRect(0, 0, drawRef.current.width, drawRef.current.height);
  };
  return <div className="canvas-wrap" data-tour="canvas"><canvas ref={canvasRef} className="render-canvas"/><canvas ref={drawRef} className="draw-overlay" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} aria-label="Draw a path"/><div className="canvas-hud"><span className="live-dot"/> LIVE RENDER <span className="hud-sep">/</span> {fps} FPS</div><div className="canvas-coordinate">COMPLEX PLANE <span>Re(z) · Im(z)</span></div><div className="draw-hint">✳ &nbsp; Draw on canvas to create your own path</div></div>;
}
