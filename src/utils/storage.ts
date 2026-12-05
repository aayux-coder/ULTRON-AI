import type {
  ChatMessage,
  ScheduleBlock,
  ThemePreference,
  UltronSettings,
  UltronTask,
} from '../types/ultron';

const THEME_GLOBAL_KEY = 'ultron.theme.global.v1';

function scopedKey(uid: string | null | undefined, suffix: string): string {
  return `ultron.${uid || 'guest'}.${suffix}.v2`;
}

function localDateIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getSampleTasks(): UltronTask[] {
  const now = new Date().toISOString();
  const today = localDateIso(0);
  const tomorrow = localDateIso(1);

  return [
    {
      id: 'sample-1',
      title: 'Finalize quarterly architecture brief & slide deck',
      description: 'Review metrics and tighten executive summary before afternoon sync.',
      dueDate: today,
      dueTime: '14:00',
      priority: 'urgent',
      category: 'work',
      estimatedMinutes: 60,
      completed: false,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample-2',
      title: 'Submit AI systems milestone deliverable',
      description: 'Run final verification checks and upload documentation.',
      dueDate: today,
      dueTime: '17:00',
      priority: 'high',
      category: 'project',
      estimatedMinutes: 45,
      completed: false,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample-3',
      title: 'Review distributed systems lecture notes',
      description: 'Focus on consensus protocols and fault tolerance diagrams.',
      dueDate: tomorrow,
      dueTime: '11:00',
      priority: 'medium',
      category: 'study',
      estimatedMinutes: 40,
      completed: false,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample-4',
      title: 'Evening 30-minute conditioning & mobility session',
      description: 'Keep energy high between deep work blocks.',
      dueDate: today,
      dueTime: '18:30',
      priority: 'medium',
      category: 'health',
      estimatedMinutes: 30,
      completed: false,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export const DEFAULT_SETTINGS: UltronSettings = {
  userName: 'Commander',
  theme: 'dark',
  voiceEnabled: true,
  voiceVolume: 0.9,
  microphoneMode: 'wake-word',
  autoSpeakInDemo: true,
};

export function loadGlobalTheme(): ThemePreference {
  try {
    const raw = localStorage.getItem(THEME_GLOBAL_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
    return 'dark';
  } catch {
    return 'dark';
  }
}

export function saveGlobalTheme(theme: ThemePreference): void {
  try {
    localStorage.setItem(THEME_GLOBAL_KEY, theme);
  } catch {
    // ignore
  }
}

export function loadTasks(uid?: string | null): UltronTask[] {
  try {
    const raw = localStorage.getItem(scopedKey(uid, 'tasks'));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTasks(tasks: UltronTask[], uid?: string | null): void {
  try {
    localStorage.setItem(scopedKey(uid, 'tasks'), JSON.stringify(tasks));
  } catch {
    // ignore
  }
}

export function loadScheduleBlocks(uid?: string | null): ScheduleBlock[] {
  try {
    const raw = localStorage.getItem(scopedKey(uid, 'scheduleBlocks'));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveScheduleBlocks(blocks: ScheduleBlock[], uid?: string | null): void {
  try {
    localStorage.setItem(scopedKey(uid, 'scheduleBlocks'), JSON.stringify(blocks));
  } catch {
    // ignore
  }
}

export function loadChatHistory(uid?: string | null): ChatMessage[] {
  try {
    const raw = localStorage.getItem(scopedKey(uid, 'chat'));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveChatHistory(messages: ChatMessage[], uid?: string | null): void {
  try {
    localStorage.setItem(scopedKey(uid, 'chat'), JSON.stringify(messages.slice(-100)));
  } catch {
    // ignore
  }
}

export function loadSettings(uid?: string | null, fallbackName?: string): UltronSettings {
  try {
    const raw = localStorage.getItem(scopedKey(uid, 'settings'));
    if (!raw) {
      return {
        ...DEFAULT_SETTINGS,
        userName: fallbackName || DEFAULT_SETTINGS.userName,
        theme: loadGlobalTheme(),
      };
    }
    const parsed = JSON.parse(raw) as Partial<UltronSettings>;
    const theme: ThemePreference =
      parsed.theme === 'light' || parsed.theme === 'dark' || parsed.theme === 'system'
        ? parsed.theme
        : loadGlobalTheme();

    return {
      userName:
        typeof parsed.userName === 'string' && parsed.userName.trim()
          ? parsed.userName.trim()
          : fallbackName || DEFAULT_SETTINGS.userName,
      theme,
      voiceEnabled:
        typeof parsed.voiceEnabled === 'boolean'
          ? parsed.voiceEnabled
          : DEFAULT_SETTINGS.voiceEnabled,
      voiceVolume:
        typeof parsed.voiceVolume === 'number' && Number.isFinite(parsed.voiceVolume)
          ? Math.min(1, Math.max(0, parsed.voiceVolume))
          : DEFAULT_SETTINGS.voiceVolume,
      microphoneMode:
        parsed.microphoneMode === 'push-to-talk' ? 'push-to-talk' : 'wake-word',
      autoSpeakInDemo:
        typeof parsed.autoSpeakInDemo === 'boolean'
          ? parsed.autoSpeakInDemo
          : DEFAULT_SETTINGS.autoSpeakInDemo,
    };
  } catch {
    return {
      ...DEFAULT_SETTINGS,
      userName: fallbackName || DEFAULT_SETTINGS.userName,
      theme: loadGlobalTheme(),
    };
  }
}

export function saveSettings(settings: UltronSettings, uid?: string | null): void {
  try {
    saveGlobalTheme(settings.theme);
    localStorage.setItem(scopedKey(uid, 'settings'), JSON.stringify(settings));
  } catch {
    // ignore
  }
}
