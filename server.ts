import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PLAY_MODEL = 'gemini-4-hydrogen';
const MEMORY_MODEL = 'gemini-3.1-flash-lite';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Server GEMINI_API_KEY is not configured. Check Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function mapThinkingLevel(depth: unknown): ThinkingLevel {
  const d = String(depth || 'LOW').toUpperCase();
  if (d === 'HIGH') return ThinkingLevel.HIGH;
  if (d === 'MEDIUM') return ThinkingLevel.MEDIUM;
  return ThinkingLevel.LOW;
}

interface IncomingMsg {
  role?: string;
  text?: string;
}

function normalizeContents(messages: IncomingMsg[]) {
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

function isTransientApiError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err || '');
  return /429|500|502|503|504|RESOURCE_EXHAUSTED|UNAVAILABLE|high demand|overloaded|deadline|ECONNRESET|ETIMEDOUT/i.test(raw);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || 'Unexpected AI error');
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|not configured/i.test(raw)) {
    return {
      status: 403,
      message: 'Gemini API key issue. Check your key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message: 'Gemini API is temporarily busy (rate limit). Wait a few seconds and tap Retry Turn.',
    };
  }
  if (/503|UNAVAILABLE|high demand|overloaded/i.test(raw)) {
    return {
      status: 503,
      message: 'Gemini AI is experiencing a brief demand spike. Wait a moment and try again.',
    };
  }
  return { status: 500, message: raw.slice(0, 260) };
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
): Promise<{ rawText: string; usedModel: string; truncated: boolean }> {
  const primary = opts.primaryModel || PLAY_MODEL;
  const fallback = opts.fallbackModel || MEMORY_MODEL;

  const callModel = async (model: string, level: ThinkingLevel) => {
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
    if (!isTransientApiError(firstErr) && !(firstErr instanceof Error && firstErr.message.includes('Empty'))) {
      throw firstErr;
    }
    // Brief retry on primary or seamless switch to fallback model
    await delay(500);
    try {
      const fbLevel = fallback === MEMORY_MODEL ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
      const fbRes = await callModel(fallback, fbLevel);
      if (fbRes.rawText) return fbRes;
    } catch {
      // One final retry on primary after brief backoff
      await delay(700);
      const retryRes = await callModel(primary, ThinkingLevel.LOW);
      if (retryRes.rawText) return retryRes;
    }
    throw firstErr;
  }
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.use('/api', (req, res, next) => {
    const allowedOrigin = process.env.ALLOWED_ORIGIN || '*';
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/gm/health', (_req, res) => {
    res.json({
      ok: true,
      configured: Boolean(process.env.GEMINI_API_KEY),
      playModel: PLAY_MODEL,
      memoryModel: MEMORY_MODEL,
    });
  });

  app.post('/api/gm/turn', async (req, res) => {
    try {
      const { systemInstruction, messages, thinkingDepth, stream = true } = req.body || {};
      if (typeof systemInstruction !== 'string' || !Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Invalid turn payload.' });
        return;
      }

      const ai = getAiClient();
      const contents = normalizeContents(messages);
      if (contents.length === 0) {
        res.status(400).json({ error: 'Messages cannot be empty.' });
        return;
      }

      const level = mapThinkingLevel(thinkingDepth);
      const config = {
        systemInstruction,
        thinkingConfig: { thinkingLevel: level },
      };

      if (stream) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders?.();

        let clientClosed = false;
        res.on('close', () => {
          clientClosed = true;
        });

        const streamFromModel = async (model: string, modelConfig: Record<string, unknown>) => {
          let emittedChars = 0;
          let truncated = false;
          const responseStream = await ai.models.generateContentStream({
            model,
            contents,
            config: modelConfig,
          });
          for await (const chunk of responseStream) {
            if (clientClosed || res.writableEnded) break;
            const txt = chunk.text || '';
            const finishReason = chunk.candidates?.[0]?.finishReason;
            if (finishReason === 'MAX_TOKENS') truncated = true;
            if (txt) {
              emittedChars += txt.length;
              res.write(`data: ${JSON.stringify({ type: 'chunk', text: txt })}\n\n`);
            }
          }
          return { emittedChars, truncated };
        };

        let usedModel = PLAY_MODEL;
        try {
          const { emittedChars, truncated } = await streamFromModel(PLAY_MODEL, config);
          if (emittedChars === 0 && !clientClosed && !res.writableEnded) {
            throw new Error('503 UNAVAILABLE empty stream');
          }
          if (!clientClosed && !res.writableEnded) {
            res.write(`data: ${JSON.stringify({ type: 'done', usedModel, truncated })}\n\n`);
            res.end();
          }
        } catch (primaryErr) {
          if (isTransientApiError(primaryErr) && !clientClosed && !res.writableEnded) {
            try {
              usedModel = MEMORY_MODEL;
              const { truncated } = await streamFromModel(MEMORY_MODEL, {
                systemInstruction,
                thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              });
              if (!clientClosed && !res.writableEnded) {
                res.write(`data: ${JSON.stringify({ type: 'done', usedModel, truncated })}\n\n`);
                res.end();
              }
              return;
            } catch (fbErr) {
              const formatted = formatApiError(fbErr);
              if (!clientClosed && !res.writableEnded) {
                res.write(`data: ${JSON.stringify({ type: 'error', error: formatted.message })}\n\n`);
                res.end();
              }
              return;
            }
          }

          const formatted = formatApiError(primaryErr);
          if (!clientClosed && !res.writableEnded) {
            res.write(`data: ${JSON.stringify({ type: 'error', error: formatted.message })}\n\n`);
            res.end();
          }
        }
        return;
      }

      const result = await generateWithFallback(ai, {
        contents,
        systemInstruction,
        thinkingLevel: level,
      });

      if (!result.rawText) {
        res.status(502).json({ error: 'Model returned an empty response.' });
        return;
      }

      res.json(result);
    } catch (err) {
      const formatted = formatApiError(err);
      if (!res.headersSent) {
        res.status(formatted.status).json({ error: formatted.message });
      } else if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ type: 'error', error: formatted.message })}\n\n`);
        res.end();
      }
    }
  });

  app.post('/api/gm/bootstrap', async (req, res) => {
    try {
      const { systemInstruction, prompt } = req.body || {};
      if (typeof systemInstruction !== 'string' || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Invalid bootstrap payload.' });
        return;
      }

      const ai = getAiClient();
      const result = await generateWithFallback(ai, {
        contents: prompt,
        systemInstruction,
        thinkingLevel: ThinkingLevel.LOW,
        responseMimeType: 'application/json',
      });

      if (!result.rawText) {
        res.status(502).json({ error: 'Campaign generator returned empty output.' });
        return;
      }

      res.json({ rawText: result.rawText, usedModel: result.usedModel });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/gm/compress', async (req, res) => {
    try {
      const { systemInstruction, prompt } = req.body || {};
      if (typeof systemInstruction !== 'string' || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Invalid compress payload.' });
        return;
      }

      const ai = getAiClient();
      const result = await generateWithFallback(ai, {
        contents: prompt,
        systemInstruction,
        thinkingLevel: ThinkingLevel.MINIMAL,
        responseMimeType: 'application/json',
        primaryModel: MEMORY_MODEL,
        fallbackModel: PLAY_MODEL,
      });

      if (!result.rawText) {
        res.status(502).json({ error: 'Memory compressor returned empty output.' });
        return;
      }

      res.json({ rawText: result.rawText, usedModel: result.usedModel });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const httpServer = createServer(app);
  const hmrDisabled = process.env.DISABLE_HMR === 'true';

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: hmrDisabled ? false : undefined,
        hmr: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      // Keep Vite CSS/module helpers working while preventing WebSocket connections when HMR is disabled
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Always bind to port 3000 so dev and preview proxies never collide with container PORT=8080
  const PORT = 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Solo Engine server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
