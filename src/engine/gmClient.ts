import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { loadApiKey } from './storage';
import type { ThinkingDepth } from './types';

export const PLAY_MODEL = 'gemini-4-hydrogen';
export const MEMORY_MODEL = 'gemini-3.1-flash-lite';

export class MissingApiKeyError extends Error {
  constructor(message = 'Add your Gemini API key in Settings to play.') {
    super(message);
    this.name = 'MissingApiKeyError';
  }
}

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

function getBrowserAiClient(apiKeyOverride?: string): GoogleGenAI {
  const apiKey = (apiKeyOverride !== undefined ? apiKeyOverride : loadApiKey()).trim();
  if (!apiKey) {
    throw new MissingApiKeyError();
  }
  return new GoogleGenAI({ apiKey });
}

function mapThinkingLevel(depth: ThinkingDepth | string): ThinkingLevel {
  const d = String(depth || 'LOW').toUpperCase();
  if (d === 'HIGH') return ThinkingLevel.HIGH;
  if (d === 'MEDIUM') return ThinkingLevel.MEDIUM;
  return ThinkingLevel.LOW;
}

function normalizeContents(messages: Array<{ role: 'user' | 'model'; text: string }>) {
  const out: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
  for (const m of messages) {
    const role = m.role === 'model' ? 'model' : 'user';
    const text = String(m.text || '').trim();
    if (!text) continue;
    if (out.length && out[out.length - 1].role === role) {
      out[out.length - 1].parts[0].text += `\n\n${text}`;
    } else {
      out.push({ role, parts: [{ text }] });
    }
  }
  return out;
}

function isFallbackEligibleError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err || '');
  return /404|429|500|502|503|504|NOT_FOUND|RESOURCE_EXHAUSTED|UNAVAILABLE|high demand|overloaded|deadline|empty/i.test(
    raw
  );
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function formatClientApiError(err: unknown): string {
  if (err instanceof MissingApiKeyError) return err.message;
  const raw = err instanceof Error ? err.message : String(err || 'Unexpected AI error');
  if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED|401|403/i.test(raw)) {
    return 'Your Gemini API key was rejected (401/403). Double-check or replace it in Settings.';
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return 'Gemini API rate limit reached (429). Wait a few seconds and tap Retry Turn.';
  }
  if (/503|UNAVAILABLE|high demand|overloaded/i.test(raw)) {
    return 'Gemini AI is experiencing a brief demand spike. Wait a moment and try again.';
  }
  if (/Failed to fetch|NetworkError|TypeError: fetch/i.test(raw)) {
    return 'Network error reaching the Gemini API. Check your internet connection and try again.';
  }
  return raw.slice(0, 260);
}

async function generateWithFallback(
  ai: GoogleGenAI,
  opts: {
    contents: unknown;
    systemInstruction: string;
    thinkingLevel: ThinkingLevel;
    responseMimeType?: string;
    primaryModel?: string;
    fallbackModel?: string;
  }
): Promise<TurnResponse> {
  const primary = opts.primaryModel || PLAY_MODEL;
  const fallback = opts.fallbackModel || MEMORY_MODEL;

  const callModel = async (model: string, level: ThinkingLevel): Promise<TurnResponse> => {
    const config: Record<string, unknown> = {
      systemInstruction: opts.systemInstruction,
      thinkingConfig: { thinkingLevel: level },
    };
    if (opts.responseMimeType) {
      config.responseMimeType = opts.responseMimeType;
    }
    const response = await ai.models.generateContent({
      model,
      contents: opts.contents as Parameters<typeof ai.models.generateContent>[0]['contents'],
      config,
    });
    const rawText = (response.text || '').trim();
    const truncated = response.candidates?.[0]?.finishReason === 'MAX_TOKENS';
    return { rawText, usedModel: model, truncated };
  };

  try {
    const res = await callModel(primary, opts.thinkingLevel);
    if (res.rawText) return res;
    throw new Error('Empty primary model response');
  } catch (firstErr) {
    if (!isFallbackEligibleError(firstErr)) {
      throw new Error(formatClientApiError(firstErr));
    }
    await delay(400);
    try {
      const fbLevel = fallback === MEMORY_MODEL ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
      const fbRes = await callModel(fallback, fbLevel);
      if (fbRes.rawText) return fbRes;
    } catch (fbErr) {
      throw new Error(formatClientApiError(fbErr));
    }
    throw new Error(formatClientApiError(firstErr));
  }
}

export async function requestGmTurn(req: TurnRequest): Promise<TurnResponse> {
  const ai = getBrowserAiClient();
  const contents = normalizeContents(req.messages);
  if (contents.length === 0) {
    throw new Error('Messages cannot be empty.');
  }

  const level = mapThinkingLevel(req.thinkingDepth);

  if (req.stream) {
    const streamFromModel = async (model: string, thinkingLevel: ThinkingLevel) => {
      let fullText = '';
      let truncated = false;
      const responseStream = await ai.models.generateContentStream({
        model,
        contents,
        config: {
          systemInstruction: req.systemInstruction,
          thinkingConfig: { thinkingLevel },
        },
      });

      for await (const chunk of responseStream) {
        if (req.signal?.aborted) {
          throw new Error('CANCELLED');
        }
        const txt = chunk.text || '';
        const finishReason = chunk.candidates?.[0]?.finishReason;
        if (finishReason === 'MAX_TOKENS') truncated = true;
        if (txt) {
          fullText += txt;
          req.onStreamText?.(fullText);
        }
      }
      return { rawText: fullText, usedModel: model, truncated };
    };

    try {
      const primaryRes = await streamFromModel(PLAY_MODEL, level);
      if (primaryRes.rawText.trim()) return primaryRes;
      throw new Error('503 UNAVAILABLE empty stream');
    } catch (primaryErr) {
      if (primaryErr instanceof Error && primaryErr.message === 'CANCELLED') {
        throw primaryErr;
      }
      if (req.signal?.aborted) {
        throw new Error('CANCELLED');
      }
      if (isFallbackEligibleError(primaryErr)) {
        try {
          const fbRes = await streamFromModel(MEMORY_MODEL, ThinkingLevel.MINIMAL);
          if (fbRes.rawText.trim()) return fbRes;
        } catch (fbErr) {
          if (fbErr instanceof Error && fbErr.message === 'CANCELLED') throw fbErr;
          throw new Error(formatClientApiError(fbErr));
        }
      }
      throw new Error(formatClientApiError(primaryErr));
    }
  }

  const res = await generateWithFallback(ai, {
    contents,
    systemInstruction: req.systemInstruction,
    thinkingLevel: level,
  });
  if (!res.rawText.trim()) {
    throw new Error('Model returned an empty response. Tap Retry Turn.');
  }
  req.onStreamText?.(res.rawText);
  return res;
}

export async function requestCampaignBootstrap(
  systemInstruction: string,
  prompt: string
): Promise<{ rawText: string; usedModel: string }> {
  const ai = getBrowserAiClient();
  const res = await generateWithFallback(ai, {
    contents: prompt,
    systemInstruction,
    thinkingLevel: ThinkingLevel.LOW,
    responseMimeType: 'application/json',
  });
  if (!res.rawText.trim()) {
    throw new Error('Campaign generator returned empty output.');
  }
  return { rawText: res.rawText, usedModel: res.usedModel };
}

export async function requestChronicleCompress(
  systemInstruction: string,
  prompt: string
): Promise<{ rawText: string; usedModel: string }> {
  const ai = getBrowserAiClient();
  const res = await generateWithFallback(ai, {
    contents: prompt,
    systemInstruction,
    thinkingLevel: ThinkingLevel.MINIMAL,
    responseMimeType: 'application/json',
    primaryModel: MEMORY_MODEL,
    fallbackModel: PLAY_MODEL,
  });
  if (!res.rawText.trim()) {
    throw new Error('Memory compressor returned empty output.');
  }
  return { rawText: res.rawText, usedModel: res.usedModel };
}

export async function testGeminiApiKey(
  candidateKey?: string
): Promise<{ ok: boolean; model?: string; message: string }> {
  try {
    const ai = getBrowserAiClient(candidateKey);
    const res = await generateWithFallback(ai, {
      contents: 'Reply with OK.',
      systemInstruction: 'Respond with the single word OK.',
      thinkingLevel: ThinkingLevel.LOW,
    });
    return {
      ok: true,
      model: res.usedModel,
      message: `Connected · Ready (${res.usedModel})`,
    };
  } catch (err) {
    return {
      ok: false,
      message: formatClientApiError(err),
    };
  }
}
