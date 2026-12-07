import type { Point } from '../math/fourier';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';
export type ShareConfig = Record<string, unknown>;
export type SharedProject = { slug:string; title:string; tag:string; points:Point[]; config:ShareConfig; created_at:string; likes:number };
export type GalleryItem = Pick<SharedProject,'slug'|'title'|'tag'|'likes'|'created_at'|'points'>;
async function read<T>(response:Response):Promise<T>{const value=await response.json().catch(()=>({}));if(!response.ok)throw new Error(value.detail||`Request failed (${response.status}).`);return value as T;}
export function saveShare(title:string,points:Point[],config:ShareConfig,tag='Art'){return fetch(`${API_BASE}/shares`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title,points,config,tag})}).then(read<SharedProject>);}
export function getShare(slug:string){return fetch(`${API_BASE}/shares/${encodeURIComponent(slug)}`).then(read<SharedProject>);}
export function getGallery(sort='recent',tag=''){const query=new URLSearchParams({sort,limit:'60'});if(tag)query.set('tag',tag);return fetch(`${API_BASE}/gallery?${query}`).then(read<{items:GalleryItem[]}>);}
export function likeShare(slug:string){return fetch(`${API_BASE}/shares/${encodeURIComponent(slug)}/like`,{method:'POST'}).then(read<{likes:number}>);}
