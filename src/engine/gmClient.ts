import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { loadApiKey, loadSelectedModel } from './storage';
import type { GeminiModelId, ThinkingDepth } from './types';

export const PLAY_MODEL: GeminiModelId = 'gemini-4-hydrogen';
export const MEMORY_MODEL: GeminiModelId = 'gemini-3.1-flash-lite';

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
  model?: GeminiModelId;
  stream: boolean;
  signal?: AbortSignal;
  onStreamText?: (fullText: string) => void;
}

export interface TurnResponse {
  rawText: string;
  usedModel: string;
  primaryModel?: string;
  truncated: boolean;
  usedFallback?: boolean;
  fallbackReason?: string;
}

export function resolveLivePrimaryModel(requestedModel?: GeminiModelId): GeminiModelId {
  if (
    requestedModel === 'gemini-4-hydrogen' ||
    requestedModel === 'gemini-3.1-flash-lite' ||
    requestedModel === 'gemini-4-argon'
  ) {
    return requestedModel;
  }
  const stored = loadSelectedModel();
  if (
    stored === 'gemini-4-hydrogen' ||
    stored === 'gemini-3.1-flash-lite' ||
    stored === 'gemini-4-argon'
  ) {
    return stored;
  }
  return PLAY_MODEL;
}

function getBrowserAiClient(apiKeyOverride?: string): GoogleGenAI {
  const apiKey = (apiKeyOverride !== undefined ? apiKeyOverride : loadApiKey()).trim();
  if (!apiKey) {
    throw new MissingApiKeyError();
  }
  return new GoogleGenAI({ apiKey });
}

function mapThinkingLevel(depth: ThinkingDepth | 'OFF' | string, model: string): ThinkingLevel {
  if (model === MEMORY_MODEL) {
    return ThinkingLevel.MINIMAL;
  }
  const d = String(depth || 'LOW').toUpperCase();
  if (d === 'OFF') return model === 'gemini-4-argon' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL;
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

export function extractErrorCodeOrReason(err: unknown): string {
  const obj =
    err && typeof err === 'object'
      ? (err as {
          status?: unknown;
          statusCode?: unknown;
          code?: unknown;
          message?: unknown;
          error?: { code?: unknown; status?: unknown; message?: unknown };
        })
      : null;
  const rawNum =
    typeof obj?.status === 'number' && Number.isFinite(obj.status)
      ? obj.status
      : typeof obj?.statusCode === 'number' && Number.isFinite(obj.statusCode)
        ? obj.statusCode
        : typeof obj?.code === 'number' && Number.isFinite(obj.code)
          ? obj.code
          : typeof obj?.error?.code === 'number' && Number.isFinite(obj.error.code)
            ? obj.error.code
            : null;
  const numericStatus = rawNum !== null ? String(rawNum) : '';
  const nestedStatus = typeof obj?.error?.status === 'string' ? obj.error.status : '';
  const raw = [
    err instanceof Error ? err.message : String(obj?.message ?? err ?? ''),
    nestedStatus,
    typeof obj?.error?.message === 'string' ? obj.error.message : '',
  ]
    .filter(Boolean)
    .join(' ');
  const httpMatch = raw.match(/\b(400|401|403|404|408|429|500|502|503|504)\b/);
  const statusMatch = raw.match(
    /\b(RESOURCE_EXHAUSTED|UNAVAILABLE|NOT_FOUND|DEADLINE_EXCEEDED|INTERNAL|PERMISSION_DENIED|OVERLOADED|INVALID_ARGUMENT)\b/i
  );
  const codePart = numericStatus || httpMatch?.[1] || '';
  const labelPart = statusMatch?.[1]?.toUpperCase() || '';
  if (codePart && labelPart) return `${codePart} ${labelPart}`;
  if (codePart) return codePart;
  if (labelPart) return labelPart;
  if (/empty stream|empty primary|empty response/i.test(raw)) return 'empty response';
  if (/quota|rate limit/i.test(raw)) return '429 quota';
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned.slice(0, 64) : 'API error';
}

export function formatFallbackToast(
  fallbackReason: string | undefined,
  fallbackModel: string,
  primaryModel?: string
): string {
  const code = (fallbackReason || 'API error').trim();
  if (primaryModel && primaryModel.trim()) {
    return `Primary model ${primaryModel.trim()} error (${code}) — fell back to ${fallbackModel}`;
  }
  return `Primary model error (${code}) — fell back to ${fallbackModel}`;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type PlayErrorKind = 'auth' | 'rate_limit' | 'network' | 'generic';

export interface PlayErrorInfo {
  kind: PlayErrorKind;
  title: string;
  message: string;
}

export function classifyApiError(err: unknown): PlayErrorInfo {
  if (err instanceof MissingApiKeyError) {
    return {
      kind: 'auth',
      title: 'Gemini API Key Required',
      message: err.message,
    };
  }
  const raw = err instanceof Error ? err.message : String(err || 'Unexpected AI error');
  if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED|401|403/i.test(raw)) {
    return {
      kind: 'auth',
      title: 'API Key Rejected (401 / 403)',
      message: 'Your Gemini API key was rejected or lacks access to the selected model. Check or replace it in Settings.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|rate limit|quota/i.test(raw)) {
    return {
      kind: 'rate_limit',
      title: 'Rate Limit Reached (429)',
      message: 'This model hit a temporary quota limit. Wait a moment to retry, or switch to Gemini 3.1 Flash-Lite.',
    };
  }
  if (/503|UNAVAILABLE|high demand|overloaded/i.test(raw)) {
    return {
      kind: 'network',
      title: 'Gemini Service Busy (503)',
      message: 'Gemini is experiencing a brief demand spike. Wait a few seconds and retry your turn.',
    };
  }
  if (/Failed to fetch|NetworkError|TypeError: fetch|offline|network/i.test(raw)) {
    return {
      kind: 'network',
      title: 'Connection Interrupted',
      message: 'Could not reach the Gemini API. Check your internet connection and tap Retry Turn.',
    };
  }
  return {
    kind: 'generic',
    title: 'Turn Could Not Complete',
    message: raw.slice(0, 260),
  };
}

export function formatClientApiError(err: unknown): string {
  return classifyApiError(err).message;
}

async function generateWithFallback(
  ai: GoogleGenAI,
  opts: {
    contents: unknown;
    systemInstruction: string;
    thinkingDepth: ThinkingDepth | 'OFF';
    responseMimeType?: string;
    maxOutputTokens?: number;
    temperature?: number;
    primaryModel?: GeminiModelId;
    fallbackModel?: GeminiModelId;
  }
): Promise<TurnResponse> {
  const primary = resolveLivePrimaryModel(opts.primaryModel);
  const fallback = opts.fallbackModel || (primary === MEMORY_MODEL ? PLAY_MODEL : MEMORY_MODEL);

  const callModel = async (model: string, depth: ThinkingDepth | 'OFF'): Promise<TurnResponse> => {
    const level = mapThinkingLevel(depth, model);
    const config: Record<string, unknown> = {
      systemInstruction: opts.systemInstruction,
      thinkingConfig: { thinkingLevel: level },
    };
    if (opts.responseMimeType) {
      config.responseMimeType = opts.responseMimeType;
    }
    if (typeof opts.maxOutputTokens === 'number') {
      config.maxOutputTokens = opts.maxOutputTokens;
    }
    if (typeof opts.temperature === 'number') {
      config.temperature = opts.temperature;
    }
    const response = await ai.models.generateContent({
      model,
      contents: opts.contents as Parameters<typeof ai.models.generateContent>[0]['contents'],
      config,
    });
    const rawText = (response.text || '').trim();
    const truncated = response.candidates?.[0]?.finishReason === 'MAX_TOKENS';
    return { rawText, usedModel: model, primaryModel: primary, truncated };
  };

  try {
    const res = await callModel(primary, opts.thinkingDepth);
    if (res.rawText) return { ...res, usedFallback: false };
    throw new Error('Empty primary model response');
  } catch (firstErr) {
    if (!isFallbackEligibleError(firstErr) || fallback === primary) {
      throw new Error(formatClientApiError(firstErr));
    }
    const reason = extractErrorCodeOrReason(firstErr);
    console.error('[Solo Engine] Primary model failed — falling back:', {
      primary,
      fallback,
      reason,
      error: firstErr,
    });
    await delay(400);
    try {
      const fbRes = await callModel(fallback, 'LOW');
      if (fbRes.rawText) {
        return { ...fbRes, primaryModel: primary, usedFallback: true, fallbackReason: reason };
      }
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

  const primary = resolveLivePrimaryModel(req.model);
  const fallback: GeminiModelId = primary === MEMORY_MODEL ? PLAY_MODEL : MEMORY_MODEL;

  if (req.stream) {
    const streamFromModel = async (model: string, depth: ThinkingDepth) => {
      let fullText = '';
      let truncated = false;
      const thinkingLevel = mapThinkingLevel(depth, model);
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
      return { rawText: fullText, usedModel: model, primaryModel: primary, truncated };
    };

    try {
      const primaryRes = await streamFromModel(primary, req.thinkingDepth);
      if (primaryRes.rawText.trim()) return { ...primaryRes, usedFallback: false };
      throw new Error('503 UNAVAILABLE empty stream');
    } catch (primaryErr) {
      if (primaryErr instanceof Error && primaryErr.message === 'CANCELLED') {
        throw primaryErr;
      }
      if (req.signal?.aborted) {
        throw new Error('CANCELLED');
      }
      if (isFallbackEligibleError(primaryErr)) {
        const reason = extractErrorCodeOrReason(primaryErr);
        console.error('[Solo Engine] Primary stream model failed — falling back:', {
          primary,
          fallback,
          reason,
          error: primaryErr,
        });
        try {
          const fbRes = await streamFromModel(fallback, 'LOW');
          if (fbRes.rawText.trim()) {
            return { ...fbRes, primaryModel: primary, usedFallback: true, fallbackReason: reason };
          }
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
    thinkingDepth: req.thinkingDepth,
    primaryModel: primary,
    fallbackModel: fallback,
  });
  if (!res.rawText.trim()) {
    throw new Error('Model returned an empty response. Tap Retry Turn.');
  }
  req.onStreamText?.(res.rawText);
  return res;
}

export async function requestCampaignBootstrap(
  systemInstruction: string,
  prompt: string,
  model?: GeminiModelId
): Promise<{
  rawText: string;
  usedModel: string;
  primaryModel?: string;
  usedFallback?: boolean;
  fallbackReason?: string;
}> {
  const ai = getBrowserAiClient();
  const primary = resolveLivePrimaryModel(model);
  const res = await generateWithFallback(ai, {
    contents: prompt,
    systemInstruction,
    thinkingDepth: 'LOW',
    responseMimeType: 'application/json',
    primaryModel: primary,
  });
  if (!res.rawText.trim()) {
    throw new Error('Campaign generator returned empty output.');
  }
  return {
    rawText: res.rawText,
    usedModel: res.usedModel,
    primaryModel: res.primaryModel || primary,
    usedFallback: res.usedFallback,
    fallbackReason: res.fallbackReason,
  };
}

export async function requestWorldAndRulesForge(
  systemInstruction: string,
  prompt: string,
  model?: GeminiModelId
): Promise<{ rawText: string; usedModel: string }> {
  const ai = getBrowserAiClient();
  const res = await generateWithFallback(ai, {
    contents: prompt,
    systemInstruction,
    thinkingDepth: 'OFF',
    responseMimeType: 'application/json',
    maxOutputTokens: 3072,
    temperature: 0.8,
    primaryModel: resolveLivePrimaryModel(model),
  });
  if (!res.rawText.trim()) {
    throw new Error('World Forge returned empty output.');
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
    thinkingDepth: 'LOW',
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
  candidateKey?: string,
  model?: GeminiModelId
): Promise<{ ok: boolean; model?: string; message: string }> {
  try {
    const ai = getBrowserAiClient(candidateKey);
    const primary = resolveLivePrimaryModel(model);
    const res = await generateWithFallback(ai, {
      contents: 'Reply with OK.',
      systemInstruction: 'Respond with the single word OK.',
      thinkingDepth: 'LOW',
      primaryModel: primary,
    });
    if (res.usedFallback) {
      return {
        ok: true,
        model: res.usedModel,
        message: `Fallback active (${res.usedModel}) — primary ${primary} failed: ${res.fallbackReason || 'API error'}`,
      };
    }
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
