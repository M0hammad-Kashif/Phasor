import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioLines, Mic, Music2, Pause, Play, Upload, Volume2 } from 'lucide-react';
import { applySpectrumFilters } from '../math/filters';
import { orderCoefficients, type Coefficient } from '../math/fourier';
import { useStudio } from '../store/studio';
type StudioState = ReturnType<typeof useStudio.getState>;
function makeWave(audio: AudioContext, state: StudioState) {
  const coefficients=applySpectrumFilters(state.coefficients,{mode:state.filterMode,cutoff:state.cutoff,highCutoff:state.highCutoff,phaseScramble:state.phaseScramble,gains:state.gains,rolloff:state.rolloff,phaseShift:state.phaseShift,timeShift:state.timeShift,quantization:state.quantization});
  const visible=orderCoefficients(coefficients,state.order).filter(c=>c.k!==0&&c.amp>0&&!state.muted.includes(c.k)).slice(0,state.harmonics);
  const harmonics=Math.min(64,Math.max(1,...visible.map(c=>Math.abs(c.k))));
  const real=new Float32Array(harmonics+1),imag=new Float32Array(harmonics+1);
  const maxAmplitude=Math.max(...state.coefficients.map(item=>item.amp),1);
  visible.forEach(c=>{const k=Math.abs(c.k);if(k>harmonics)return;const ratio=c.amp/maxAmplitude;real[k]+=ratio*Math.cos(c.phase);imag[k]+=ratio*Math.sin(c.phase)*(c.k<0?1:-1);});
  return audio.createPeriodicWave(real,imag);
}

export function AudioStudio() {
  const [playing, setPlaying] = useState(false), [listening, setListening] = useState(false), [fileName,setFileName]=useState('');
  const [volume, setVolume] = useState(.16), [pitch, setPitch] = useState(110), [micLevel, setMicLevel] = useState(0), [audioError,setAudioError]=useState('');
  const context = useRef<AudioContext|null>(null), oscillator = useRef<OscillatorNode|null>(null), master = useRef<GainNode|null>(null);
  const stream = useRef<MediaStream|null>(null), meterFrame = useRef(0), fileSource=useRef<AudioBufferSourceNode|null>(null), fileGain=useRef<GainNode|null>(null);
  const fileInput=useRef<HTMLInputElement>(null);
  const originalMicState = useRef<{coefficients:Coefficient[];name:string}|null>(null);
  useEffect(()=>{ if(master.current) master.current.gain.setTargetAtTime(volume,master.current.context.currentTime,.03);if(fileGain.current&&context.current)fileGain.current.gain.setTargetAtTime(volume,context.current.currentTime,.03); },[volume]);
  useEffect(()=>{ if(oscillator.current&&context.current) oscillator.current.frequency.setTargetAtTime(pitch,context.current.currentTime,.04); },[pitch]);
  useEffect(()=>{
    let previous=useStudio.getState();
    return useStudio.subscribe(state=>{
      const synthChanged=state.coefficients!==previous.coefficients||state.harmonics!==previous.harmonics||state.filterMode!==previous.filterMode||state.cutoff!==previous.cutoff||state.highCutoff!==previous.highCutoff||state.phaseScramble!==previous.phaseScramble||state.gains!==previous.gains||state.rolloff!==previous.rolloff||state.phaseShift!==previous.phaseShift||state.timeShift!==previous.timeShift||state.quantization!==previous.quantization||state.order!==previous.order||state.muted!==previous.muted;
      previous=state;
      if(synthChanged&&oscillator.current&&context.current)oscillator.current.setPeriodicWave(makeWave(context.current,state));
    });
  },[]);
  const ensureContext = async () => { if(!context.current) context.current=new AudioContext(); if(context.current.state==='suspended') await context.current.resume(); return context.current; };
  const stopSynth = useCallback(() => { if(oscillator.current){try{oscillator.current.stop()}catch{/* already stopped */} oscillator.current.disconnect(); oscillator.current=null;} if(master.current){master.current.disconnect();master.current=null;} setPlaying(false); },[]);
  const playSynth = async () => {
    if(playing){stopSynth();return;}
    try {
      const audio=await ensureContext();
      const wave=makeWave(audio,useStudio.getState()), source=audio.createOscillator(), gain=audio.createGain();
      source.setPeriodicWave(wave);source.frequency.value=pitch;gain.gain.value=volume;source.connect(gain);gain.connect(audio.destination);source.start();
      oscillator.current=source;master.current=gain;setPlaying(true);
    } catch { setPlaying(false);setAudioError('Audio synthesis is unavailable in this browser.'); }
  };
  const restoreLiveShape=useCallback(()=>{const original=originalMicState.current;if(original){useStudio.getState().setLiveAudioCoefficients(original.coefficients,original.name);originalMicState.current=null;}},[]);
  const stopMic = useCallback(() => { if(meterFrame.current)cancelAnimationFrame(meterFrame.current);stream.current?.getTracks().forEach(track=>track.stop());stream.current=null;setListening(false);setMicLevel(0);restoreLiveShape(); },[restoreLiveShape]);
  const stopFile=useCallback(()=>{if(meterFrame.current)cancelAnimationFrame(meterFrame.current);if(fileSource.current){try{fileSource.current.stop()}catch{/* already stopped */}fileSource.current.disconnect();fileSource.current=null;}fileGain.current?.disconnect();fileGain.current=null;setFileName('');setMicLevel(0);restoreLiveShape();},[restoreLiveShape]);
  const startMeter=(analyser:AnalyserNode)=>{const values=new Uint8Array(analyser.fftSize);let last=0;const tick=(now:number)=>{analyser.getByteTimeDomainData(values);if(now-last>100){let energy=0;for(const value of values){const sample=(value-128)/128;energy+=sample*sample;}setMicLevel(Math.min(1,Math.sqrt(energy/values.length)*2.8));useStudio.getState().setLiveAudioCoefficients(makeMicCoefficients(values));last=now;}meterFrame.current=requestAnimationFrame(tick);};meterFrame.current=requestAnimationFrame(tick);};
  const loadAudioFile=async(file?:File)=>{if(!file)return;setAudioError('');if(file.size>10*1024*1024){setAudioError('Audio files are limited to 10 MB.');return;}try{stopMic();stopFile();const audio=await ensureContext(),buffer=await audio.decodeAudioData(await file.arrayBuffer());if(buffer.duration>10)throw new Error('Audio clips are limited to 10 seconds.');const state=useStudio.getState();originalMicState.current={coefficients:state.coefficients,name:state.presetName};const source=audio.createBufferSource(),analyser=audio.createAnalyser(),gain=audio.createGain();analyser.fftSize=512;source.buffer=buffer;source.connect(analyser);analyser.connect(gain);gain.gain.value=volume;gain.connect(audio.destination);source.onended=()=>{if(fileSource.current===source)stopFile()};fileSource.current=source;fileGain.current=gain;setFileName(file.name);source.start();startMeter(analyser);}catch(reason){stopFile();setAudioError(reason instanceof Error?reason.message:'Could not decode this audio file.');}};
  const toggleMic = async () => {
    if(listening){stopMic();return;}
    try {
      stopFile();const input=await navigator.mediaDevices.getUserMedia({audio:true});stream.current=input;
      const state=useStudio.getState();originalMicState.current={coefficients:state.coefficients,name:state.presetName};
      const audio=await ensureContext(), analyser=audio.createAnalyser();analyser.fftSize=512;audio.createMediaStreamSource(input).connect(analyser);
      setListening(true);startMeter(analyser);
    }catch{stopMic();setAudioError('Microphone access is unavailable or was denied.');}
  };
  useEffect(()=>()=>{stopSynth();stopMic();stopFile();void context.current?.close();},[stopSynth,stopMic,stopFile]);
  return <section className="audio-card"><div className="audio-title"><span className="audio-icon"><AudioLines size={14}/></span><div><b>Audio lab</b><small>HEAR THE SPECTRUM</small></div><span className="audio-live"><i/> AUDIO</span></div>
    <div className="audio-row"><button className={`audio-play ${playing?'active':''}`} aria-label={playing?'Stop synth':'Play synth'} onClick={()=>void playSynth()}>{playing?<Pause size={13} fill="currentColor"/>:<Play size={13} fill="currentColor"/>}</button><div className="audio-row-copy"><b>{playing?'Synth playing':'Shape synthesizer'}</b><small>Additive · {pitch} Hz fundamental</small></div><Music2 size={14} className="audio-row-icon"/></div>
    <div className="audio-slider"><span><Music2 size={11}/> PITCH</span><input aria-label="Synth base pitch" type="range" min="55" max="440" step="1" value={pitch} onChange={e=>setPitch(+e.target.value)}/><b>{pitch}Hz</b></div><div className="audio-slider"><span><Volume2 size={11}/> VOLUME</span><input aria-label="Synth volume" type="range" min="0" max="0.35" step="0.01" value={volume} onChange={e=>setVolume(+e.target.value)}/><b>{Math.round(volume/0.35*100)}%</b></div>
    <div className="audio-file-row"><button className="audio-file-button" onClick={()=>fileInput.current?.click()}><Upload size={11}/>{fileName?fileName:'LOAD AUDIO CLIP'}</button><input ref={fileInput} hidden type="file" accept="audio/wav,audio/mpeg,audio/ogg,audio/webm,audio/mp4" onChange={e=>{void loadAudioFile(e.target.files?.[0]);e.currentTarget.value=''}}/><small>WAV · MP3 · OGG · ≤10 SEC</small></div>
    {audioError&&<div className="audio-error" role="alert">{audioError}</div>}<div className="mic-row"><button className={`mic-button ${listening?'active':''}`} onClick={()=>void toggleMic()}><Mic size={12}/>{listening?'STOP MIC':'MIC → SHAPE'}</button><div className="mic-meter">{Array.from({length:18},(_,i)=><i key={i} style={{opacity:micLevel>i/18?.9:.2}}/>)}</div></div>
  </section>;
}

function makeMicCoefficients(values: Uint8Array): Coefficient[] {
  const count=256, lag=74, points=Array.from({length:count},(_,i)=>({x:(values[i*2]-128)/128*160,y:(values[(i*2+lag)%values.length]-128)/128*160}));
  const center=points.reduce((sum,p)=>({x:sum.x+p.x/count,y:sum.y+p.y/count}),{x:0,y:0});
  const result:Coefficient[]=[];
  for(let k=-48;k<=48;k++){let re=0,im=0;for(let n=0;n<count;n++){const x=points[n].x-center.x,y=points[n].y-center.y,a=-2*Math.PI*k*n/count,ca=Math.cos(a),sa=Math.sin(a);re+=(x*ca-y*sa)/count;im+=(x*sa+y*ca)/count;}result.push({k,re,im,amp:Math.hypot(re,im),phase:Math.atan2(im,re)});}
  return result;
}
