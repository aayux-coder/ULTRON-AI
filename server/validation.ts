export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskCategory =
  | 'work'
  | 'study'
  | 'personal'
  | 'health'
  | 'project'
  | 'errands';

export interface ValidatedTaskInput {
  intent: string;
  task_title: string;
  due_date: string | null;
  due_time: string | null;
  priority: TaskPriority;
  category: TaskCategory;
  estimated_minutes: number;
}

const VALID_PRIORITIES = new Set<TaskPriority>(['low', 'medium', 'high', 'urgent']);
const VALID_CATEGORIES = new Set<TaskCategory>([
  'work',
  'study',
  'personal',
  'health',
  'project',
  'errands',
]);

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isValidTime24(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function normalizePriority(raw: unknown): TaskPriority {
  if (typeof raw === 'string') {
    const lower = raw.trim().toLowerCase() as TaskPriority;
    if (VALID_PRIORITIES.has(lower)) return lower;
  }
  return 'medium';
}

export function normalizeCategory(raw: unknown): TaskCategory {
  if (typeof raw === 'string') {
    const lower = raw.trim().toLowerCase() as TaskCategory;
    if (VALID_CATEGORIES.has(lower)) return lower;
  }
  return 'personal';
}

export function validateExtractedTask(
  raw: Record<string, unknown> | null | undefined,
): { valid: true; data: ValidatedTaskInput } | { valid: false; reason: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, reason: 'Missing task payload.' };
  }

  const rawTitle = typeof raw.task_title === 'string' ? raw.task_title.trim() : '';
  const cleanedTitle = rawTitle.replace(/\s+/g, ' ').slice(0, 160);
  if (cleanedTitle.length < 2) {
    return { valid: false, reason: 'Task title is too short or missing.' };
  }

  let dueDate: string | null = null;
  if (typeof raw.due_date === 'string' && raw.due_date.trim() !== '') {
    const candidate = raw.due_date.trim();
    if (isValidIsoDate(candidate)) {
      dueDate = candidate;
    }
  }

  let dueTime: string | null = null;
  if (typeof raw.due_time === 'string' && raw.due_time.trim() !== '') {
    const candidate = raw.due_time.trim();
    if (isValidTime24(candidate)) {
      dueTime = candidate;
    }
  }

  let estimatedMinutes = 30;
  if (typeof raw.estimated_minutes === 'number' && Number.isFinite(raw.estimated_minutes)) {
    estimatedMinutes = Math.min(480, Math.max(5, Math.round(raw.estimated_minutes)));
  }

  return {
    valid: true,
    data: {
      intent: typeof raw.intent === 'string' && raw.intent.trim() ? raw.intent.trim() : 'add_task',
      task_title: cleanedTitle,
      due_date: dueDate,
      due_time: dueTime,
      priority: normalizePriority(raw.priority),
      category: normalizeCategory(raw.category),
      estimated_minutes: estimatedMinutes,
    },
  };
}

/**
 * Cleans assistant text before sending to ElevenLabs TTS:
 * - Removes code blocks, inline code, URLs, markdown symbols, headings, and JSON blocks.
 * - Keeps spoken output natural, concise, and free of raw technical artifacts.
 */
export function cleanTextForSpeech(input: string): string {
  if (!input || typeof input !== 'string') return '';

  let text = input;

  // Remove fenced code blocks completely
  text = text.replace(/```[\s\S]*?```/g, ' ');

  // Remove inline JSON-like objects that may appear accidentally
  text = text.replace(/\{[\s\S]*?"[a-zA-Z0-9_]+"[\s\S]*?\}/g, ' ');

  // Convert markdown links [label](url) -> label
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|www\.[^\s)]+)\)/gi, '$1');

  // Remove raw URLs
  text = text.replace(/https?:\/\/\S+|www\.\S+/gi, '');

  // Remove markdown headings (#, ##, etc.) at line start
  text = text.replace(/^#{1,6}\s+/gm, '');

  // Remove blockquotes and bullet markers
  text = text.replace(/^\s*[-*+•>]\s+/gm, '');
  text = text.replace(/^\s*\d+\.\s+/gm, '');

  // Remove inline code backticks and emphasis markers
  text = text.replace(/[`*_~]/g, '');

  // Remove leftover square brackets or pipe tables
  text = text.replace(/\|/g, ', ').replace(/[\[\]]/g, '');

  // Normalize line breaks into natural pauses
  text = text.replace(/\n{2,}/g, '. ').replace(/\n/g, ', ');

  // Collapse extra spaces and punctuation artifacts
  text = text
    .replace(/\s{2,}/g, ' ')
    .replace(/,\s*,+/g, ',')
    .replace(/\.\s*\.+/g, '.')
    .trim();

  // Keep voice responses concise for conversational delivery
  if (text.length > 650) {
    const truncated = text.slice(0, 650);
    const lastPeriod = Math.max(
      truncated.lastIndexOf('. '),
      truncated.lastIndexOf('! '),
      truncated.lastIndexOf('? '),
    );
    text = lastPeriod > 180 ? truncated.slice(0, lastPeriod + 1) : `${truncated.trim()}...`;
  }

  return text;
}
