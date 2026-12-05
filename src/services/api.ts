import type {
  ApiStatus,
  ChatMessage,
  ExtractedTaskPayload,
  ScheduleCategory,
  ScheduleColor,
  ServiceConnectionState,
  TaskPriority,
  UltronTask,
  WebSource,
} from '../types/ultron';
import { getTodayIso } from '../utils/taskHelpers';
import { getFirebaseIdToken } from './firebase';

function getApiBaseUrl(): string {
  const explicit = import.meta.env.VITE_API_BASE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  return '';
}

async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const base = getApiBaseUrl();
  const primaryUrl = `${base}${path}`;
  const token = await getFirebaseIdToken();
  const headers = new Headers(init?.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const authenticatedInit: RequestInit = { ...init, headers };

  try {
    const res = await fetch(primaryUrl, authenticatedInit);
    // If Vite proxy isn't active on an alternate local port, fallback directly to :3001
    if (
      !base &&
      res.status === 404 &&
      typeof window !== 'undefined' &&
      (window.location.port === '5173' || window.location.port === '5174')
    ) {
      return await fetch(`http://localhost:3001${path}`, authenticatedInit);
    }
    return res;
  } catch (err) {
    if (
      !base &&
      typeof window !== 'undefined' &&
      (window.location.port === '5173' || window.location.port === '5174')
    ) {
      return await fetch(`http://localhost:3001${path}`, authenticatedInit);
    }
    throw err;
  }
}

export interface ChatApiResponse {
  reply: string;
  intent: string;
  extractedTask?: ExtractedTaskPayload;
  completeTaskId?: string;
  generatePlan?: boolean;
  sources?: WebSource[];
  webSearchFailed?: boolean;
  isDemo?: boolean;
}

export interface GeneratedPlanBlockPayload {
  id: string;
  startTime: string;
  endTime: string;
  title: string;
  type: 'focus' | 'break' | 'review';
  taskId?: string;
  priority?: TaskPriority;
  category?: ScheduleCategory;
  color?: ScheduleColor;
  isUrgent?: boolean;
  reason?: string;
}

export interface GeneratedPlanResponse {
  date: string;
  generatedAt: string;
  summary: string;
  mostUrgentTaskId?: string | null;
  blocks: GeneratedPlanBlockPayload[];
  isDemo?: boolean;
  fallbackNotice?: string;
}

export async function fetchApiHealth(): Promise<ApiStatus> {
  try {
    const res = await apiFetch('/api/health');
    if (!res.ok) throw new Error('Health check failed');
    const data = (await res.json()) as {
      geminiConfigured: boolean;
      elevenLabsConfigured: boolean;
      elevenLabsVoiceIdConfigured: boolean;
      demoMode: boolean;
      serverHealthy: boolean;
    };
    return {
      ...data,
      geminiState: data.geminiConfigured ? 'configured' : 'unconfigured',
      geminiMessage: data.geminiConfigured
        ? 'GEMINI_API_KEY configured on server.'
        : 'GEMINI_API_KEY not configured (Demo Mode).',
      elevenLabsState: data.elevenLabsConfigured ? 'configured' : 'unconfigured',
      elevenLabsMessage: data.elevenLabsConfigured
        ? 'ELEVENLABS_API_KEY configured on server.'
        : 'ELEVENLABS_API_KEY not configured.',
    };
  } catch {
    return {
      geminiConfigured: false,
      elevenLabsConfigured: false,
      elevenLabsVoiceIdConfigured: false,
      demoMode: true,
      serverHealthy: false,
      geminiState: 'error',
      geminiMessage: 'Backend API server is unreachable on port 3001.',
      elevenLabsState: 'error',
      elevenLabsMessage: 'Backend API server is unreachable on port 3001.',
    };
  }
}

export async function verifyApiConnections(): Promise<ApiStatus> {
  try {
    const res = await apiFetch('/api/health/verify', { method: 'POST' });
    if (!res.ok) throw new Error('Connection verification failed');
    const data = (await res.json()) as {
      geminiConfigured: boolean;
      elevenLabsConfigured: boolean;
      elevenLabsVoiceIdConfigured: boolean;
      demoMode: boolean;
      serverHealthy: boolean;
      gemini: { status: ServiceConnectionState; message: string };
      elevenLabs: { status: ServiceConnectionState; message: string };
    };
    return {
      geminiConfigured: data.geminiConfigured,
      elevenLabsConfigured: data.elevenLabsConfigured,
      elevenLabsVoiceIdConfigured: data.elevenLabsVoiceIdConfigured,
      demoMode: data.demoMode,
      serverHealthy: data.serverHealthy,
      geminiState: data.gemini.status,
      geminiMessage: data.gemini.message,
      elevenLabsState: data.elevenLabs.status,
      elevenLabsMessage: data.elevenLabs.message,
    };
  } catch {
    return {
      geminiConfigured: false,
      elevenLabsConfigured: false,
      elevenLabsVoiceIdConfigured: false,
      demoMode: true,
      serverHealthy: false,
      geminiState: 'error',
      geminiMessage: 'Unable to reach backend server (http://localhost:3001).',
      elevenLabsState: 'error',
      elevenLabsMessage: 'Unable to reach backend server (http://localhost:3001).',
    };
  }
}

export async function sendChatToUltron(params: {
  message: string;
  history: ChatMessage[];
  tasks: UltronTask[];
  userName: string;
  forceSearch?: boolean;
}): Promise<ChatApiResponse> {
  const res = await apiFetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: params.message,
      history: params.history.slice(-10).map((m) => ({
        role: m.role,
        content: m.content,
      })),
      tasks: params.tasks.map((t) => ({
        id: t.id,
        title: t.title,
        dueDate: t.dueDate,
        dueTime: t.dueTime,
        priority: t.priority,
        category: t.category,
        estimatedMinutes: t.estimatedMinutes,
        completed: t.completed,
      })),
      userName: params.userName,
      todayIso: getTodayIso(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      forceSearch: Boolean(params.forceSearch),
    }),
  });

  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as {
      message?: string;
      status?: number;
    };
    throw new Error(
      payload.message ||
        `Gemini API request failed (HTTP ${res.status}). Check your server configuration and try again.`,
    );
  }

  return (await res.json()) as ChatApiResponse;
}

export async function generateDailyPlanApi(params: {
  tasks: UltronTask[];
  userName: string;
  targetDate?: string;
  startHour?: number;
}): Promise<GeneratedPlanResponse> {
  const res = await apiFetch('/api/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tasks: params.tasks.map((t) => ({
        id: t.id,
        title: t.title,
        dueDate: t.dueDate,
        dueTime: t.dueTime,
        priority: t.priority,
        category: t.category,
        estimatedMinutes: t.estimatedMinutes,
        completed: t.completed,
      })),
      userName: params.userName,
      todayIso: params.targetDate || getTodayIso(),
      startHour: params.startHour ?? 9,
    }),
  });

  if (!res.ok) {
    throw new Error('Unable to generate schedule at the moment.');
  }

  return (await res.json()) as GeneratedPlanResponse;
}

export type SpeakResult =
  | { mode: 'elevenlabs'; blob: Blob; status: number; contentType: string; bytes: number }
  | { mode: 'unconfigured'; cleanedText: string; reason?: string }
  | { mode: 'failed'; reason: string };

export async function requestUltronSpeech(text: string): Promise<SpeakResult> {
  try {
    const res = await apiFetch('/api/speak', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });

    const contentType = res.headers.get('content-type') || 'unknown';

    if (res.status === 503) {
      const data = (await res.json().catch(() => ({}))) as {
        cleanedText?: string;
        message?: string;
      };
      return {
        mode: 'unconfigured',
        cleanedText: data.cleanedText || '',
        reason: data.message,
      };
    }

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as {
        message?: string;
        contentType?: string;
      };
      const devSuffix = import.meta.env.DEV
        ? ` [HTTP ${res.status}, Content-Type: ${errData.contentType || contentType}]`
        : '';
      return {
        mode: 'failed',
        reason: `${errData.message || 'ElevenLabs TTS request failed.'}${devSuffix}`,
      };
    }

    const blob = await res.blob();
    const effectiveType = (blob.type || contentType).toLowerCase();

    if (!effectiveType.startsWith('audio/')) {
      const reason = import.meta.env.DEV
        ? `Expected audio/* response from /api/speak, got HTTP ${res.status} with Content-Type "${effectiveType || 'unknown'}".`
        : 'Voice synthesis returned an unexpected response format.';
      return {
        mode: 'failed',
        reason,
      };
    }

    if (!blob || blob.size === 0) {
      return {
        mode: 'failed',
        reason: import.meta.env.DEV
          ? `ElevenLabs returned empty audio (HTTP ${res.status}, Content-Type: ${effectiveType}, 0 bytes).`
          : 'ElevenLabs returned empty audio data.',
      };
    }

    console.info(
      `[ULTRON Voice] status=${res.status} content-type=${effectiveType} bytes=${blob.size}`,
    );

    return {
      mode: 'elevenlabs',
      blob,
      status: res.status,
      contentType: effectiveType,
      bytes: blob.size,
    };
  } catch {
    return {
      mode: 'failed',
      reason: 'Could not reach the local speech endpoint (/api/speak).',
    };
  }
}
