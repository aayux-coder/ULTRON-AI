export type UltronState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

export type NavTab =
  | 'command-center'
  | 'chat'
  | 'tasks'
  | 'plan'
  | 'google-apps'
  | 'settings';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export type TaskCategory =
  | 'work'
  | 'study'
  | 'personal'
  | 'health'
  | 'project'
  | 'errands';

export interface UltronTask {
  id: string;
  title: string;
  description?: string;
  dueDate: string | null; // YYYY-MM-DD
  dueTime: string | null; // HH:MM (24h)
  priority: TaskPriority;
  category: TaskCategory;
  estimatedMinutes: number;
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExtractedTaskPayload {
  intent: string;
  task_title: string;
  due_date: string | null;
  due_time: string | null;
  priority: TaskPriority;
  category: TaskCategory;
  estimated_minutes: number;
}

export interface WebSource {
  title: string;
  url: string;
  domain: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  sources?: WebSource[];
  isError?: boolean;
  isDemo?: boolean;
  intent?: string;
  taskActionId?: string;
}

export type ScheduleCategory =
  | 'Study'
  | 'Assignment'
  | 'Meeting'
  | 'Personal'
  | 'Break'
  | 'Exercise'
  | 'Other';

export type ScheduleColor =
  | 'cyan'
  | 'violet'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'blue'
  | 'slate';

export type ScheduleRepeat = 'none' | 'daily' | 'weekly' | 'custom';

export interface ScheduleBlock {
  id: string;
  date: string; // YYYY-MM-DD anchor date
  startTime: string; // HH:MM (06:00 - 22:45)
  endTime: string;   // HH:MM (06:15 - 23:00)
  title: string;
  notes?: string;
  category: ScheduleCategory;
  color: ScheduleColor;
  priority: TaskPriority;
  repeat: ScheduleRepeat;
  repeatDays?: number[]; // 0=Sun..6=Sat for 'custom'
  source: 'manual' | 'ai';
  linkedTaskId?: string;
  completed?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ThemePreference = 'dark' | 'light' | 'system';

export type MicrophoneMode = 'wake-word' | 'push-to-talk';

export interface UltronSettings {
  userName: string;
  theme: ThemePreference;
  voiceEnabled: boolean;
  voiceVolume: number; // 0..1
  microphoneMode: MicrophoneMode;
  autoSpeakInDemo: boolean;
}

export interface AuthUserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
}

export type ServiceConnectionState =
  | 'unconfigured'
  | 'configured'
  | 'connected'
  | 'error';

export interface ApiStatus {
  geminiConfigured: boolean;
  elevenLabsConfigured: boolean;
  elevenLabsVoiceIdConfigured: boolean;
  demoMode: boolean;
  serverHealthy: boolean;
  geminiState: ServiceConnectionState;
  geminiMessage: string;
  elevenLabsState: ServiceConnectionState;
  elevenLabsMessage: string;
}

export interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message?: string;
}

export interface IntegrationServiceHealth {
  configured: boolean;
  connected: boolean;
  status: ServiceConnectionState;
  message: string;
  scopes?: string[];
}

export interface IntegrationsHealthResponse {
  serverHealthy: boolean;
  geminiConfigured: boolean;
  calendar: IntegrationServiceHealth;
  gmail: IntegrationServiceHealth;
  youtube: IntegrationServiceHealth;
  maps: IntegrationServiceHealth;
}

export interface GoogleCalendarEvent {
  id: string;
  summary: string;
  description?: string;
  location?: string;
  start: string;
  end: string;
  allDay: boolean;
  htmlLink?: string;
  attendees?: string[];
}

export interface GmailPreview {
  id: string;
  threadId: string;
  from: string;
  to?: string;
  subject: string;
  date: string;
  snippet: string;
}

export interface GmailMessageDetail extends GmailPreview {
  bodyText: string;
}

export interface YouTubeVideoItem {
  videoId: string;
  title: string;
  channelTitle: string;
  publishedAt: string;
  description: string;
  thumbnailUrl: string;
  watchUrl: string;
  embedUrl: string;
}

export interface GooglePlaceItem {
  id: string;
  name: string;
  address: string;
  rating: number | null;
  userRatingCount: number | null;
  openNow: boolean | null;
  category?: string;
  phone?: string;
  website?: string;
  googleMapsUri: string;
}

export type FocusClockMode = 'pomodoro' | 'countdown' | 'stopwatch' | 'alarm';
export type PomodoroPhase = 'focus' | 'break';

export interface FocusClockState {
  mode: FocusClockMode;
  pomodoroPhase: PomodoroPhase;
  running: boolean;
  remainingSeconds: number;
  customMinutes: number;
  stopwatchSeconds: number;
  alarmTime: string; // HH:MM
  alarmTriggered: boolean;
  completedSessionMessage: string | null;
  notificationPermission: NotificationPermission | 'unsupported';
}

