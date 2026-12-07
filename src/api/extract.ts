import type { Point } from '../math/fourier';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';
type ExtractResponse = { source: string; count: number; points: Point[] };

async function parseResponse(response: Response): Promise<ExtractResponse> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof body.detail === 'string' ? body.detail : `Extraction failed (${response.status}).`);
  return body as ExtractResponse;
}

export async function extractSvg(svg: string): Promise<ExtractResponse> {
  return parseResponse(await fetch(`${API_BASE}/extract/svg`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ svg }) }));
}
export async function extractImage(file: File, lowThreshold = 70, highThreshold = 160): Promise<ExtractResponse> {
  const form = new FormData(); form.append('file', file);
  const query = new URLSearchParams({ low_threshold: String(lowThreshold), high_threshold: String(highThreshold) });
  return parseResponse(await fetch(`${API_BASE}/extract/image?${query}`, { method: 'POST', body: form }));
}
export async function extractParametric(xExpression: string, yExpression: string): Promise<ExtractResponse> {
  return parseResponse(await fetch(`${API_BASE}/extract/parametric`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ x_expression: xExpression, y_expression: yExpression, samples: 512 }) }));
}

export async function extractText(text: string): Promise<ExtractResponse> {
  return parseResponse(await fetch(`${API_BASE}/extract/text`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) }));
}
