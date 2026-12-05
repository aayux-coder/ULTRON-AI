import type {
  GmailMessageDetail,
  GmailPreview,
  GoogleCalendarEvent,
  GooglePlaceItem,
  IntegrationsHealthResponse,
  YouTubeVideoItem,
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

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  const data = (await res.json().catch(() => ({}))) as { message?: string };
  return data.message || fallback;
}

export async function fetchIntegrationsHealth(
  uid?: string,
): Promise<IntegrationsHealthResponse> {
  const qs = uid ? `?uid=${encodeURIComponent(uid)}` : '';
  const res = await apiFetch(`/api/integrations/health${qs}`);
  if (!res.ok) {
    throw new Error('Unable to check Google integrations health.');
  }
  return (await res.json()) as IntegrationsHealthResponse;
}

export async function startGoogleOAuth(
  service: 'calendar' | 'gmail',
  uid: string,
): Promise<{ authUrl: string }> {
  const res = await apiFetch(`/api/google/connect/${service}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      uid,
      origin: typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173',
    }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, `Unable to start ${service} OAuth.`));
  }
  return (await res.json()) as { authUrl: string };
}

export async function disconnectGoogleService(
  service: 'calendar' | 'gmail',
  uid: string,
): Promise<void> {
  const res = await apiFetch(`/api/google/disconnect/${service}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, `Failed to disconnect ${service}.`));
  }
}

export async function fetchCalendarEvents(params: {
  uid: string;
  q?: string;
  timeMin?: string;
  timeMax?: string;
}): Promise<GoogleCalendarEvent[]> {
  const sp = new URLSearchParams({ uid: params.uid });
  if (params.q) sp.set('q', params.q);
  if (params.timeMin) sp.set('timeMin', params.timeMin);
  if (params.timeMax) sp.set('timeMax', params.timeMax);

  const res = await apiFetch(`/api/google/calendar/events?${sp.toString()}`);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to fetch Calendar events.'));
  }
  const data = (await res.json()) as { events: GoogleCalendarEvent[] };
  return data.events || [];
}

export async function createCalendarEvent(params: {
  uid: string;
  summary: string;
  start: string;
  end: string;
  description?: string;
  location?: string;
  attendees?: string[];
  confirmed: boolean;
}): Promise<GoogleCalendarEvent> {
  const res = await apiFetch('/api/google/calendar/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to create Calendar event.'));
  }
  const data = (await res.json()) as { event: GoogleCalendarEvent };
  return data.event;
}

export async function updateCalendarEvent(params: {
  uid: string;
  eventId: string;
  summary?: string;
  start?: string;
  end?: string;
  description?: string;
  location?: string;
  confirmed: boolean;
}): Promise<void> {
  const res = await apiFetch(
    `/api/google/calendar/events/${encodeURIComponent(params.eventId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to update Calendar event.'));
  }
}

export async function deleteCalendarEvent(params: {
  uid: string;
  eventId: string;
  confirmed: boolean;
}): Promise<void> {
  const res = await apiFetch(
    `/api/google/calendar/events/${encodeURIComponent(params.eventId)}`,
    {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid: params.uid, confirmed: params.confirmed }),
    },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to delete Calendar event.'));
  }
}

export async function searchGmailMessages(
  uid: string,
  q: string,
): Promise<GmailPreview[]> {
  const res = await apiFetch('/api/google/gmail/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid, q }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to search Gmail.'));
  }
  const data = (await res.json()) as { messages: GmailPreview[] };
  return data.messages || [];
}

export async function readGmailMessage(
  uid: string,
  messageId: string,
): Promise<GmailMessageDetail> {
  const res = await apiFetch(
    `/api/google/gmail/message/${encodeURIComponent(messageId)}?uid=${encodeURIComponent(uid)}`,
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to load email content.'));
  }
  const data = (await res.json()) as { message: GmailMessageDetail };
  return data.message;
}

export async function draftGmailWithUltron(params: {
  prompt: string;
  to?: string;
  userName: string;
}): Promise<{ to: string; subject: string; body: string }> {
  const res = await apiFetch('/api/google/gmail/draft', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to draft email.'));
  }
  return (await res.json()) as { to: string; subject: string; body: string };
}

export async function sendGmailMessage(params: {
  uid: string;
  to: string;
  subject: string;
  body: string;
  confirmed: boolean;
}): Promise<{ sent: boolean; id: string }> {
  const res = await apiFetch('/api/google/gmail/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to send email.'));
  }
  return (await res.json()) as { sent: boolean; id: string };
}

export async function searchYouTubeVideos(q: string): Promise<YouTubeVideoItem[]> {
  const res = await apiFetch(`/api/youtube/search?q=${encodeURIComponent(q)}`);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to search YouTube.'));
  }
  const data = (await res.json()) as { items: YouTubeVideoItem[] };
  return data.items || [];
}

export async function searchGooglePlaces(params: {
  query: string;
  latitude?: number;
  longitude?: number;
}): Promise<GooglePlaceItem[]> {
  const res = await apiFetch('/api/maps/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to search Google Maps places.'));
  }
  const data = (await res.json()) as { places: GooglePlaceItem[] };
  return data.places || [];
}

export async function searchNearbyPlaces(params: {
  latitude: number;
  longitude: number;
  query?: string;
}): Promise<GooglePlaceItem[]> {
  const res = await apiFetch('/api/maps/nearby', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to find nearby places.'));
  }
  const data = (await res.json()) as { places: GooglePlaceItem[] };
  return data.places || [];
}

export interface UniversalCommandClassification {
  intent:
    | 'calendar_list'
    | 'calendar_create'
    | 'gmail_search'
    | 'gmail_draft'
    | 'youtube_search'
    | 'maps_nearby'
    | 'maps_search'
    | 'focus_timer'
    | string;
  query?: string;
  title?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  attendee?: string;
  recipient?: string;
  subject?: string;
  durationMinutes?: number;
}

export async function classifyUniversalCommand(
  command: string,
): Promise<UniversalCommandClassification> {
  const res = await apiFetch('/api/integrations/command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      command,
      todayIso: getTodayIso(),
    }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Failed to classify command.'));
  }
  return (await res.json()) as UniversalCommandClassification;
}
