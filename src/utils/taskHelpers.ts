import type {
  ExtractedTaskPayload,
  TaskCategory,
  TaskPriority,
  UltronTask,
} from '../types/ultron';

const PRIORITY_RANK: Record<TaskPriority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const VALID_PRIORITIES = new Set<TaskPriority>(['low', 'medium', 'high', 'urgent']);
const VALID_CATEGORIES = new Set<TaskCategory>([
  'work',
  'study',
  'personal',
  'health',
  'project',
  'errands',
]);

export function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getGreeting(userName: string): string {
  const hour = new Date().getHours();
  const name = userName.trim() || 'Commander';
  if (hour < 12) return `Good morning, ${name}.`;
  if (hour < 17) return `Good afternoon, ${name}.`;
  return `Good evening, ${name}.`;
}

export function formatHeaderDate(): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());
}

export function formatFriendlyDate(isoDate: string | null): string {
  if (!isoDate) return 'No deadline';
  const today = getTodayIso();
  if (isoDate === today) return 'Today';

  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;

  const target = new Date(y, m - 1, d);
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (
    target.getFullYear() === tomorrow.getFullYear() &&
    target.getMonth() === tomorrow.getMonth() &&
    target.getDate() === tomorrow.getDate()
  ) {
    return 'Tomorrow';
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(target);
}

export function formatTime12h(time24: string | null): string {
  if (!time24) return '';
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatMessageTime(isoTimestamp: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(isoTimestamp));
  } catch {
    return '';
  }
}

export function sortByPriorityAndDeadline(a: UltronTask, b: UltronTask): number {
  if (a.completed !== b.completed) return a.completed ? 1 : -1;
  const pDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
  if (pDiff !== 0) return pDiff;
  if (a.dueDate && b.dueDate) {
    const dCmp = a.dueDate.localeCompare(b.dueDate);
    if (dCmp !== 0) return dCmp;
  } else if (a.dueDate) return -1;
  else if (b.dueDate) return 1;
  return 0;
}

export function sortByDeadline(a: UltronTask, b: UltronTask): number {
  if (a.completed !== b.completed) return a.completed ? 1 : -1;
  if (a.dueDate && b.dueDate) {
    const dCmp = a.dueDate.localeCompare(b.dueDate);
    if (dCmp !== 0) return dCmp;
    if (a.dueTime && b.dueTime) return a.dueTime.localeCompare(b.dueTime);
  } else if (a.dueDate) return -1;
  else if (b.dueDate) return 1;
  return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
}

export function getNextBestAction(tasks: UltronTask[]): UltronTask | null {
  const today = getTodayIso();
  const open = tasks.filter((t) => !t.completed);
  if (open.length === 0) return null;

  return [...open].sort((a, b) => {
    const aDueOrOverdue = a.dueDate && a.dueDate <= today ? 1 : 0;
    const bDueOrOverdue = b.dueDate && b.dueDate <= today ? 1 : 0;
    if (aDueOrOverdue !== bDueOrOverdue) return bDueOrOverdue - aDueOrOverdue;
    return sortByPriorityAndDeadline(a, b);
  })[0];
}

export function getWeeklyCompletionPercent(tasks: UltronTask[]): number {
  if (tasks.length === 0) return 0;
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const cutoff = sevenDaysAgo.toISOString();

  const recentOrOpen = tasks.filter(
    (t) => !t.completed || (t.completedAt && t.completedAt >= cutoff) || t.createdAt >= cutoff,
  );
  if (recentOrOpen.length === 0) return 0;
  const completed = recentOrOpen.filter((t) => t.completed).length;
  return Math.round((completed / recentOrOpen.length) * 100);
}

export function validateExtractedTaskClient(
  payload: Partial<ExtractedTaskPayload> | null | undefined,
): UltronTask | null {
  if (!payload || typeof payload.task_title !== 'string') return null;
  const title = payload.task_title.trim().replace(/\s+/g, ' ').slice(0, 160);
  if (title.length < 2) return null;

  const dueDate =
    typeof payload.due_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.due_date)
      ? payload.due_date
      : null;

  const dueTime =
    typeof payload.due_time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(payload.due_time)
      ? payload.due_time
      : null;

  const priority: TaskPriority =
    payload.priority && VALID_PRIORITIES.has(payload.priority) ? payload.priority : 'medium';

  const category: TaskCategory =
    payload.category && VALID_CATEGORIES.has(payload.category) ? payload.category : 'personal';

  const estimatedMinutes =
    typeof payload.estimated_minutes === 'number' && Number.isFinite(payload.estimated_minutes)
      ? Math.min(480, Math.max(5, Math.round(payload.estimated_minutes)))
      : 30;

  const now = new Date().toISOString();
  return {
    id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    dueDate,
    dueTime,
    priority,
    category,
    estimatedMinutes,
    completed: false,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function cleanTextForClientSpeech(input: string): string {
  return input
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|www\.[^\s)]+)\)/gi, '$1')
    .replace(/https?:\/\/\S+|www\.\S+/gi, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[`*_~>|]/g, '')
    .replace(/\n+/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
