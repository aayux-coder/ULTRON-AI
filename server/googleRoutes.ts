import crypto from 'node:crypto';
import express from 'express';
import { requireFirebaseAuth } from './firebaseAuth.ts';
import { GoogleGenAI, Type } from '@google/genai';
import {
  getStoredTokenMetadata,
  isTokenEncryptionConfigured,
  getValidAccessToken,
  revokeAndDeleteToken,
  saveEncryptedToken,
  type OAuthGoogleService,
} from './googleTokenStore.ts';
import { FALLBACK_GEMINI_MODEL, PRIMARY_GEMINI_MODEL } from './geminiService.ts';

const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
];

interface PendingOAuthSession {
  uid: string;
  service: OAuthGoogleService;
  codeVerifier: string;
  clientOrigin: string;
  createdAt: number;
}

const pendingOAuthStates = new Map<string, PendingOAuthSession>();
const STATE_TTL_MS = 10 * 60 * 1000;

function cleanupExpiredStates(): void {
  const now = Date.now();
  for (const [key, val] of pendingOAuthStates.entries()) {
    if (now - val.createdAt > STATE_TTL_MS) {
      pendingOAuthStates.delete(key);
    }
  }
}

function getGoogleOAuthConfig() {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() || '';
  const redirectUri =
    process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim() ||
    'http://localhost:3001/api/google/oauth/callback';
  const encryptionOk = isTokenEncryptionConfigured();

  const missing: string[] = [];
  if (!clientId) missing.push('GOOGLE_OAUTH_CLIENT_ID');
  if (!clientSecret) missing.push('GOOGLE_OAUTH_CLIENT_SECRET');
  if (!redirectUri) missing.push('GOOGLE_OAUTH_REDIRECT_URI');
  if (!encryptionOk) missing.push('INTEGRATION_TOKEN_ENCRYPTION_KEY');

  return {
    clientId,
    clientSecret,
    redirectUri,
    encryptionOk,
    configured: missing.length === 0,
    missing,
  };
}

function getYouTubeApiKey(): string {
  return process.env.YOUTUBE_API_KEY?.trim() || '';
}

function getMapsApiKey(): string {
  return process.env.GOOGLE_MAPS_API_KEY?.trim() || '';
}

function getGeminiApiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() || '';
}

function sanitizeUid(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9._:-]{6,128}$/.test(trimmed)) return '';
  return trimmed;
}

function getAuthorizedUid(res: express.Response, raw: unknown): string {
  const requestedUid = sanitizeUid(raw);
  const verifiedUid = typeof res.locals.firebaseUid === 'string' ? res.locals.firebaseUid : '';

  if (verifiedUid) {
    return requestedUid === verifiedUid ? verifiedUid : '';
  }

  return res.locals.localAuthBypass === true ? requestedUid : '';
}

function base64UrlEncode(buf: Buffer): string {
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function decodeBase64Url(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64').toString('utf8');
}

function stripUnsafeHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractEmailBodyText(payload: unknown): string {
  const p = payload as {
    mimeType?: string;
    body?: { data?: string };
    parts?: unknown[];
  };
  if (!p) return '';

  if (p.mimeType === 'text/plain' && p.body?.data) {
    return decodeBase64Url(p.body.data).trim();
  }

  if (Array.isArray(p.parts)) {
    for (const part of p.parts) {
      const sub = extractEmailBodyText(part);
      if (sub) return sub;
    }
  }

  if (p.mimeType === 'text/html' && p.body?.data) {
    return stripUnsafeHtmlToText(decodeBase64Url(p.body.data));
  }

  if (p.body?.data) {
    return stripUnsafeHtmlToText(decodeBase64Url(p.body.data));
  }

  return '';
}

function encodeRfc2822Email(params: {
  to: string;
  subject: string;
  body: string;
}): string {
  const cleanTo = params.to.replace(/[\r\n]/g, '').trim();
  const cleanSubject = params.subject.replace(/[\r\n]/g, '').trim();
  const raw = [
    `To: ${cleanTo}`,
    `Subject: ${cleanSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    params.body,
  ].join('\r\n');
  return base64UrlEncode(Buffer.from(raw, 'utf8'));
}

function buildAuthUrlForService(params: {
  uid: string;
  service: OAuthGoogleService;
  clientOrigin: string;
}): { authUrl: string } {
  const cfg = getGoogleOAuthConfig();
  if (!cfg.configured) {
    throw new Error(
      `Google OAuth is not configured on the server. Missing: ${cfg.missing.join(', ')}.`,
    );
  }

  cleanupExpiredStates();
  const state = base64UrlEncode(crypto.randomBytes(24));
  const codeVerifier = base64UrlEncode(crypto.randomBytes(32));
  const codeChallenge = base64UrlEncode(
    crypto.createHash('sha256').update(codeVerifier).digest(),
  );

  pendingOAuthStates.set(state, {
    uid: params.uid,
    service: params.service,
    codeVerifier,
    clientOrigin: params.clientOrigin,
    createdAt: Date.now(),
  });

  const scope =
    params.service === 'calendar' ? CALENDAR_SCOPE : GMAIL_SCOPES.join(' ');

  const search = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: 'code',
    scope,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
  });

  return {
    authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${search.toString()}`,
  };
}

function renderOAuthCallbackPage(params: {
  success: boolean;
  service?: string;
  message: string;
  targetOrigin: string;
}): string {
  const payload = JSON.stringify({
    type: 'ULTRON_GOOGLE_OAUTH_COMPLETE',
    success: params.success,
    service: params.service || null,
    message: params.message,
  });
  const safeOrigin = JSON.stringify(params.targetOrigin || '*');
  const safeTitle = params.success ? 'Connected to ULTRON' : 'Connection Incomplete';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    body { margin:0; font-family: system-ui, -apple-system, sans-serif; background:#05070d; color:#f4f4f6; display:flex; min-height:100vh; align-items:center; justify-content:center; padding:24px; text-align:center; }
    .card { max-width:420px; border:1px solid rgba(255,255,255,0.18); background:rgba(255,255,255,0.05); border-radius:20px; padding:28px; }
    h1 { font-size:18px; margin:0 0 10px; }
    p { font-size:13px; color:#b4b4be; line-height:1.5; margin:0 0 18px; }
    button { border:0; border-radius:999px; background:#fff; color:#111; font-weight:600; padding:10px 20px; cursor:pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${safeTitle}</h1>
    <p>${params.message.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>
    <button onclick="window.close()">Close Window</button>
  </div>
  <script>
    (function () {
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(${payload}, ${safeOrigin});
          setTimeout(function () { window.close(); }, 650);
        }
      } catch (e) {}
    })();
  </script>
</body>
</html>`;
}

function createGoogleIntegrationsRouter(isDev: boolean): express.Router {
  const router = express.Router();

  // The OAuth callback comes from Google and is protected by the stored state
  // and PKCE verifier. Every Google/integration API request requires Firebase
  // authentication in production. Do not attach this guard to the whole app:
  // Render must be able to call the public /api/health endpoint.
  const requireAuth = requireFirebaseAuth(isDev);
  router.use(['/api/integrations', '/api/youtube', '/api/maps'], requireAuth);
  router.use('/api/google', (req, res, next) => {
    if (req.path === '/oauth/callback') {
      next();
      return;
    }
    requireAuth(req, res, next);
  });

  // 1. GET /api/integrations/health
  router.get('/api/integrations/health', (req, res) => {
    const uid = getAuthorizedUid(res, req.query.uid);
    const oauthCfg = getGoogleOAuthConfig();
    const ytKey = getYouTubeApiKey();
    const mapsKey = getMapsApiKey();
    const geminiKey = getGeminiApiKey();

    const calMeta = uid
      ? getStoredTokenMetadata(uid, 'calendar')
      : { connected: false, scopes: [] };
    const gmailMeta = uid
      ? getStoredTokenMetadata(uid, 'gmail')
      : { connected: false, scopes: [] };

    const missingOAuthMsg = oauthCfg.configured
      ? 'Ready for OAuth connection.'
      : `Setup required: missing ${oauthCfg.missing.join(', ')} in server .env.`;

    res.json({
      serverHealthy: true,
      geminiConfigured: geminiKey.length > 0,
      calendar: {
        configured: oauthCfg.configured,
        connected: calMeta.connected,
        status: !oauthCfg.configured
          ? 'unconfigured'
          : calMeta.connected
            ? 'connected'
            : 'configured',
        message: !oauthCfg.configured
          ? missingOAuthMsg
          : calMeta.connected
            ? 'Google Calendar connected via OAuth.'
            : 'OAuth configured. Click Connect to authorize Google Calendar.',
        scopes: calMeta.scopes,
      },
      gmail: {
        configured: oauthCfg.configured,
        connected: gmailMeta.connected,
        status: !oauthCfg.configured
          ? 'unconfigured'
          : gmailMeta.connected
            ? 'connected'
            : 'configured',
        message: !oauthCfg.configured
          ? missingOAuthMsg
          : gmailMeta.connected
            ? 'Gmail connected via OAuth.'
            : 'OAuth configured. Click Connect to authorize Gmail.',
        scopes: gmailMeta.scopes,
      },
      youtube: {
        configured: ytKey.length > 0,
        connected: ytKey.length > 0,
        status: ytKey.length > 0 ? 'connected' : 'unconfigured',
        message:
          ytKey.length > 0
            ? 'YouTube Data API v3 key configured.'
            : 'Setup required: add YOUTUBE_API_KEY to server .env.',
      },
      maps: {
        configured: mapsKey.length > 0,
        connected: mapsKey.length > 0,
        status: mapsKey.length > 0 ? 'connected' : 'unconfigured',
        message:
          mapsKey.length > 0
            ? 'Google Places API (New) key configured.'
            : 'Setup required: add GOOGLE_MAPS_API_KEY to server .env.',
      },
    });
  });

  // 2. OAuth Connect endpoints (Calendar & Gmail)
  const handleConnect = (service: OAuthGoogleService) => (req: express.Request, res: express.Response) => {
    const uid = getAuthorizedUid(res, req.body?.uid ?? req.query.uid);
    if (!uid) {
      res.status(400).json({
        error: 'AUTH_UID_REQUIRED',
        message: 'Sign in with Firebase before connecting Google services.',
      });
      return;
    }

    const originHeader =
      typeof req.body?.origin === 'string'
        ? req.body.origin
        : req.headers.origin || 'http://localhost:5173';

    try {
      const { authUrl } = buildAuthUrlForService({
        uid,
        service,
        clientOrigin: String(originHeader),
      });

      if (req.method === 'GET' && req.query.redirect === '1') {
        res.redirect(authUrl);
        return;
      }

      res.json({ authUrl, service });
    } catch (err) {
      res.status(503).json({
        error: 'OAUTH_NOT_CONFIGURED',
        message:
          err instanceof Error
            ? err.message
            : 'Google OAuth credentials are not configured.',
      });
    }
  };

  router.post('/api/google/connect/calendar', handleConnect('calendar'));
  router.get('/api/google/connect/calendar', handleConnect('calendar'));
  router.post('/api/google/connect/gmail', handleConnect('gmail'));
  router.get('/api/google/connect/gmail', handleConnect('gmail'));

  // 3. OAuth Callback (state validation + PKCE verifier exchange)
  router.get('/api/google/oauth/callback', async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const oauthError = typeof req.query.error === 'string' ? req.query.error : '';

    cleanupExpiredStates();
    const session = state ? pendingOAuthStates.get(state) : undefined;
    if (state) pendingOAuthStates.delete(state);

    const targetOrigin = session?.clientOrigin || 'http://localhost:5173';

    if (oauthError) {
      res
        .status(400)
        .send(
          renderOAuthCallbackPage({
            success: false,
            service: session?.service,
            message: `Google authorization was cancelled or denied (${oauthError}).`,
            targetOrigin,
          }),
        );
      return;
    }

    if (!session || !code) {
      res
        .status(400)
        .send(
          renderOAuthCallbackPage({
            success: false,
            message: 'Invalid or expired OAuth state. Please try connecting again from ULTRON.',
            targetOrigin,
          }),
        );
      return;
    }

    const cfg = getGoogleOAuthConfig();
    if (!cfg.configured) {
      res
        .status(503)
        .send(
          renderOAuthCallbackPage({
            success: false,
            service: session.service,
            message: 'Server Google OAuth configuration is incomplete.',
            targetOrigin,
          }),
        );
      return;
    }

    try {
      const body = new URLSearchParams({
        code,
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: cfg.redirectUri,
        grant_type: 'authorization_code',
        code_verifier: session.codeVerifier,
      });

      const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });

      if (!tokenResp.ok) {
        const errBody = await tokenResp.text();
        console.error('[ULTRON OAuth exchange failed]', tokenResp.status, errBody.slice(0, 200));
        res
          .status(502)
          .send(
            renderOAuthCallbackPage({
              success: false,
              service: session.service,
              message: isDev
                ? `Token exchange failed (HTTP ${tokenResp.status}). Verify redirect URI and client secret.`
                : 'Could not complete Google authorization.',
              targetOrigin,
            }),
          );
        return;
      }

      const tokenData = (await tokenResp.json()) as {
        access_token: string;
        refresh_token?: string;
        expires_in?: number;
        scope?: string;
      };

      saveEncryptedToken(session.uid, session.service, {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresAt: Date.now() + (tokenData.expires_in ?? 3600) * 1000,
        scope:
          tokenData.scope ||
          (session.service === 'calendar' ? CALENDAR_SCOPE : GMAIL_SCOPES.join(' ')),
        updatedAt: new Date().toISOString(),
      });

      const label = session.service === 'calendar' ? 'Google Calendar' : 'Gmail';
      res.send(
        renderOAuthCallbackPage({
          success: true,
          service: session.service,
          message: `${label} is now connected to your ULTRON workspace.`,
          targetOrigin,
        }),
      );
    } catch (err) {
      console.error(
        '[ULTRON OAuth callback error]',
        err instanceof Error ? err.message : 'Unknown error',
      );
      res
        .status(500)
        .send(
          renderOAuthCallbackPage({
            success: false,
            service: session.service,
            message: 'Unexpected error completing Google authorization.',
            targetOrigin,
          }),
        );
    }
  });

  // 4. Disconnect endpoints
  router.post('/api/google/disconnect/:service', async (req, res) => {
    const svc = req.params.service;
    if (svc !== 'calendar' && svc !== 'gmail') {
      res.status(400).json({ error: 'INVALID_SERVICE' });
      return;
    }
    const uid = getAuthorizedUid(res, req.body?.uid);
    if (!uid) {
      res.status(400).json({ error: 'AUTH_UID_REQUIRED' });
      return;
    }
    await revokeAndDeleteToken(uid, svc);
    res.json({ disconnected: true, service: svc });
  });

  // 5. Google Calendar Events: GET, POST, PATCH, DELETE
  router.get('/api/google/calendar/events', async (req, res) => {
    const uid = getAuthorizedUid(res, req.query.uid);
    if (!uid) {
      res.status(400).json({ error: 'AUTH_UID_REQUIRED', message: 'User ID required.' });
      return;
    }

    try {
      const accessToken = await getValidAccessToken(uid, 'calendar');
      const timeMin =
        typeof req.query.timeMin === 'string' && req.query.timeMin
          ? req.query.timeMin
          : new Date().toISOString();
      const params = new URLSearchParams({
        singleEvents: 'true',
        orderBy: 'startTime',
        maxResults: '25',
        timeMin,
      });
      if (typeof req.query.timeMax === 'string' && req.query.timeMax) {
        params.set('timeMax', req.query.timeMax);
      }
      if (typeof req.query.q === 'string' && req.query.q.trim()) {
        params.set('q', req.query.q.trim());
      }

      const resp = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );

      if (!resp.ok) {
        const msg = isDev
          ? `Google Calendar API error (HTTP ${resp.status}).`
          : 'Unable to fetch Calendar events.';
        res.status(resp.status).json({ error: 'CALENDAR_API_ERROR', message: msg });
        return;
      }

      const data = (await resp.json()) as {
        items?: Array<{
          id: string;
          summary?: string;
          description?: string;
          location?: string;
          htmlLink?: string;
          start?: { dateTime?: string; date?: string };
          end?: { dateTime?: string; date?: string };
          attendees?: Array<{ email?: string }>;
        }>;
      };

      const events = (data.items || []).map((ev) => ({
        id: ev.id,
        summary: ev.summary || '(Untitled Event)',
        description: ev.description || undefined,
        location: ev.location || undefined,
        start: ev.start?.dateTime || ev.start?.date || '',
        end: ev.end?.dateTime || ev.end?.date || '',
        allDay: Boolean(ev.start?.date && !ev.start?.dateTime),
        htmlLink: ev.htmlLink || undefined,
        attendees: (ev.attendees || [])
          .map((a) => a.email)
          .filter((e): e is string => Boolean(e)),
      }));

      res.json({ events });
    } catch (err) {
      res.status(401).json({
        error: 'CALENDAR_NOT_CONNECTED',
        message: err instanceof Error ? err.message : 'Google Calendar not connected.',
      });
    }
  });

  router.post('/api/google/calendar/events', async (req, res) => {
    const uid = getAuthorizedUid(res, req.body?.uid);
    if (!uid) {
      res.status(400).json({ error: 'AUTH_UID_REQUIRED', message: 'User ID required.' });
      return;
    }
    if (req.body?.confirmed !== true) {
      res.status(400).json({
        error: 'CONFIRMATION_REQUIRED',
        message: 'Explicit user confirmation is required before creating a Calendar event.',
      });
      return;
    }

    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
    const start = typeof req.body?.start === 'string' ? req.body.start.trim() : '';
    const end = typeof req.body?.end === 'string' ? req.body.end.trim() : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : undefined;
    const location =
      typeof req.body?.location === 'string' ? req.body.location.trim() : undefined;
    const attendees = Array.isArray(req.body?.attendees)
      ? req.body.attendees
          .filter((e: unknown) => typeof e === 'string' && e.includes('@'))
          .map((email: string) => ({ email: email.trim() }))
      : undefined;

    if (!summary || !start || !end) {
      res.status(400).json({
        error: 'INVALID_EVENT',
        message: 'Event title, start time, and end time are required.',
      });
      return;
    }

    try {
      const accessToken = await getValidAccessToken(uid, 'calendar');
      const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(start);
      const payload = {
        summary,
        description,
        location,
        start: isDateOnly ? { date: start } : { dateTime: start },
        end: isDateOnly ? { date: end } : { dateTime: end },
        attendees,
      };

      const resp = await fetch(
        'https://www.googleapis.com/calendar/v3/calendars/primary/events',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        },
      );

      if (!resp.ok) {
        res.status(resp.status).json({
          error: 'CALENDAR_CREATE_FAILED',
          message: isDev
            ? `Failed to create Calendar event (HTTP ${resp.status}).`
            : 'Could not create Calendar event.',
        });
        return;
      }

      const created = (await resp.json()) as {
        id: string;
        summary?: string;
        htmlLink?: string;
        start?: { dateTime?: string; date?: string };
        end?: { dateTime?: string; date?: string };
      };

      res.status(201).json({
        event: {
          id: created.id,
          summary: created.summary || summary,
          start: created.start?.dateTime || created.start?.date || start,
          end: created.end?.dateTime || created.end?.date || end,
          allDay: isDateOnly,
          htmlLink: created.htmlLink,
        },
      });
    } catch (err) {
      res.status(401).json({
        error: 'CALENDAR_NOT_CONNECTED',
        message: err instanceof Error ? err.message : 'Google Calendar not connected.',
      });
    }
  });

  router.patch('/api/google/calendar/events/:eventId', async (req, res) => {
    const uid = getAuthorizedUid(res, req.body?.uid);
    const eventId = req.params.eventId;
    if (!uid || !eventId) {
      res.status(400).json({ error: 'INVALID_REQUEST' });
      return;
    }
    if (req.body?.confirmed !== true) {
      res.status(400).json({
        error: 'CONFIRMATION_REQUIRED',
        message: 'Explicit user confirmation is required before modifying a Calendar event.',
      });
      return;
    }

    try {
      const accessToken = await getValidAccessToken(uid, 'calendar');
      const updates: Record<string, unknown> = {};
      if (typeof req.body.summary === 'string' && req.body.summary.trim()) {
        updates.summary = req.body.summary.trim();
      }
      if (typeof req.body.description === 'string') {
        updates.description = req.body.description.trim();
      }
      if (typeof req.body.location === 'string') {
        updates.location = req.body.location.trim();
      }
      if (typeof req.body.start === 'string' && req.body.start.trim()) {
        updates.start = /^\d{4}-\d{2}-\d{2}$/.test(req.body.start)
          ? { date: req.body.start }
          : { dateTime: req.body.start };
      }
      if (typeof req.body.end === 'string' && req.body.end.trim()) {
        updates.end = /^\d{4}-\d{2}-\d{2}$/.test(req.body.end)
          ? { date: req.body.end }
          : { dateTime: req.body.end };
      }

      const resp = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(updates),
        },
      );

      if (!resp.ok) {
        res.status(resp.status).json({
          error: 'CALENDAR_UPDATE_FAILED',
          message: `Failed to update event (HTTP ${resp.status}).`,
        });
        return;
      }

      res.json({ updated: true, event: await resp.json() });
    } catch (err) {
      res.status(401).json({
        error: 'CALENDAR_NOT_CONNECTED',
        message: err instanceof Error ? err.message : 'Google Calendar not connected.',
      });
    }
  });

  router.delete('/api/google/calendar/events/:eventId', async (req, res) => {
    const uid = getAuthorizedUid(res, req.body?.uid ?? req.query.uid);
    const confirmed = req.body?.confirmed === true || req.query.confirmed === 'true';
    const eventId = req.params.eventId;

    if (!uid || !eventId) {
      res.status(400).json({ error: 'INVALID_REQUEST' });
      return;
    }
    if (!confirmed) {
      res.status(400).json({
        error: 'CONFIRMATION_REQUIRED',
        message: 'Explicit user confirmation is required before deleting a Calendar event.',
      });
      return;
    }

    try {
      const accessToken = await getValidAccessToken(uid, 'calendar');
      const resp = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );

      if (!resp.ok && resp.status !== 204) {
        res.status(resp.status).json({
          error: 'CALENDAR_DELETE_FAILED',
          message: `Failed to delete event (HTTP ${resp.status}).`,
        });
        return;
      }

      res.json({ deleted: true, eventId });
    } catch (err) {
      res.status(401).json({
        error: 'CALENDAR_NOT_CONNECTED',
        message: err instanceof Error ? err.message : 'Google Calendar not connected.',
      });
    }
  });

  // 6. Gmail Search, Read, Draft, Send
  const handleGmailSearch = async (req: express.Request, res: express.Response) => {
    const uid = getAuthorizedUid(res, req.body?.uid ?? req.query.uid);
    const q = String(req.body?.q ?? req.query.q ?? '').trim();
    if (!uid) {
      res.status(400).json({ error: 'AUTH_UID_REQUIRED', message: 'User ID required.' });
      return;
    }

    try {
      const accessToken = await getValidAccessToken(uid, 'gmail');
      const listUrl = new URL('https://gmail.googleapis.com/gmail/v1/users/me/messages');
      listUrl.searchParams.set('maxResults', '12');
      if (q) listUrl.searchParams.set('q', q);

      const listResp = await fetch(listUrl.toString(), {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (!listResp.ok) {
        res.status(listResp.status).json({
          error: 'GMAIL_SEARCH_FAILED',
          message: isDev
            ? `Gmail API search failed (HTTP ${listResp.status}).`
            : 'Could not search Gmail messages.',
        });
        return;
      }

      const listJson = (await listResp.json()) as {
        messages?: Array<{ id: string; threadId: string }>;
      };
      const items = listJson.messages || [];

      const previews = await Promise.all(
        items.slice(0, 10).map(async (item) => {
          const detailUrl = new URL(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(item.id)}`,
          );
          detailUrl.searchParams.set('format', 'metadata');
          detailUrl.searchParams.append('metadataHeaders', 'From');
          detailUrl.searchParams.append('metadataHeaders', 'Subject');
          detailUrl.searchParams.append('metadataHeaders', 'Date');

          const mResp = await fetch(detailUrl.toString(), {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          if (!mResp.ok) return null;
          const mJson = (await mResp.json()) as {
            id: string;
            threadId: string;
            snippet?: string;
            payload?: { headers?: Array<{ name?: string; value?: string }> };
          };
          const headers = mJson.payload?.headers || [];
          const header = (name: string) =>
            headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || '';

          return {
            id: mJson.id,
            threadId: mJson.threadId,
            from: header('From') || 'Unknown sender',
            subject: header('Subject') || '(No Subject)',
            date: header('Date') || '',
            snippet: (mJson.snippet || '').slice(0, 180),
          };
        }),
      );

      res.json({ messages: previews.filter(Boolean) });
    } catch (err) {
      res.status(401).json({
        error: 'GMAIL_NOT_CONNECTED',
        message: err instanceof Error ? err.message : 'Gmail is not connected.',
      });
    }
  };

  router.get('/api/google/gmail/search', handleGmailSearch);
  router.post('/api/google/gmail/search', handleGmailSearch);

  router.get('/api/google/gmail/message/:messageId', async (req, res) => {
    const uid = getAuthorizedUid(res, req.query.uid);
    const messageId = req.params.messageId;
    if (!uid || !messageId) {
      res.status(400).json({ error: 'INVALID_REQUEST' });
      return;
    }

    try {
      const accessToken = await getValidAccessToken(uid, 'gmail');
      const resp = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}?format=full`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        },
      );
      if (!resp.ok) {
        res.status(resp.status).json({
          error: 'GMAIL_READ_FAILED',
          message: `Failed to read email (HTTP ${resp.status}).`,
        });
        return;
      }

      const data = (await resp.json()) as {
        id: string;
        threadId: string;
        snippet?: string;
        payload?: {
          headers?: Array<{ name?: string; value?: string }>;
        };
      };
      const headers = data.payload?.headers || [];
      const header = (name: string) =>
        headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || '';
      const bodyText = extractEmailBodyText(data.payload) || data.snippet || '';

      res.json({
        message: {
          id: data.id,
          threadId: data.threadId,
          from: header('From') || 'Unknown sender',
          to: header('To') || '',
          subject: header('Subject') || '(No Subject)',
          date: header('Date') || '',
          snippet: data.snippet || '',
          bodyText: bodyText.slice(0, 12000),
        },
      });
    } catch (err) {
      res.status(401).json({
        error: 'GMAIL_NOT_CONNECTED',
        message: err instanceof Error ? err.message : 'Gmail is not connected.',
      });
    }
  });

  // Compose with ULTRON (drafts only, never sends)
  router.post('/api/google/gmail/draft', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const to = typeof req.body?.to === 'string' ? req.body.to.trim() : '';
    const userName =
      typeof req.body?.userName === 'string' && req.body.userName.trim()
        ? req.body.userName.trim()
        : 'Alex';

    if (!prompt) {
      res.status(400).json({ error: 'PROMPT_REQUIRED', message: 'Describe the email you want to draft.' });
      return;
    }

    const geminiKey = getGeminiApiKey();
    if (!geminiKey) {
      res.json({
        to,
        subject: prompt.slice(0, 72),
        body: `Hello,\n\nI am writing regarding: ${prompt}.\n\nBest regards,\n${userName}`,
        isDemo: true,
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      let resp;
      try {
        resp = await ai.models.generateContent({
          model: PRIMARY_GEMINI_MODEL,
          contents: `Draft a clear, polite, concise email for ${userName}.\nRecipient hint: ${to || 'unspecified'}\nRequest: ${prompt}`,
          config: {
            systemInstruction:
              'Return JSON with keys: to, subject, body. Write natural plain-text email copy signed with the user name.',
            temperature: 0.4,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                to: { type: Type.STRING },
                subject: { type: Type.STRING },
                body: { type: Type.STRING },
              },
              required: ['subject', 'body'],
            },
          },
        });
      } catch {
        resp = await ai.models.generateContent({
          model: FALLBACK_GEMINI_MODEL,
          contents: `Draft a clear, polite email for ${userName}. Request: ${prompt}`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                to: { type: Type.STRING },
                subject: { type: Type.STRING },
                body: { type: Type.STRING },
              },
              required: ['subject', 'body'],
            },
          },
        });
      }

      const parsed = JSON.parse(resp.text ?? '{}') as {
        to?: string;
        subject?: string;
        body?: string;
      };
      res.json({
        to: to || parsed.to || '',
        subject: parsed.subject || 'Quick Follow-up',
        body: parsed.body || `Hello,\n\n${prompt}\n\nBest regards,\n${userName}`,
        isDemo: false,
      });
    } catch {
      res.json({
        to,
        subject: prompt.slice(0, 72),
        body: `Hello,\n\n${prompt}\n\nBest regards,\n${userName}`,
        isDemo: false,
      });
    }
  });

  // Explicit final confirmation required to send email
  router.post('/api/google/gmail/send', async (req, res) => {
    const uid = getAuthorizedUid(res, req.body?.uid);
    const to = typeof req.body?.to === 'string' ? req.body.to.trim() : '';
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';

    if (!uid) {
      res.status(400).json({ error: 'AUTH_UID_REQUIRED', message: 'User ID required.' });
      return;
    }
    if (req.body?.confirmed !== true) {
      res.status(400).json({
        error: 'CONFIRMATION_REQUIRED',
        message: 'Explicit final confirmation is required before sending an email.',
      });
      return;
    }
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      res.status(400).json({
        error: 'INVALID_RECIPIENT',
        message: 'Enter a valid recipient email address.',
      });
      return;
    }
    if (!subject || !body) {
      res.status(400).json({
        error: 'MISSING_FIELDS',
        message: 'Email subject and message body are required.',
      });
      return;
    }

    try {
      const accessToken = await getValidAccessToken(uid, 'gmail');
      const raw = encodeRfc2822Email({ to, subject, body });

      const resp = await fetch(
        'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ raw }),
        },
      );

      if (!resp.ok) {
        res.status(resp.status).json({
          error: 'GMAIL_SEND_FAILED',
          message: isDev
            ? `Failed to send email (HTTP ${resp.status}). Ensure gmail.send scope was granted.`
            : 'Could not send email.',
        });
        return;
      }

      const sent = (await resp.json()) as { id: string; threadId: string };
      res.json({ sent: true, id: sent.id, threadId: sent.threadId });
    } catch (err) {
      res.status(401).json({
        error: 'GMAIL_NOT_CONNECTED',
        message: err instanceof Error ? err.message : 'Gmail is not connected.',
      });
    }
  });

  // 7. YouTube Data API v3 Search (embeddable videos only)
  const handleYouTubeSearch = async (req: express.Request, res: express.Response) => {
    const q = String(req.body?.q ?? req.query.q ?? '').trim();
    const apiKey = getYouTubeApiKey();

    if (!apiKey) {
      res.status(503).json({
        error: 'YOUTUBE_NOT_CONFIGURED',
        message: 'Setup required: add YOUTUBE_API_KEY to server .env.',
      });
      return;
    }
    if (!q) {
      res.status(400).json({ error: 'QUERY_REQUIRED', message: 'Enter a YouTube search query.' });
      return;
    }

    try {
      const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
      searchUrl.searchParams.set('part', 'snippet');
      searchUrl.searchParams.set('type', 'video');
      searchUrl.searchParams.set('videoEmbeddable', 'true');
      searchUrl.searchParams.set('safeSearch', 'moderate');
      searchUrl.searchParams.set('maxResults', '12');
      searchUrl.searchParams.set('q', q);
      searchUrl.searchParams.set('key', apiKey);

      const sResp = await fetch(searchUrl.toString());
      if (!sResp.ok) {
        res.status(sResp.status).json({
          error: 'YOUTUBE_API_ERROR',
          message: isDev
            ? `YouTube Data API error (HTTP ${sResp.status}). Verify YOUTUBE_API_KEY and quota.`
            : 'Unable to search YouTube right now.',
        });
        return;
      }

      const sJson = (await sResp.json()) as {
        items?: Array<{
          id?: { videoId?: string };
          snippet?: {
            title?: string;
            channelTitle?: string;
            publishedAt?: string;
            description?: string;
            thumbnails?: {
              high?: { url?: string };
              medium?: { url?: string };
              default?: { url?: string };
            };
          };
        }>;
      };

      const candidateIds = (sJson.items || [])
        .map((it) => it.id?.videoId)
        .filter((id): id is string => Boolean(id));

      if (candidateIds.length === 0) {
        res.json({ items: [] });
        return;
      }

      // Verify embeddable status explicitly via videos.list
      const vUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
      vUrl.searchParams.set('part', 'status,snippet');
      vUrl.searchParams.set('id', candidateIds.join(','));
      vUrl.searchParams.set('key', apiKey);

      const vResp = await fetch(vUrl.toString());
      const vJson = vResp.ok
        ? ((await vResp.json()) as {
            items?: Array<{
              id: string;
              status?: { embeddable?: boolean };
              snippet?: {
                title?: string;
                channelTitle?: string;
                publishedAt?: string;
                description?: string;
                thumbnails?: {
                  high?: { url?: string };
                  medium?: { url?: string };
                  default?: { url?: string };
                };
              };
            }>;
          })
        : null;

      const items = (vJson?.items || [])
        .filter((v) => v.status?.embeddable !== false)
        .slice(0, 9)
        .map((v) => ({
          videoId: v.id,
          title: v.snippet?.title || 'Untitled Video',
          channelTitle: v.snippet?.channelTitle || 'YouTube Channel',
          publishedAt: v.snippet?.publishedAt || '',
          description: v.snippet?.description || '',
          thumbnailUrl:
            v.snippet?.thumbnails?.high?.url ||
            v.snippet?.thumbnails?.medium?.url ||
            v.snippet?.thumbnails?.default?.url ||
            '',
          watchUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`,
          embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(v.id)}`,
        }));

      res.json({ items });
    } catch {
      res.status(502).json({
        error: 'YOUTUBE_NETWORK_ERROR',
        message: 'Could not reach YouTube Data API v3.',
      });
    }
  };

  router.get('/api/youtube/search', handleYouTubeSearch);
  router.post('/api/youtube/search', handleYouTubeSearch);

  // 8. Google Maps Places API (New): /api/maps/search and /api/maps/nearby
  const PLACES_FIELD_MASK = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.rating',
    'places.userRatingCount',
    'places.regularOpeningHours.openNow',
    'places.googleMapsUri',
    'places.primaryTypeDisplayName',
    'places.nationalPhoneNumber',
    'places.websiteUri',
  ].join(',');

  function mapPlacesResponse(data: unknown) {
    const d = data as {
      places?: Array<{
        id?: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        rating?: number;
        userRatingCount?: number;
        regularOpeningHours?: { openNow?: boolean };
        googleMapsUri?: string;
        primaryTypeDisplayName?: { text?: string };
        nationalPhoneNumber?: string;
        websiteUri?: string;
      }>;
    };

    return (d.places || []).map((p) => {
      const name = p.displayName?.text || 'Unnamed Place';
      const address = p.formattedAddress || 'Address unavailable';
      return {
        id: p.id || `${name}-${address}`,
        name,
        address,
        rating: typeof p.rating === 'number' ? p.rating : null,
        userRatingCount:
          typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
        openNow:
          typeof p.regularOpeningHours?.openNow === 'boolean'
            ? p.regularOpeningHours.openNow
            : null,
        category: p.primaryTypeDisplayName?.text || undefined,
        phone: p.nationalPhoneNumber || undefined,
        website: p.websiteUri || undefined,
        googleMapsUri:
          p.googleMapsUri ||
          `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${address}`)}`,
      };
    });
  }

  router.post('/api/maps/search', async (req, res) => {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const apiKey = getMapsApiKey();

    if (!apiKey) {
      res.status(503).json({
        error: 'MAPS_NOT_CONFIGURED',
        message: 'Setup required: add GOOGLE_MAPS_API_KEY (Places API New) to server .env.',
      });
      return;
    }
    if (!query) {
      res.status(400).json({ error: 'QUERY_REQUIRED', message: 'Enter a place search query.' });
      return;
    }

    try {
      const bodyPayload: Record<string, unknown> = {
        textQuery: query,
        maxResultCount: 10,
      };
      if (
        typeof req.body?.latitude === 'number' &&
        typeof req.body?.longitude === 'number'
      ) {
        bodyPayload.locationBias = {
          circle: {
            center: {
              latitude: req.body.latitude,
              longitude: req.body.longitude,
            },
            radius: 15000.0,
          },
        };
      }

      const resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': PLACES_FIELD_MASK,
        },
        body: JSON.stringify(bodyPayload),
      });

      if (!resp.ok) {
        res.status(resp.status).json({
          error: 'MAPS_API_ERROR',
          message: isDev
            ? `Places API (New) error (HTTP ${resp.status}). Ensure Places API (New) and billing are enabled.`
            : 'Unable to search places right now.',
        });
        return;
      }

      res.json({ places: mapPlacesResponse(await resp.json()) });
    } catch {
      res.status(502).json({
        error: 'MAPS_NETWORK_ERROR',
        message: 'Could not reach Google Places API (New).',
      });
    }
  });

  router.post('/api/maps/nearby', async (req, res) => {
    const latitude = req.body?.latitude;
    const longitude = req.body?.longitude;
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const apiKey = getMapsApiKey();

    if (!apiKey) {
      res.status(503).json({
        error: 'MAPS_NOT_CONFIGURED',
        message: 'Setup required: add GOOGLE_MAPS_API_KEY (Places API New) to server .env.',
      });
      return;
    }
    if (typeof latitude !== 'number' || typeof longitude !== 'number') {
      res.status(400).json({
        error: 'LOCATION_REQUIRED',
        message: 'Browser coordinates are required for nearby search.',
      });
      return;
    }

    try {
      // If a free-form query was supplied (e.g. "coffee shops near me"), searchText with locationBias handles arbitrary keywords accurately
      if (query) {
        const resp = await fetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-FieldMask': PLACES_FIELD_MASK,
          },
          body: JSON.stringify({
            textQuery: query,
            maxResultCount: 10,
            locationBias: {
              circle: {
                center: { latitude, longitude },
                radius: 6000.0,
              },
            },
          }),
        });

        if (!resp.ok) {
          res.status(resp.status).json({
            error: 'MAPS_API_ERROR',
            message: isDev
              ? `Places API (New) nearby search failed (HTTP ${resp.status}).`
              : 'Unable to find nearby places.',
          });
          return;
        }
        res.json({ places: mapPlacesResponse(await resp.json()) });
        return;
      }

      const resp = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': PLACES_FIELD_MASK,
        },
        body: JSON.stringify({
          maxResultCount: 10,
          locationRestriction: {
            circle: {
              center: { latitude, longitude },
              radius: 5000.0,
            },
          },
        }),
      });

      if (!resp.ok) {
        res.status(resp.status).json({
          error: 'MAPS_API_ERROR',
          message: isDev
            ? `Places API (New) nearby search failed (HTTP ${resp.status}).`
            : 'Unable to find nearby places.',
        });
        return;
      }

      res.json({ places: mapPlacesResponse(await resp.json()) });
    } catch {
      res.status(502).json({
        error: 'MAPS_NETWORK_ERROR',
        message: 'Could not reach Google Places API (New).',
      });
    }
  });

  // 9. Universal Google Apps Command Classifier (Gemini intent + parameter extraction only)
  router.post('/api/integrations/command', async (req, res) => {
    const command = typeof req.body?.command === 'string' ? req.body.command.trim() : '';
    const todayIso =
      typeof req.body?.todayIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.todayIso)
        ? req.body.todayIso
        : new Date().toISOString().slice(0, 10);

    if (!command) {
      res.status(400).json({ error: 'EMPTY_COMMAND', message: 'Enter a Google Apps command.' });
      return;
    }

    const geminiKey = getGeminiApiKey();

    if (!geminiKey) {
      res.json(classifyCommandHeuristic(command, todayIso));
      return;
    }

    try {
      const ai = new GoogleGenAI({ apiKey: geminiKey });
      const prompt = [
        `Classify the user's Universal Google Apps command and extract structured parameters.`,
        `Today's date is ${todayIso}. Resolve relative dates ("tomorrow", "Friday") to YYYY-MM-DD.`,
        `Allowed intents:`,
        `- calendar_list (list/search upcoming calendar events)`,
        `- calendar_create (create a new calendar event — requires user confirmation)`,
        `- gmail_search (search emails in Gmail)`,
        `- gmail_draft (draft an email with ULTRON — never auto-send)`,
        `- youtube_search (search YouTube videos)`,
        `- maps_nearby (place search explicitly saying "near me" / "nearby")`,
        `- maps_search (place search for a named city/location/category)`,
        `- focus_timer (start focus/pomodoro/countdown timer)`,
        `Command: "${command}"`,
      ].join('\n');

      let resp;
      try {
        resp = await ai.models.generateContent({
          model: PRIMARY_GEMINI_MODEL,
          contents: prompt,
          config: {
            systemInstruction:
              'You are a strict JSON classifier for ULTRON Google Apps integrations.',
            temperature: 0.1,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                intent: { type: Type.STRING },
                query: { type: Type.STRING },
                title: { type: Type.STRING },
                date: { type: Type.STRING },
                startTime: { type: Type.STRING },
                endTime: { type: Type.STRING },
                attendee: { type: Type.STRING },
                recipient: { type: Type.STRING },
                subject: { type: Type.STRING },
                durationMinutes: { type: Type.INTEGER },
              },
              required: ['intent'],
            },
          },
        });
      } catch {
        resp = await ai.models.generateContent({
          model: FALLBACK_GEMINI_MODEL,
          contents: prompt,
          config: {
            temperature: 0.1,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                intent: { type: Type.STRING },
                query: { type: Type.STRING },
                title: { type: Type.STRING },
                date: { type: Type.STRING },
                startTime: { type: Type.STRING },
                endTime: { type: Type.STRING },
                attendee: { type: Type.STRING },
                recipient: { type: Type.STRING },
                subject: { type: Type.STRING },
                durationMinutes: { type: Type.INTEGER },
              },
              required: ['intent'],
            },
          },
        });
      }

      const parsed = JSON.parse(resp.text ?? '{}') as Record<string, unknown>;
      res.json({
        intent: String(parsed.intent || 'youtube_search'),
        query: typeof parsed.query === 'string' ? parsed.query : command,
        title: typeof parsed.title === 'string' ? parsed.title : '',
        date: typeof parsed.date === 'string' ? parsed.date : '',
        startTime: typeof parsed.startTime === 'string' ? parsed.startTime : '',
        endTime: typeof parsed.endTime === 'string' ? parsed.endTime : '',
        attendee: typeof parsed.attendee === 'string' ? parsed.attendee : '',
        recipient: typeof parsed.recipient === 'string' ? parsed.recipient : '',
        subject: typeof parsed.subject === 'string' ? parsed.subject : '',
        durationMinutes:
          typeof parsed.durationMinutes === 'number' ? parsed.durationMinutes : 25,
      });
    } catch {
      res.json(classifyCommandHeuristic(command, todayIso));
    }
  });

  return router;
}

function classifyCommandHeuristic(command: string, todayIso: string) {
  const lower = command.toLowerCase();
  if (/\b(timer|pomodoro|focus|countdown|stopwatch|alarm)\b/.test(lower)) {
    const minsMatch = lower.match(/\b(\d{1,3})\s*-?\s*min/);
    return {
      intent: 'focus_timer',
      durationMinutes: minsMatch ? Number(minsMatch[1]) : 25,
      query: command,
    };
  }
  if (/\b(youtube|video|videos|tutorial|watch)\b/.test(lower)) {
    return {
      intent: 'youtube_search',
      query: command.replace(/^(?:search\s+)?youtube\s+(?:for\s+)?/i, '').trim() || command,
    };
  }
  if (/\b(near me|nearby)\b/.test(lower)) {
    return {
      intent: 'maps_nearby',
      query: command.replace(/\b(?:find|search)\b/gi, '').trim(),
    };
  }
  if (/\b(cafe|coffee|hospital|library|restaurant|hotel|pharmacy|near|directions|maps)\b/.test(lower)) {
    return {
      intent: 'maps_search',
      query: command.replace(/^(?:find|search\s+maps\s+for)\s+/i, '').trim(),
    };
  }
  if (/\b(draft|compose|write)\b.*\b(email|mail|gmail)\b|\bemail\s+to\b/.test(lower)) {
    return {
      intent: 'gmail_draft',
      query: command,
      recipient: '',
      subject: '',
    };
  }
  if (/\b(gmail|email|emails|inbox|mail)\b/.test(lower)) {
    return {
      intent: 'gmail_search',
      query: command.replace(/^(?:search\s+)?gmail\s+(?:for\s+)?/i, '').trim(),
    };
  }
  if (/\b(create|schedule|book|add)\b.*\b(meeting|event|calendar)\b/.test(lower)) {
    return {
      intent: 'calendar_create',
      title: command,
      date: todayIso,
      startTime: '17:00',
      endTime: '18:00',
      query: command,
    };
  }
  if (/\b(calendar|events|meetings|agenda)\b/.test(lower)) {
    return {
      intent: 'calendar_list',
      date: todayIso,
      query: command,
    };
  }
  return {
    intent: 'maps_search',
    query: command,
  };
}

export { createGoogleIntegrationsRouter };
