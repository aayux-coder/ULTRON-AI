import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Calendar,
  CheckCircle2,
  Compass,
  Edit3,
  ExternalLink,
  Loader2,
  Mail,
  MapPin,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Timer,
  Trash2,
  Unlink,
  Youtube,
} from 'lucide-react';
import type {
  AuthUserProfile,
  FocusClockMode,
  FocusClockState,
  GmailMessageDetail,
  GmailPreview,
  GoogleCalendarEvent,
  GooglePlaceItem,
  IntegrationsHealthResponse,
  ToastItem,
  YouTubeVideoItem,
} from '../types/ultron';
import {
  classifyUniversalCommand,
  createCalendarEvent,
  deleteCalendarEvent,
  disconnectGoogleService,
  draftGmailWithUltron,
  fetchCalendarEvents,
  readGmailMessage,
  searchGmailMessages,
  searchGooglePlaces,
  searchNearbyPlaces,
  searchYouTubeVideos,
  sendGmailMessage,
  startGoogleOAuth,
  updateCalendarEvent,
} from '../services/googleIntegrationsApi';
import { formatClockDisplay } from '../hooks/useFocusClock';
import { getTodayIso } from '../utils/taskHelpers';
import {
  CalendarConfirmModal,
  CalendarDeleteModal,
  GmailComposeModal,
  GmailReaderModal,
  YouTubePlayerModal,
  type CalendarDraftInput,
} from './integrations/GoogleAppsModals';

interface GoogleAppsPageProps {
  user: AuthUserProfile;
  userName: string;
  integrationsHealth: IntegrationsHealthResponse;
  onRefreshIntegrations: () => Promise<void>;
  onCalendarEventsLoaded: (events: GoogleCalendarEvent[]) => void;
  focusClock: {
    state: FocusClockState;
    switchMode: (mode: FocusClockMode) => void;
    setPomodoroPhase: (phase: 'focus' | 'break') => void;
    setCustomMinutes: (minutes: number) => void;
    setAlarmTime: (time: string) => void;
    start: () => void;
    startFocusMinutes: (minutes: number) => void;
    pause: () => void;
    resume: () => void;
    reset: () => void;
    dismiss: () => void;
    requestNotificationPermission: () => Promise<void>;
  };
  onSuggestAddTask: (title: string) => void;
  onOpenScheduleBuilder: () => void;
  onNotify: (type: ToastItem['type'], title: string, message?: string) => void;
}

const UNIVERSAL_EXAMPLES = [
  'Show my Calendar events tomorrow.',
  'Create a meeting with Rahul on Friday at 5 PM.',
  'Search Gmail for project presentation emails.',
  'Draft an email to my teacher.',
  'Search YouTube for React tutorials.',
  'Find coffee shops near Jaipur.',
  'Start a 25-minute focus timer.',
];

function StatusPill({ connected, configured }: { connected: boolean; configured: boolean }) {
  if (connected) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#aa88ff]/45 bg-[#aa88ff]/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#4f2db3] dark:text-[#d7c8ff]">
        <CheckCircle2 className="h-3 w-3 text-[#aa88ff]" />
        Connected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-[3px] border border-black/15 bg-black/5 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:border-[#2a2a2a] dark:bg-white/[0.04] dark:text-[#8a8a8a]">
      <AlertCircle className="h-3 w-3 opacity-75" />
      {configured ? 'Not Connected' : 'Setup Needed'}
    </span>
  );
}

export const GoogleAppsPage: React.FC<GoogleAppsPageProps> = ({
  user,
  userName,
  integrationsHealth,
  onRefreshIntegrations,
  onCalendarEventsLoaded,
  focusClock,
  onSuggestAddTask,
  onOpenScheduleBuilder,
  onNotify,
}) => {
  // Universal search state
  const [universalQuery, setUniversalQuery] = useState('');
  const [isClassifying, setIsClassifying] = useState(false);

  // Calendar state
  const [calendarEvents, setCalendarEvents] = useState<GoogleCalendarEvent[]>([]);
  const [calendarSearch, setCalendarSearch] = useState('');
  const [isLoadingCalendar, setIsLoadingCalendar] = useState(false);
  const [calendarDraft, setCalendarDraft] = useState<CalendarDraftInput | null>(null);
  const [isSavingCalendar, setIsSavingCalendar] = useState(false);
  const [eventToDelete, setEventToDelete] = useState<GoogleCalendarEvent | null>(null);
  const [isDeletingEvent, setIsDeletingEvent] = useState(false);

  // Gmail state
  const [gmailQuery, setGmailQuery] = useState('');
  const [gmailPreviews, setGmailPreviews] = useState<GmailPreview[]>([]);
  const [isLoadingGmail, setIsLoadingGmail] = useState(false);
  const [readingEmail, setReadingEmail] = useState<GmailMessageDetail | null>(null);
  const [isLoadingEmailBody, setIsLoadingEmailBody] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [composePrefill, setComposePrefill] = useState({ prompt: '', to: '', subject: '' });
  const [isDraftingEmail, setIsDraftingEmail] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  // YouTube state
  const [youtubeQuery, setYoutubeQuery] = useState('');
  const [youtubeResults, setYoutubeResults] = useState<YouTubeVideoItem[]>([]);
  const [isSearchingYouTube, setIsSearchingYouTube] = useState(false);
  const [activeVideo, setActiveVideo] = useState<YouTubeVideoItem | null>(null);

  // Maps state
  const [mapsQuery, setMapsQuery] = useState('');
  const [placesResults, setPlacesResults] = useState<GooglePlaceItem[]>([]);
  const [isSearchingMaps, setIsSearchingMaps] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  // OAuth popup listener
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as {
        type?: string;
        success?: boolean;
        service?: string;
        message?: string;
      };
      if (data?.type !== 'ULTRON_GOOGLE_OAUTH_COMPLETE') return;
      void onRefreshIntegrations();
      if (data.success) {
        onNotify('success', 'Google Service Connected', data.message);
      } else {
        onNotify('warning', 'Google Authorization Incomplete', data.message);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onNotify, onRefreshIntegrations]);

  const loadCalendarEvents = useCallback(
    async (queryStr?: string) => {
      if (!integrationsHealth.calendar.connected) return;
      setIsLoadingCalendar(true);
      try {
        const events = await fetchCalendarEvents({
          uid: user.uid,
          q: queryStr,
          timeMin: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
        });
        setCalendarEvents(events);
        onCalendarEventsLoaded(events);
      } catch (err) {
        onNotify(
          'error',
          'Calendar Error',
          err instanceof Error ? err.message : 'Unable to load Calendar events.',
        );
      } finally {
        setIsLoadingCalendar(false);
      }
    },
    [integrationsHealth.calendar.connected, onCalendarEventsLoaded, onNotify, user.uid],
  );

  const loadGmailSearch = useCallback(
    async (queryStr: string) => {
      if (!integrationsHealth.gmail.connected) return;
      setIsLoadingGmail(true);
      try {
        const list = await searchGmailMessages(user.uid, queryStr);
        setGmailPreviews(list);
      } catch (err) {
        onNotify(
          'error',
          'Gmail Error',
          err instanceof Error ? err.message : 'Unable to search Gmail.',
        );
      } finally {
        setIsLoadingGmail(false);
      }
    },
    [integrationsHealth.gmail.connected, onNotify, user.uid],
  );

  // Load initial events / messages if connected
  useEffect(() => {
    if (integrationsHealth.calendar.connected) {
      void loadCalendarEvents();
    } else {
      setCalendarEvents([]);
      onCalendarEventsLoaded([]);
    }
  }, [integrationsHealth.calendar.connected, loadCalendarEvents, onCalendarEventsLoaded]);

  useEffect(() => {
    if (integrationsHealth.gmail.connected) {
      void loadGmailSearch('');
    } else {
      setGmailPreviews([]);
    }
  }, [integrationsHealth.gmail.connected, loadGmailSearch]);

  const handleOAuthConnect = async (service: 'calendar' | 'gmail') => {
    try {
      const { authUrl } = await startGoogleOAuth(service, user.uid);
      const popup = window.open(
        authUrl,
        `ultron-oauth-${service}`,
        'width=520,height=680,resizable=yes,scrollbars=yes',
      );
      if (!popup) {
        window.location.href = authUrl;
      }
    } catch (err) {
      onNotify(
        'error',
        'OAuth Setup Required',
        err instanceof Error ? err.message : 'Unable to initiate Google OAuth.',
      );
    }
  };

  const handleDisconnect = async (service: 'calendar' | 'gmail') => {
    try {
      await disconnectGoogleService(service, user.uid);
      await onRefreshIntegrations();
      onNotify(
        'info',
        `${service === 'calendar' ? 'Google Calendar' : 'Gmail'} Disconnected`,
      );
    } catch (err) {
      onNotify(
        'error',
        'Disconnect Failed',
        err instanceof Error ? err.message : 'Could not disconnect service.',
      );
    }
  };

  const handleRunYouTubeSearch = async (query: string) => {
    const clean = query.trim();
    if (!clean) return;
    setIsSearchingYouTube(true);
    try {
      const items = await searchYouTubeVideos(clean);
      setYoutubeResults(items);
    } catch (err) {
      onNotify(
        'error',
        'YouTube Search Error',
        err instanceof Error ? err.message : 'Could not search YouTube.',
      );
    } finally {
      setIsSearchingYouTube(false);
    }
  };

  const handleRunMapsSearch = async (query: string) => {
    const clean = query.trim();
    if (!clean) return;
    setLocationError(null);
    setIsSearchingMaps(true);
    try {
      const places = await searchGooglePlaces({ query: clean });
      setPlacesResults(places);
    } catch (err) {
      onNotify(
        'error',
        'Google Maps Error',
        err instanceof Error ? err.message : 'Could not search places.',
      );
    } finally {
      setIsSearchingMaps(false);
    }
  };

  const handleNearMeSearch = (optionalQuery?: string) => {
    setLocationError(null);
    if (!('geolocation' in navigator)) {
      setLocationError('Geolocation is not supported in this browser. Search by city name instead.');
      return;
    }

    setIsSearchingMaps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const places = await searchNearbyPlaces({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            query: optionalQuery?.trim() || mapsQuery.trim() || undefined,
          });
          setPlacesResults(places);
        } catch (err) {
          onNotify(
            'error',
            'Nearby Search Error',
            err instanceof Error ? err.message : 'Could not search nearby places.',
          );
        } finally {
          setIsSearchingMaps(false);
        }
      },
      () => {
        setIsSearchingMaps(false);
        setLocationError(
          'Location permission was denied. Enter a city or neighborhood in the search box instead.',
        );
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  };

  const handleUniversalCommand = async (rawCommand: string) => {
    const cmd = rawCommand.trim();
    if (!cmd) return;
    setIsClassifying(true);
    try {
      const parsed = await classifyUniversalCommand(cmd);

      switch (parsed.intent) {
        case 'focus_timer': {
          const mins = Math.max(1, Math.min(180, parsed.durationMinutes || 25));
          focusClock.startFocusMinutes(mins);
          onNotify('success', 'ULTRON Focus Clock Started', `${mins}-minute timer running.`);
          break;
        }
        case 'youtube_search': {
          const q = parsed.query || cmd;
          setYoutubeQuery(q);
          if (!integrationsHealth.youtube.configured) {
            onNotify('warning', 'YouTube Setup Needed', integrationsHealth.youtube.message);
            break;
          }
          await handleRunYouTubeSearch(q);
          break;
        }
        case 'maps_nearby': {
          const q = parsed.query || 'coffee shops';
          setMapsQuery(q);
          if (!integrationsHealth.maps.configured) {
            onNotify('warning', 'Google Maps Setup Needed', integrationsHealth.maps.message);
            break;
          }
          handleNearMeSearch(q);
          break;
        }
        case 'maps_search': {
          const q = parsed.query || cmd;
          setMapsQuery(q);
          if (!integrationsHealth.maps.configured) {
            onNotify('warning', 'Google Maps Setup Needed', integrationsHealth.maps.message);
            break;
          }
          await handleRunMapsSearch(q);
          break;
        }
        case 'gmail_search': {
          const q = parsed.query || '';
          setGmailQuery(q);
          if (!integrationsHealth.gmail.connected) {
            onNotify('warning', 'Connect Gmail First', 'Authorize Gmail to search your threads.');
            break;
          }
          await loadGmailSearch(q);
          break;
        }
        case 'gmail_draft': {
          setComposePrefill({
            prompt: cmd,
            to: parsed.recipient || '',
            subject: parsed.subject || '',
          });
          setComposeOpen(true);
          break;
        }
        case 'calendar_list': {
          if (!integrationsHealth.calendar.connected) {
            onNotify(
              'warning',
              'Connect Google Calendar First',
              'Authorize Google Calendar to view events.',
            );
            break;
          }
          setCalendarSearch(parsed.query || '');
          await loadCalendarEvents(parsed.query || undefined);
          break;
        }
        case 'calendar_create': {
          if (!integrationsHealth.calendar.connected) {
            onNotify(
              'warning',
              'Connect Google Calendar First',
              'Authorize Google Calendar before creating events.',
            );
            break;
          }
          setCalendarDraft({
            summary: parsed.title || cmd,
            date: parsed.date || getTodayIso(),
            startTime: parsed.startTime || '17:00',
            endTime: parsed.endTime || '18:00',
            location: '',
            description: parsed.attendee ? `With ${parsed.attendee}` : '',
            attendeeEmail:
              parsed.attendee && parsed.attendee.includes('@') ? parsed.attendee : '',
          });
          break;
        }
        default: {
          onNotify('info', 'Command Classified', 'Choose an integration card below to proceed.');
        }
      }
    } catch (err) {
      onNotify(
        'error',
        'Universal Search Error',
        err instanceof Error ? err.message : 'Unable to process command.',
      );
    } finally {
      setIsClassifying(false);
    }
  };

  const handleConfirmCalendarSave = async (finalDraft: CalendarDraftInput) => {
    setIsSavingCalendar(true);
    try {
      const startIso = new Date(`${finalDraft.date}T${finalDraft.startTime}:00`).toISOString();
      const endIso = new Date(`${finalDraft.date}T${finalDraft.endTime}:00`).toISOString();

      if (finalDraft.eventId) {
        await updateCalendarEvent({
          uid: user.uid,
          eventId: finalDraft.eventId,
          summary: finalDraft.summary,
          start: startIso,
          end: endIso,
          description: finalDraft.description,
          location: finalDraft.location,
          confirmed: true,
        });
        onNotify('success', 'Calendar Event Updated', finalDraft.summary);
      } else {
        await createCalendarEvent({
          uid: user.uid,
          summary: finalDraft.summary,
          start: startIso,
          end: endIso,
          description: finalDraft.description,
          location: finalDraft.location,
          attendees: finalDraft.attendeeEmail ? [finalDraft.attendeeEmail] : undefined,
          confirmed: true,
        });
        onNotify('success', 'Calendar Event Created', finalDraft.summary);
      }

      setCalendarDraft(null);
      await loadCalendarEvents(calendarSearch || undefined);
    } catch (err) {
      onNotify(
        'error',
        'Calendar Action Failed',
        err instanceof Error ? err.message : 'Could not save event.',
      );
    } finally {
      setIsSavingCalendar(false);
    }
  };

  const handleConfirmDeleteEvent = async (ev: GoogleCalendarEvent) => {
    setIsDeletingEvent(true);
    try {
      await deleteCalendarEvent({ uid: user.uid, eventId: ev.id, confirmed: true });
      onNotify('info', 'Calendar Event Deleted', ev.summary);
      setEventToDelete(null);
      await loadCalendarEvents(calendarSearch || undefined);
    } catch (err) {
      onNotify(
        'error',
        'Delete Failed',
        err instanceof Error ? err.message : 'Could not delete event.',
      );
    } finally {
      setIsDeletingEvent(false);
    }
  };

  const handleOpenEmail = async (preview: GmailPreview) => {
    setIsLoadingEmailBody(true);
    setReadingEmail(null);
    try {
      const detail = await readGmailMessage(user.uid, preview.id);
      setReadingEmail(detail);
    } catch (err) {
      onNotify(
        'error',
        'Unable to Open Email',
        err instanceof Error ? err.message : 'Could not load email.',
      );
    } finally {
      setIsLoadingEmailBody(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Page Title */}
      <div>
        <h1 className="font-pixel text-3xl text-[#16161c] dark:text-[#dddddd]">
          Google Apps
        </h1>
        <p className="mt-1.5 font-mono text-xs text-[#5a5a66] dark:text-[#8a8a8a]">
          Connect official Google Workspace & Cloud services or control ULTRON’s native Focus Clock.
        </p>
      </div>

      {/* Universal Google Command Bar */}
      <section className="glass-panel rounded-md p-4 sm:p-5 space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleUniversalCommand(universalQuery);
          }}
          className="axon-composer flex items-center gap-2 p-2 pl-4"
        >
          <Search className="h-4 w-4 shrink-0 text-[#aa88ff]" />
          <input
            type="text"
            value={universalQuery}
            onChange={(e) => setUniversalQuery(e.target.value)}
            placeholder="Search Google apps or ask ULTRON to take action…"
            className="w-full bg-transparent py-1.5 font-mono text-xs text-[#16161c] placeholder:text-[#8a8a8a] focus:outline-none dark:text-[#dddddd] dark:placeholder:text-[#8a8a8a] sm:text-sm"
          />
          <button
            type="submit"
            disabled={isClassifying || !universalQuery.trim()}
            className="axon-btn-primary inline-flex shrink-0 items-center gap-1.5 px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider disabled:opacity-45"
          >
            {isClassifying ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>Run</span>
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {UNIVERSAL_EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setUniversalQuery(example);
                void handleUniversalCommand(example);
              }}
              className="axon-chip px-2.5 py-1 font-mono text-[10px]"
            >
              {example}
            </button>
          ))}
        </div>
      </section>

      {/* 5 Integration Modules Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 1. GOOGLE CALENDAR CARD */}
        <section className="glass-panel rounded-md p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-[4px] border border-black/15 bg-white/80 dark:border-[#2a2a2a] dark:bg-[#0d0d13]">
                <Calendar className="h-5 w-5 text-[#aa88ff]" />
              </div>
              <div>
                <h2 className="font-mono text-sm font-semibold uppercase tracking-wider text-[#16161c] dark:text-[#dddddd]">
                  Google Calendar
                </h2>
                <StatusPill
                  connected={integrationsHealth.calendar.connected}
                  configured={integrationsHealth.calendar.configured}
                />
              </div>
            </div>

            {integrationsHealth.calendar.connected ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCalendarDraft({
                      summary: '',
                      date: getTodayIso(),
                      startTime: '17:00',
                      endTime: '18:00',
                      location: '',
                      description: '',
                      attendeeEmail: '',
                    })
                  }
                  className="axon-btn-primary inline-flex items-center gap-1 px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Event
                </button>
                <button
                  type="button"
                  onClick={() => void handleDisconnect('calendar')}
                  className="axon-chip inline-flex items-center gap-1 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider hover:border-rose-400/50 hover:text-rose-500 dark:hover:text-rose-300"
                >
                  <Unlink className="h-3 w-3" />
                  Disconnect
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!integrationsHealth.calendar.configured}
                onClick={() => void handleOAuthConnect('calendar')}
                className="axon-btn-primary px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider disabled:cursor-not-allowed disabled:opacity-45"
              >
                Connect Google Calendar
              </button>
            )}
          </div>

          {!integrationsHealth.calendar.configured && (
            <p className="rounded-xl border border-black/10 bg-black/5 p-3 text-xs text-neutral-700 dark:border-white/12 dark:bg-white/[0.04] dark:text-neutral-300">
              {integrationsHealth.calendar.message}
            </p>
          )}

          {integrationsHealth.calendar.connected && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void loadCalendarEvents(calendarSearch);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={calendarSearch}
                  onChange={(e) => setCalendarSearch(e.target.value)}
                  placeholder="Search events by title or attendee..."
                  className="w-full rounded-full border border-black/15 bg-white/80 px-3.5 py-1.5 text-xs text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/55 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={isLoadingCalendar}
                  className="rounded-full border border-black/15 bg-white/80 px-3.5 py-1.5 text-xs font-medium text-neutral-900 dark:border-white/16 dark:bg-white/[0.08] dark:text-white"
                >
                  {isLoadingCalendar ? '...' : 'Search'}
                </button>
              </form>

              <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                {calendarEvents.length === 0 ? (
                  <p className="py-4 text-center text-xs text-neutral-500 dark:text-neutral-400">
                    No upcoming events found.
                  </p>
                ) : (
                  calendarEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-black/10 bg-white/60 px-3.5 py-2.5 dark:border-white/12 dark:bg-white/[0.04]"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-neutral-950 dark:text-white">
                          {ev.summary}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-neutral-600 dark:text-neutral-400">
                          {ev.allDay
                            ? `${ev.start} (All day)`
                            : new Date(ev.start).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit',
                              })}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const startDt = ev.start.includes('T')
                              ? new Date(ev.start)
                              : new Date(`${ev.start}T09:00:00`);
                            const endDt = ev.end.includes('T')
                              ? new Date(ev.end)
                              : new Date(`${ev.end}T10:00:00`);
                            setCalendarDraft({
                              eventId: ev.id,
                              summary: ev.summary,
                              date: startDt.toISOString().slice(0, 10),
                              startTime: `${String(startDt.getHours()).padStart(2, '0')}:${String(
                                startDt.getMinutes(),
                              ).padStart(2, '0')}`,
                              endTime: `${String(endDt.getHours()).padStart(2, '0')}:${String(
                                endDt.getMinutes(),
                              ).padStart(2, '0')}`,
                              location: ev.location || '',
                              description: ev.description || '',
                              attendeeEmail: ev.attendees?.[0] || '',
                            });
                          }}
                          className="rounded-full p-1.5 text-neutral-600 hover:bg-black/10 dark:text-neutral-300 dark:hover:bg-white/10"
                          title="Edit event"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEventToDelete(ev)}
                          className="rounded-full p-1.5 text-neutral-600 hover:text-rose-700 dark:text-neutral-300 dark:hover:text-[#f3b8d0]"
                          title="Delete event"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </section>

        {/* 2. GMAIL CARD */}
        <section className="glass-panel rounded-md p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-[4px] border border-black/15 bg-white/80 dark:border-[#2a2a2a] dark:bg-[#0d0d13]">
                <Mail className="h-5 w-5 text-[#aa88ff]" />
              </div>
              <div>
                <h2 className="font-mono text-sm font-semibold uppercase tracking-wider text-[#16161c] dark:text-[#dddddd]">
                  Gmail
                </h2>
                <StatusPill
                  connected={integrationsHealth.gmail.connected}
                  configured={integrationsHealth.gmail.configured}
                />
              </div>
            </div>

            {integrationsHealth.gmail.connected ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setComposePrefill({ prompt: '', to: '', subject: '' });
                    setComposeOpen(true);
                  }}
                  className="axon-btn-primary inline-flex items-center gap-1 px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Compose with ULTRON
                </button>
                <button
                  type="button"
                  onClick={() => void handleDisconnect('gmail')}
                  className="axon-chip inline-flex items-center gap-1 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider hover:border-rose-400/50 hover:text-rose-500 dark:hover:text-rose-300"
                >
                  <Unlink className="h-3 w-3" />
                  Disconnect
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!integrationsHealth.gmail.configured}
                onClick={() => void handleOAuthConnect('gmail')}
                className="axon-btn-primary px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider disabled:cursor-not-allowed disabled:opacity-45"
              >
                Connect Gmail
              </button>
            )}
          </div>

          {!integrationsHealth.gmail.configured && (
            <p className="rounded-xl border border-black/10 bg-black/5 p-3 text-xs text-neutral-700 dark:border-white/12 dark:bg-white/[0.04] dark:text-neutral-300">
              {integrationsHealth.gmail.message}
            </p>
          )}

          {integrationsHealth.gmail.connected && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void loadGmailSearch(gmailQuery);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={gmailQuery}
                  onChange={(e) => setGmailQuery(e.target.value)}
                  placeholder="Search Gmail by sender, subject, or keyword..."
                  className="w-full rounded-full border border-black/15 bg-white/80 px-3.5 py-1.5 text-xs text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/55 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={isLoadingGmail}
                  className="rounded-full border border-black/15 bg-white/80 px-3.5 py-1.5 text-xs font-medium text-neutral-900 dark:border-white/16 dark:bg-white/[0.08] dark:text-white"
                >
                  {isLoadingGmail ? '...' : 'Search'}
                </button>
              </form>

              <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                {gmailPreviews.length === 0 ? (
                  <p className="py-4 text-center text-xs text-neutral-500 dark:text-neutral-400">
                    No matching email threads.
                  </p>
                ) : (
                  gmailPreviews.map((msg) => (
                    <button
                      key={msg.id}
                      type="button"
                      onClick={() => void handleOpenEmail(msg)}
                      className="w-full rounded-xl border border-black/10 bg-white/60 px-3.5 py-2.5 text-left transition hover:bg-white/90 dark:border-white/12 dark:bg-white/[0.04] dark:hover:bg-white/[0.08]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-neutral-950 dark:text-white">
                          {msg.subject}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-neutral-500">
                          {msg.date.slice(0, 16)}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] font-medium text-neutral-600 dark:text-[#c8b6ff]">
                        {msg.from}
                      </div>
                      <p className="mt-1 line-clamp-1 text-[11px] text-neutral-600 dark:text-neutral-400">
                        {msg.snippet}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </>
          )}
        </section>

        {/* 3. YOUTUBE CARD */}
        <section className="glass-panel rounded-md p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-[4px] border border-black/15 bg-white/80 dark:border-[#2a2a2a] dark:bg-[#0d0d13]">
                <Youtube className="h-5 w-5 text-[#aa88ff]" />
              </div>
              <div>
                <h2 className="font-mono text-sm font-semibold uppercase tracking-wider text-[#16161c] dark:text-[#dddddd]">
                  YouTube
                </h2>
                <StatusPill
                  connected={integrationsHealth.youtube.connected}
                  configured={integrationsHealth.youtube.configured}
                />
              </div>
            </div>
          </div>

          {!integrationsHealth.youtube.configured ? (
            <p className="rounded-xl border border-black/10 bg-black/5 p-3 text-xs text-neutral-700 dark:border-white/12 dark:bg-white/[0.04] dark:text-neutral-300">
              {integrationsHealth.youtube.message}
            </p>
          ) : (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleRunYouTubeSearch(youtubeQuery);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={youtubeQuery}
                  onChange={(e) => setYoutubeQuery(e.target.value)}
                  placeholder="Search embeddable YouTube tutorials..."
                  className="w-full rounded-full border border-black/15 bg-white/80 px-3.5 py-1.5 text-xs text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/55 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={isSearchingYouTube || !youtubeQuery.trim()}
                  className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-neutral-950 shadow-sm ring-1 ring-black/10 hover:bg-neutral-100 disabled:opacity-50"
                >
                  {isSearchingYouTube ? '...' : 'Search'}
                </button>
              </form>

              <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                {youtubeResults.length === 0 ? (
                  <p className="py-4 text-center text-xs text-neutral-500 dark:text-neutral-400">
                    Search above to preview embeddable videos in ULTRON.
                  </p>
                ) : (
                  youtubeResults.map((vid) => (
                    <div
                      key={vid.videoId}
                      className="flex gap-3 rounded-xl border border-black/10 bg-white/60 p-2.5 dark:border-white/12 dark:bg-white/[0.04]"
                    >
                      {vid.thumbnailUrl && (
                        <img
                          src={vid.thumbnailUrl}
                          alt={vid.title}
                          className="h-16 w-28 shrink-0 rounded-lg object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="line-clamp-1 text-xs font-semibold text-neutral-950 dark:text-white">
                          {vid.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-neutral-600 dark:text-neutral-400">
                          {vid.channelTitle} •{' '}
                          {vid.publishedAt ? vid.publishedAt.slice(0, 10) : ''}
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveVideo(vid)}
                            className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-neutral-950 shadow-sm ring-1 ring-black/10"
                          >
                            <Play className="h-2.5 w-2.5 fill-current" />
                            Watch In App
                          </button>
                          <a
                            href={vid.watchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] font-medium text-neutral-600 hover:underline dark:text-neutral-300"
                          >
                            Open in YouTube
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </section>

        {/* 4. GOOGLE MAPS CARD */}
        <section className="glass-panel rounded-md p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-[4px] border border-black/15 bg-white/80 dark:border-[#2a2a2a] dark:bg-[#0d0d13]">
                <MapPin className="h-5 w-5 text-[#aa88ff]" />
              </div>
              <div>
                <h2 className="font-mono text-sm font-semibold uppercase tracking-wider text-[#16161c] dark:text-[#dddddd]">
                  Google Maps
                </h2>
                <StatusPill
                  connected={integrationsHealth.maps.connected}
                  configured={integrationsHealth.maps.configured}
                />
              </div>
            </div>
          </div>

          {!integrationsHealth.maps.configured ? (
            <p className="rounded-xl border border-black/10 bg-black/5 p-3 text-xs text-neutral-700 dark:border-white/12 dark:bg-white/[0.04] dark:text-neutral-300">
              {integrationsHealth.maps.message}
            </p>
          ) : (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleRunMapsSearch(mapsQuery);
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  value={mapsQuery}
                  onChange={(e) => setMapsQuery(e.target.value)}
                  placeholder="e.g., Best hospitals in Jaipur"
                  className="min-w-[180px] flex-1 rounded-full border border-black/15 bg-white/80 px-3.5 py-1.5 text-xs text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/55 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={isSearchingMaps || !mapsQuery.trim()}
                  className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-neutral-950 shadow-sm ring-1 ring-black/10 hover:bg-neutral-100 disabled:opacity-50"
                >
                  {isSearchingMaps ? '...' : 'Search'}
                </button>
                <button
                  type="button"
                  disabled={isSearchingMaps}
                  onClick={() => handleNearMeSearch()}
                  className="inline-flex items-center gap-1 rounded-full border border-black/15 bg-white/80 px-3 py-1.5 text-xs font-medium text-neutral-900 dark:border-white/16 dark:bg-white/[0.08] dark:text-white"
                >
                  <Compass className="h-3.5 w-3.5 text-[#c8b6ff]" />
                  Near me
                </button>
              </form>

              {locationError && (
                <p className="rounded-xl border border-[#f3b8d0]/50 bg-[#f3b8d0]/15 p-2.5 text-xs text-rose-800 dark:text-[#f7c8db]">
                  {locationError}
                </p>
              )}

              <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                {placesResults.length === 0 ? (
                  <p className="py-4 text-center text-xs text-neutral-500 dark:text-neutral-400">
                    Search places by text or click “Near me” to use browser location.
                  </p>
                ) : (
                  placesResults.map((place) => (
                    <div
                      key={place.id}
                      className="rounded-xl border border-black/10 bg-white/60 p-3 dark:border-white/12 dark:bg-white/[0.04]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-neutral-950 dark:text-white">
                            {place.name}
                          </div>
                          <div className="mt-0.5 text-[11px] text-neutral-600 dark:text-neutral-400">
                            {place.address}
                          </div>
                        </div>

                        {place.openNow !== null && (
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              place.openNow
                                ? 'bg-emerald-400/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-[#f3b8d0]/20 text-rose-800 dark:text-[#f7c8db]'
                            }`}
                          >
                            {place.openNow ? 'Open' : 'Closed'}
                          </span>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-[11px] text-neutral-600 dark:text-neutral-300">
                          {place.rating !== null && (
                            <span className="inline-flex items-center gap-1">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              {place.rating.toFixed(1)}
                              {place.userRatingCount
                                ? ` (${place.userRatingCount})`
                                : ''}
                            </span>
                          )}
                          {place.category && <span>• {place.category}</span>}
                        </div>

                        <a
                          href={place.googleMapsUri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[10px] font-semibold text-neutral-950 shadow-sm ring-1 ring-black/10"
                        >
                          Open in Google Maps
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </section>

        {/* 5. ULTRON FOCUS CLOCK CARD (Native ULTRON Feature) */}
        <section className="glass-panel rounded-md p-5 sm:p-6 space-y-4 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-[4px] border border-black/15 bg-white/80 dark:border-[#2a2a2a] dark:bg-[#0d0d13]">
                <Timer className="h-5 w-5 text-[#aa88ff]" />
              </div>
              <div>
                <h2 className="font-mono text-sm font-semibold uppercase tracking-wider text-[#16161c] dark:text-[#dddddd]">
                  ULTRON Focus Clock
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#aa88ff]/45 bg-[#aa88ff]/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#4f2db3] dark:text-[#d7c8ff]">
                  Native ULTRON Module
                </span>
              </div>
            </div>

            {focusClock.state.notificationPermission !== 'unsupported' && (
              <button
                type="button"
                onClick={() => void focusClock.requestNotificationPermission()}
                className="axon-chip inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider"
              >
                <Bell className="h-3.5 w-3.5 text-[#aa88ff]" />
                {focusClock.state.notificationPermission === 'granted'
                  ? 'Notifications Enabled'
                  : 'Enable Notifications'}
              </button>
            )}
          </div>

          {/* Mode Tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'pomodoro', label: 'Pomodoro (25/5)' },
                { id: 'countdown', label: 'Custom Countdown' },
                { id: 'stopwatch', label: 'Stopwatch' },
                { id: 'alarm', label: 'Alarm' },
              ] as Array<{ id: FocusClockMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => focusClock.switchMode(m.id)}
                className={`rounded-[4px] border px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition ${
                  focusClock.state.mode === m.id
                    ? 'border-[#aa88ff] bg-[#aa88ff]/18 font-semibold text-[#4f2db3] dark:text-[#d7c8ff]'
                    : 'axon-chip'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col items-center justify-between gap-5 rounded-[4px] border border-black/10 bg-white/55 p-5 sm:flex-row dark:border-[#2a2a2a] dark:bg-[#08080c]/75">
            <div className="text-center sm:text-left">
              <div className="font-mono text-5xl font-semibold tracking-tight text-[#16161c] dark:text-[#dddddd]">
                {focusClock.state.mode === 'alarm'
                  ? focusClock.state.alarmTime
                  : focusClock.state.mode === 'stopwatch'
                    ? formatClockDisplay(focusClock.state.stopwatchSeconds)
                    : formatClockDisplay(focusClock.state.remainingSeconds)}
              </div>

              {focusClock.state.mode === 'pomodoro' && (
                <div className="mt-2 flex items-center justify-center gap-2 sm:justify-start">
                  <button
                    type="button"
                    onClick={() => focusClock.setPomodoroPhase('focus')}
                    className={`rounded-[3px] px-3 py-1 font-mono text-[11px] font-semibold uppercase ${
                      focusClock.state.pomodoroPhase === 'focus'
                        ? 'bg-[#aa88ff]/22 text-[#4f2db3] dark:text-[#d7c8ff]'
                        : 'text-[#8a8a8a]'
                    }`}
                  >
                    25m Focus
                  </button>
                  <button
                    type="button"
                    onClick={() => focusClock.setPomodoroPhase('break')}
                    className={`rounded-[3px] px-3 py-1 font-mono text-[11px] font-semibold uppercase ${
                      focusClock.state.pomodoroPhase === 'break'
                        ? 'bg-rose-500/20 text-rose-700 dark:text-rose-200'
                        : 'text-[#8a8a8a]'
                    }`}
                  >
                    5m Break
                  </button>
                </div>
              )}

              {focusClock.state.mode === 'countdown' && (
                <div className="mt-2 flex items-center gap-2 font-mono text-xs">
                  <span>Minutes:</span>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={focusClock.state.customMinutes}
                    onChange={(e) => focusClock.setCustomMinutes(Number(e.target.value))}
                    className="w-20 rounded-[4px] border border-black/15 bg-white px-2.5 py-1 text-xs text-[#16161c] dark:border-[#2a2a2a] dark:bg-[#0b0b10] dark:text-[#dddddd]"
                  />
                </div>
              )}

              {focusClock.state.mode === 'alarm' && (
                <div className="mt-2 flex items-center gap-2 font-mono text-xs">
                  <span>Alarm Time:</span>
                  <input
                    type="time"
                    value={focusClock.state.alarmTime}
                    onChange={(e) => focusClock.setAlarmTime(e.target.value)}
                    className="rounded-[4px] border border-black/15 bg-white px-2.5 py-1 text-xs text-[#16161c] dark:border-[#2a2a2a] dark:bg-[#0b0b10] dark:text-[#dddddd]"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!focusClock.state.running ? (
                <button
                  type="button"
                  onClick={focusClock.start}
                  className="axon-btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  {focusClock.state.stopwatchSeconds > 0 ||
                  (focusClock.state.mode !== 'alarm' &&
                    focusClock.state.remainingSeconds <
                      (focusClock.state.mode === 'pomodoro'
                        ? 25 * 60
                        : focusClock.state.customMinutes * 60))
                    ? 'Resume'
                    : 'Start'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={focusClock.pause}
                  className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#aa88ff] bg-[#aa88ff]/20 px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#4f2db3] dark:text-[#d7c8ff]"
                >
                  <Pause className="h-3.5 w-3.5" />
                  Pause
                </button>
              )}

              <button
                type="button"
                onClick={focusClock.reset}
                className="axon-chip inline-flex items-center gap-1.5 px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>

              {(focusClock.state.alarmTriggered ||
                focusClock.state.completedSessionMessage) && (
                <button
                  type="button"
                  onClick={focusClock.dismiss}
                  className="rounded-[4px] border border-rose-400/50 bg-rose-500/20 px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-rose-800 dark:text-rose-200"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>

          {focusClock.state.completedSessionMessage && (
            <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-[#c8b6ff]/50 bg-[#c8b6ff]/15 p-3.5 text-xs sm:flex-row sm:items-center">
              <span className="font-medium text-neutral-900 dark:text-white">
                {focusClock.state.completedSessionMessage}
              </span>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSuggestAddTask('Follow-up from completed focus session');
                    focusClock.dismiss();
                  }}
                  className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-neutral-950 shadow-sm ring-1 ring-black/10"
                >
                  + Add Task
                </button>
                <button
                  type="button"
                  onClick={() => {
                    focusClock.dismiss();
                    onOpenScheduleBuilder();
                  }}
                  className="rounded-full border border-black/15 bg-white/80 px-3.5 py-1.5 text-xs font-medium text-neutral-900 dark:border-white/16 dark:bg-black/60 dark:text-white"
                >
                  Open Today’s Plan
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Modals */}
      <CalendarConfirmModal
        draft={calendarDraft}
        isSubmitting={isSavingCalendar}
        onClose={() => setCalendarDraft(null)}
        onConfirm={(d) => void handleConfirmCalendarSave(d)}
      />

      <CalendarDeleteModal
        event={eventToDelete}
        isDeleting={isDeletingEvent}
        onClose={() => setEventToDelete(null)}
        onConfirmDelete={(ev) => void handleConfirmDeleteEvent(ev)}
      />

      <GmailReaderModal
        message={readingEmail}
        isLoading={isLoadingEmailBody}
        onClose={() => {
          setReadingEmail(null);
          setIsLoadingEmailBody(false);
        }}
      />

      <GmailComposeModal
        isOpen={composeOpen}
        initialPrompt={composePrefill.prompt}
        initialTo={composePrefill.to}
        initialSubject={composePrefill.subject}
        isDrafting={isDraftingEmail}
        isSending={isSendingEmail}
        onClose={() => setComposeOpen(false)}
        onDraftWithUltron={async (prompt, to) => {
          setIsDraftingEmail(true);
          try {
            return await draftGmailWithUltron({ prompt, to, userName });
          } catch (err) {
            onNotify(
              'error',
              'Draft Failed',
              err instanceof Error ? err.message : 'Unable to draft email.',
            );
            return null;
          } finally {
            setIsDraftingEmail(false);
          }
        }}
        onSendConfirmed={async (payload) => {
          setIsSendingEmail(true);
          try {
            await sendGmailMessage({
              uid: user.uid,
              ...payload,
              confirmed: true,
            });
            setComposeOpen(false);
            onNotify('success', 'Email Sent', `Sent to ${payload.to}`);
            void loadGmailSearch(gmailQuery);
          } catch (err) {
            onNotify(
              'error',
              'Send Failed',
              err instanceof Error ? err.message : 'Unable to send email.',
            );
          } finally {
            setIsSendingEmail(false);
          }
        }}
      />

      <YouTubePlayerModal
        video={activeVideo}
        onClose={() => setActiveVideo(null)}
      />
    </div>
  );
};
