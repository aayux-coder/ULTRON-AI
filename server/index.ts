import './env.ts';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanTextForSpeech } from './validation.ts';
import {
  buildSmartSchedule,
  runDemoChat,
  type ServerTask,
} from './demoEngine.ts';
import {
  generateDailyPlanWithAi,
  parseAiError,
  processUltronChat,
  verifyAiConnection,
  type HistoryTurn,
} from './aiService.ts';
import { createGoogleIntegrationsRouter } from './googleRoutes.ts';
import { requireFirebaseAuth } from './firebaseAuth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3001);
const DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb';
const IS_DEV = process.env.NODE_ENV !== 'production' && !process.argv.includes('--prod');

const ALLOWED_ORIGINS = new Set([
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  `http://localhost:${PORT}`,
  `http://127.0.0.1:${PORT}`,
]);

// Production frontend origin (for example, https://ultron.onrender.com).
// Keep it configurable so staging and production can use separate domains.
const appOrigin = process.env.APP_ORIGIN?.trim().replace(/\/+$/, '');
if (appOrigin) {
  ALLOWED_ORIGINS.add(appOrigin);
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || ALLOWED_ORIGINS.has(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
);
app.use(express.json({ limit: '1mb' }));
app.use(createGoogleIntegrationsRouter(IS_DEV));
const requireAuth = requireFirebaseAuth(IS_DEV);

function getEnvConfig() {
  const groqKey = process.env.GROQ_API_KEY?.trim() || '';
  const tavilyKey = process.env.TAVILY_API_KEY?.trim() || '';
  const groqModel = process.env.GROQ_MODEL?.trim() || '';
  const elevenKey = process.env.ELEVENLABS_API_KEY?.trim() || '';
  const elevenVoiceId = process.env.ELEVENLABS_VOICE_ID?.trim() || '';
  return {
    groqKey,
    tavilyKey,
    groqModel,
    elevenKey,
    elevenVoiceId: elevenVoiceId || DEFAULT_VOICE_ID,
    // The legacy "gemini" keys in the browser health shape are kept so older clients keep working.
    geminiConfigured: groqKey.length > 0,
    tavilyConfigured: tavilyKey.length > 0,
    elevenLabsConfigured: elevenKey.length > 0,
    elevenLabsVoiceIdConfigured: elevenVoiceId.length > 0,
  };
}

function getSafeUpstreamErrorDetail(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw
    .replace(/(?:AIza|AQ\.|gsk_)[A-Za-z0-9_-]+/g, '[REDACTED]')
    .replace(/\s+/g, ' ')
    .slice(0, 700);
}

function buildHealthSummary() {
  const cfg = getEnvConfig();
  return {
    geminiConfigured: cfg.geminiConfigured,
    elevenLabsConfigured: cfg.elevenLabsConfigured,
    elevenLabsVoiceIdConfigured: cfg.elevenLabsVoiceIdConfigured,
    demoMode: !cfg.geminiConfigured,
    serverHealthy: true,
  };
}

// Config-only health endpoint (never exposes secrets or consumes API quota)
app.get('/api/health', (_req, res) => {
  res.json(buildHealthSummary());
});

// Keep /api/status alias for backwards compatibility
app.get('/api/status', (_req, res) => {
  res.json(buildHealthSummary());
});

// Active connection test endpoint (used by "Retry Connection" and Settings verification)
app.post('/api/health/verify', requireAuth, async (_req, res) => {
  const cfg = getEnvConfig();

  let geminiState: 'unconfigured' | 'connected' | 'error' = 'unconfigured';
  let geminiMessage = 'GROQ_API_KEY is not configured. Running in Demo Mode.';

  if (cfg.geminiConfigured) {
    try {
      await verifyAiConnection({ groqApiKey: cfg.groqKey, model: cfg.groqModel });
      geminiState = 'connected';
      geminiMessage = cfg.tavilyConfigured
        ? 'Groq AI and Tavily web search are configured.'
        : 'Groq AI is connected. Add TAVILY_API_KEY to enable live web search.';
    } catch (err) {
      const parsed = parseAiError(err, IS_DEV);
      geminiState = 'error';
      geminiMessage = parsed.userMessage;
    }
  }

  let elevenState: 'unconfigured' | 'connected' | 'error' = 'unconfigured';
  let elevenMessage = 'ELEVENLABS_API_KEY is not configured.';

  if (cfg.elevenLabsConfigured) {
    try {
      const resp = await fetch(
        `https://api.elevenlabs.io/v1/voices/${encodeURIComponent(cfg.elevenVoiceId)}`,
        {
          method: 'GET',
          headers: { 'xi-api-key': cfg.elevenKey },
        },
      );
      if (resp.ok) {
        elevenState = 'connected';
        elevenMessage = 'ElevenLabs API & Voice ID verified.';
      } else {
        elevenState = 'error';
        elevenMessage = formatElevenLabsError(resp.status, IS_DEV);
      }
    } catch {
      elevenState = 'error';
      elevenMessage = IS_DEV
        ? 'Network error reaching ElevenLabs API.'
        : 'ElevenLabs service is temporarily unreachable.';
    }
  }

  res.json({
    ...buildHealthSummary(),
    gemini: { status: geminiState, message: geminiMessage },
    elevenLabs: { status: elevenState, message: elevenMessage },
  });
});

function formatElevenLabsError(status: number, isDev: boolean): string {
  if (!isDev) {
    return 'ElevenLabs voice synthesis is temporarily unavailable.';
  }
  switch (status) {
    case 401:
      return 'ElevenLabs authentication failed (401): ELEVENLABS_API_KEY is invalid or unread.';
    case 403:
      return 'ElevenLabs access denied (403): verify API key permissions.';
    case 404:
      return 'ElevenLabs voice not found (404): verify ELEVENLABS_VOICE_ID.';
    case 429:
      return 'ElevenLabs rate limit or character quota exceeded (429).';
    default:
      return `ElevenLabs TTS request failed with HTTP ${status}.`;
  }
}

app.post('/api/chat', requireAuth, async (req, res) => {
  const cfg = getEnvConfig();
  const body = (req.body || {}) as {
    message?: string;
    history?: HistoryTurn[];
    tasks?: ServerTask[];
    userName?: string;
    todayIso?: string;
    timezone?: string;
    forceSearch?: boolean;
  };

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) {
    res.status(400).json({ error: 'EMPTY_MESSAGE', message: 'Please enter a message or command.' });
    return;
  }

  const tasks = Array.isArray(body.tasks) ? body.tasks : [];
  const history = Array.isArray(body.history) ? body.history : [];
  const userName =
    typeof body.userName === 'string' && body.userName.trim() ? body.userName.trim() : 'Commander';
  const todayIso =
    typeof body.todayIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.todayIso)
      ? body.todayIso
      : new Date().toISOString().slice(0, 10);
  const timezone = typeof body.timezone === 'string' && body.timezone ? body.timezone : 'UTC';

  if (!cfg.geminiConfigured) {
    const demoResult = runDemoChat({ message, tasks, userName, todayIso });
    res.json(demoResult);
    return;
  }

  try {
    const result = await processUltronChat({
      groqApiKey: cfg.groqKey,
      tavilyApiKey: cfg.tavilyKey || undefined,
      model: cfg.groqModel || undefined,
      message,
      history,
      tasks,
      userName,
      todayIso,
      timezone,
      forceSearch: Boolean(body.forceSearch),
    });
    res.json(result);
  } catch (err) {
    const parsed = parseAiError(err, IS_DEV);
    console.error(
      `[ULTRON /api/chat error] status=${parsed.status} code=${parsed.code} detail=${getSafeUpstreamErrorDetail(err)}`,
    );
    res.status(parsed.status).json({
      error: parsed.code,
      status: parsed.status,
      message: parsed.userMessage,
    });
  }
});

app.post('/api/plan', requireAuth, async (req, res) => {
  const cfg = getEnvConfig();
  const body = (req.body || {}) as {
    tasks?: ServerTask[];
    userName?: string;
    todayIso?: string;
    startHour?: number;
  };

  const tasks = Array.isArray(body.tasks) ? body.tasks : [];
  const userName =
    typeof body.userName === 'string' && body.userName.trim() ? body.userName.trim() : 'Commander';
  const todayIso =
    typeof body.todayIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.todayIso)
      ? body.todayIso
      : new Date().toISOString().slice(0, 10);
  const startHour =
    typeof body.startHour === 'number' ? Math.min(20, Math.max(6, body.startHour)) : 9;

  if (!cfg.geminiConfigured) {
    const plan = buildSmartSchedule(tasks, todayIso, startHour);
    res.json({
      date: todayIso,
      generatedAt: new Date().toISOString(),
      ...plan,
      isDemo: true,
    });
    return;
  }

  try {
    const plan = await generateDailyPlanWithAi({
      groqApiKey: cfg.groqKey,
      model: cfg.groqModel || undefined,
      tasks,
      userName,
      todayIso,
      startHour,
    });
    res.json({
      date: todayIso,
      generatedAt: new Date().toISOString(),
      ...plan,
    });
  } catch (err) {
    const parsed = parseAiError(err, IS_DEV);
    console.error(`[ULTRON /api/plan error] status=${parsed.status}`);
    const fallback = buildSmartSchedule(tasks, todayIso, startHour);
    res.json({
      date: todayIso,
      generatedAt: new Date().toISOString(),
      ...fallback,
      isDemo: false,
      fallbackNotice: 'Generated using local scheduling logic while AI planner reconnected.',
    });
  }
});

app.post('/api/speak', requireAuth, async (req, res) => {
  const cfg = getEnvConfig();
  const body = (req.body || {}) as { text?: string };
  const cleaned = cleanTextForSpeech(typeof body.text === 'string' ? body.text : '');

  if (!cleaned) {
    res.status(400).json({ error: 'NO_SPEAKABLE_TEXT', message: 'No speakable text provided.' });
    return;
  }

  if (!cfg.elevenLabsConfigured) {
    res.status(503).json({
      error: 'ELEVENLABS_NOT_CONFIGURED',
      message: 'ELEVENLABS_API_KEY is not configured on the server.',
      cleanedText: cleaned,
    });
    return;
  }

  try {
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(cfg.elevenVoiceId)}?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': cfg.elevenKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: cleaned,
          model_id: 'eleven_flash_v2_5',
          voice_settings: {
            stability: 0.55,
            similarity_boost: 0.78,
            style: 0.2,
            use_speaker_boost: true,
          },
        }),
      },
    );

    const upstreamContentType = response.headers.get('content-type') || '';

    if (!response.ok) {
      const reason = formatElevenLabsError(response.status, IS_DEV);
      console.error(
        `[ULTRON /api/speak] status=${response.status} content-type=${upstreamContentType || 'none'}`,
      );
      res.status(IS_DEV ? response.status : 502).json({
        error: `ELEVENLABS_${response.status}`,
        status: response.status,
        contentType: upstreamContentType || null,
        message: reason,
      });
      return;
    }

    if (!upstreamContentType.toLowerCase().startsWith('audio/')) {
      console.error(
        `[ULTRON /api/speak] status=${response.status} invalid-content-type=${upstreamContentType || 'none'}`,
      );
      res.status(502).json({
        error: 'ELEVENLABS_INVALID_CONTENT_TYPE',
        status: response.status,
        contentType: upstreamContentType || 'unknown',
        message: IS_DEV
          ? `ElevenLabs returned unexpected content-type "${upstreamContentType || 'unknown'}" instead of audio/*.`
          : 'ElevenLabs voice synthesis returned an invalid response.',
      });
      return;
    }

    const audioBuffer = Buffer.from(await response.arrayBuffer());
    if (audioBuffer.byteLength === 0) {
      console.error('[ULTRON /api/speak] status=502 content-type=audio/mpeg bytes=0');
      res.status(502).json({
        error: 'ELEVENLABS_EMPTY_AUDIO',
        status: 502,
        contentType: upstreamContentType,
        message: IS_DEV
          ? 'ElevenLabs returned an empty audio stream (0 bytes).'
          : 'Voice synthesis failed.',
      });
      return;
    }

    console.log(
      `[ULTRON /api/speak] status=200 content-type=audio/mpeg bytes=${audioBuffer.byteLength}`,
    );

    res.status(200);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', String(audioBuffer.byteLength));
    res.setHeader('Cache-Control', 'no-store');
    res.send(audioBuffer);
  } catch (err) {
    console.error(
      '[ULTRON /api/speak network error]',
      err instanceof Error ? err.message : 'Network error',
    );
    res.status(502).json({
      error: 'ELEVENLABS_NETWORK_ERROR',
      message: IS_DEV
        ? 'Network error contacting ElevenLabs API.'
        : 'ElevenLabs voice synthesis is temporarily unavailable.',
    });
  }
});

if (process.env.NODE_ENV === 'production' || process.argv.includes('--prod')) {
  const distDir = path.resolve(__dirname, '../dist');
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  const cfg = getEnvConfig();
  console.log(
    `[ULTRON Server] Listening on port ${PORT} | Gemini: ${
      cfg.geminiConfigured ? 'CONFIGURED' : 'UNCONFIGURED (DEMO)'
    } | ElevenLabs: ${cfg.elevenLabsConfigured ? 'CONFIGURED' : 'UNCONFIGURED'}`,
  );
});
