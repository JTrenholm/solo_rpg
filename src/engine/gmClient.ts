import type { ThinkingDepth } from './types';

export interface TurnRequest {
  systemInstruction: string;
  messages: Array<{ role: 'user' | 'model'; text: string }>;
  thinkingDepth: ThinkingDepth;
  stream: boolean;
  signal?: AbortSignal;
  onStreamText?: (fullText: string) => void;
}

export interface TurnResponse {
  rawText: string;
  usedModel: string;
  truncated: boolean;
}

const API_BASE = String(import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

function formatStaticHostHint(status: number): string | null {
  if (
    status === 404 &&
    !API_BASE &&
    typeof window !== 'undefined' &&
    window.location.hostname.endsWith('.github.io')
  ) {
    return 'GitHub Pages hosts static files only, so the AI Game Master backend (/api) is not running here. Set the VITE_API_BASE_URL repository variable to a hosted backend URL (or deploy the full server to Cloud Run / Render / Railway).';
  }
  return null;
}

export async function requestGmTurn(req: TurnRequest): Promise<TurnResponse> {
  const response = await fetch(apiUrl('/api/gm/turn'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: req.systemInstruction,
      messages: req.messages,
      thinkingDepth: req.thinkingDepth,
      stream: req.stream,
    }),
    signal: req.signal,
  });

  if (!response.ok) {
    const staticHint = formatStaticHostHint(response.status);
    if (staticHint) throw new Error(staticHint);
    let errMsg = `Server error (${response.status})`;
    try {
      const data = await response.json();
      if (data?.error) errMsg = data.error;
    } catch {
      // ignore json parse failure
    }
    throw new Error(errMsg);
  }

  const ct = (response.headers.get('content-type') || '').toLowerCase();
  if (req.stream && response.body && ct.includes('text/event-stream')) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';
    let usedModel = 'gemini-4-hydrogen';
    let truncated = false;

    while (true) {
      if (req.signal?.aborted) {
        try {
          await reader.cancel();
        } catch {
          // ignore
        }
        throw new Error('CANCELLED');
      }
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload) continue;
        let evt: {
          type?: string;
          text?: string;
          usedModel?: string;
          truncated?: boolean;
          error?: string;
        } | null = null;
        try {
          evt = JSON.parse(payload);
        } catch {
          evt = null;
        }
        if (!evt) continue;
        if (evt.type === 'error') {
          throw new Error(evt.error || 'AI stream error');
        }
        if (evt.type === 'chunk' && evt.text) {
          fullText += evt.text;
          req.onStreamText?.(fullText);
        }
        if (evt.type === 'done') {
          if (evt.usedModel) usedModel = evt.usedModel;
          if (evt.truncated) truncated = true;
        }
      }
    }

    if (!fullText.trim()) {
      throw new Error('Model returned an empty response. Tap Retry Turn.');
    }
    return { rawText: fullText, usedModel, truncated };
  }

  const data = (await response.json()) as TurnResponse & { error?: string };
  if (data.error) throw new Error(data.error);
  if (!data.rawText?.trim()) throw new Error('Model returned an empty response.');
  req.onStreamText?.(data.rawText);
  return data;
}

export async function requestCampaignBootstrap(
  systemInstruction: string,
  prompt: string
): Promise<{ rawText: string; usedModel: string }> {
  const response = await fetch(apiUrl('/api/gm/bootstrap'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ systemInstruction, prompt }),
  });
  if (!response.ok) {
    const staticHint = formatStaticHostHint(response.status);
    if (staticHint) throw new Error(staticHint);
  }
  const data = (await response.json().catch(() => ({}))) as { rawText?: string; usedModel?: string; error?: string };
  if (!response.ok || data.error || !data.rawText) {
    throw new Error(data.error || `Bootstrap failed (${response.status})`);
  }
  return { rawText: data.rawText, usedModel: data.usedModel || 'gemini-4-hydrogen' };
}

export async function requestChronicleCompress(
  systemInstruction: string,
  prompt: string
): Promise<{ rawText: string; usedModel: string }> {
  const response = await fetch(apiUrl('/api/gm/compress'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ systemInstruction, prompt }),
  });
  if (!response.ok) {
    const staticHint = formatStaticHostHint(response.status);
    if (staticHint) throw new Error(staticHint);
  }
  const data = (await response.json().catch(() => ({}))) as { rawText?: string; usedModel?: string; error?: string };
  if (!response.ok || data.error || !data.rawText) {
    throw new Error(data.error || `Compression failed (${response.status})`);
  }
  return { rawText: data.rawText, usedModel: data.usedModel || 'gemini-3.1-flash-lite' };
}
