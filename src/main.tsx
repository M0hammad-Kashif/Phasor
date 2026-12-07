import React from 'react';
import { createRoot } from 'react-dom/client';
import { SpeedInsights } from '@vercel/speed-insights/react';
import App from './App';
import { useStudio } from './store/studio';
import { projectConfig } from './api/project';
import { ErrorBoundary } from './components/ErrorBoundary';
import type { Point } from './math/fourier';

const shareSlug=window.location.pathname.match(/^\/s\/([A-Za-z0-9_-]+)$/)?.[1];
const draftKey=shareSlug?`phasor-studio-draft-v1-share-${shareSlug}`:'phasor-studio-draft-v1';
const legacyDraftKey=shareSlug?`epispec-studio-draft-v1-share-${shareSlug}`:'epispec-studio-draft-v1';
// Keep existing local drawings when upgrading the app's branding.
try {
  if(!localStorage.getItem(draftKey)){
    const legacyDraft=localStorage.getItem(legacyDraftKey);
    if(legacyDraft)localStorage.setItem(draftKey,legacyDraft);
  }
  const stored=localStorage.getItem(draftKey);
  if(stored){const draft=JSON.parse(stored) as {points?:Point[];title?:string;config?:Record<string,unknown>};if(Array.isArray(draft.points)&&draft.points.length>=3&&draft.points.length<=10_000&&draft.points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)))useStudio.getState().restoreProject(draft.points,draft.title||'Recovered drawing',draft.config);}
}catch{localStorage.removeItem(draftKey);}
let saveTimer=0;
useStudio.subscribe(state=>{
  window.clearTimeout(saveTimer);
  saveTimer=window.setTimeout(()=>{try{localStorage.setItem(draftKey,JSON.stringify({title:state.presetName,points:state.points,config:projectConfig()}));}catch{/* Storage may be full or disabled. */}},250);
});

createRoot(document.getElementById('root')!).render(<React.StrictMode><ErrorBoundary><App /><SpeedInsights /></ErrorBoundary></React.StrictMode>);
