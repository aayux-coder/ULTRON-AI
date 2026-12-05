import type {
  ScheduleBlock,
  ScheduleCategory,
  ScheduleColor,
} from '../types/ultron';
import { formatTime12h } from './taskHelpers';

export const TIMELINE_START_HOUR = 6; // 6:00 AM
export const TIMELINE_END_HOUR = 23; // 11:00 PM
export const TIMELINE_START_MIN = TIMELINE_START_HOUR * 60; // 360
export const TIMELINE_END_MIN = TIMELINE_END_HOUR * 60; // 1380
export const TOTAL_TIMELINE_MINUTES = TIMELINE_END_MIN - TIMELINE_START_MIN; // 1020

export const SCHEDULE_CATEGORIES: ScheduleCategory[] = [
  'Study',
  'Assignment',
  'Meeting',
  'Personal',
  'Break',
  'Exercise',
  'Other',
];

export const SCHEDULE_COLORS: Array<{
  id: ScheduleColor;
  label: string;
  swatch: string;
  blockClass: string;
}> = [
  {
    id: 'cyan',
    label: 'Cyan',
    swatch: 'bg-cyan-400',
    blockClass:
      'border-cyan-500/50 bg-cyan-500/15 text-cyan-950 dark:border-cyan-400/50 dark:bg-cyan-500/20 dark:text-cyan-50',
  },
  {
    id: 'violet',
    label: 'Violet',
    swatch: 'bg-violet-400',
    blockClass:
      'border-violet-500/50 bg-violet-500/15 text-violet-950 dark:border-violet-400/50 dark:bg-violet-500/20 dark:text-violet-50',
  },
  {
    id: 'blue',
    label: 'Blue',
    swatch: 'bg-blue-400',
    blockClass:
      'border-blue-500/50 bg-blue-500/15 text-blue-950 dark:border-blue-400/50 dark:bg-blue-500/20 dark:text-blue-50',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    swatch: 'bg-emerald-400',
    blockClass:
      'border-emerald-500/50 bg-emerald-500/15 text-emerald-950 dark:border-emerald-400/50 dark:bg-emerald-500/20 dark:text-emerald-50',
  },
  {
    id: 'amber',
    label: 'Amber',
    swatch: 'bg-amber-400',
    blockClass:
      'border-amber-500/50 bg-amber-500/15 text-amber-950 dark:border-amber-400/50 dark:bg-amber-500/20 dark:text-amber-50',
  },
  {
    id: 'rose',
    label: 'Rose',
    swatch: 'bg-rose-400',
    blockClass:
      'border-rose-500/50 bg-rose-500/15 text-rose-950 dark:border-rose-400/50 dark:bg-rose-500/20 dark:text-rose-50',
  },
  {
    id: 'slate',
    label: 'Slate',
    swatch: 'bg-slate-400',
    blockClass:
      'border-slate-400/50 bg-slate-500/15 text-slate-900 dark:border-slate-500/50 dark:bg-slate-700/45 dark:text-slate-100',
  },
];

export function getColorMeta(color: ScheduleColor) {
  return SCHEDULE_COLORS.find((c) => c.id === color) || SCHEDULE_COLORS[0];
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return TIMELINE_START_MIN;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.min(TIMELINE_END_MIN, Math.max(TIMELINE_START_MIN, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function snapMinutes(mins: number, step = 15): number {
  return Math.round(mins / step) * step;
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate(),
  ).padStart(2, '0')}`;
}

export function getWeekDates(anchorIso: string): string[] {
  const [y, m, d] = anchorIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay(); // 0=Sun..6=Sat
  const sunday = shiftIsoDate(anchorIso, -day);
  return Array.from({ length: 7 }, (_, i) => shiftIsoDate(sunday, i));
}

export function formatLongDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(dt);
}

export function formatShortWeekday(isoDate: string): { weekday: string; dayNum: string } {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return {
    weekday: new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(dt),
    dayNum: String(d),
  };
}

export function blockOccursOnDate(block: ScheduleBlock, targetDate: string): boolean {
  if (block.date === targetDate) return true;
  if (targetDate < block.date) return false;
  if (block.repeat === 'none') return false;
  if (block.repeat === 'daily') return true;

  const [ay, am, ad] = block.date.split('-').map(Number);
  const [ty, tm, td] = targetDate.split('-').map(Number);
  const anchorDt = new Date(ay, am - 1, ad);
  const targetDt = new Date(ty, tm - 1, td);

  if (block.repeat === 'weekly') {
    return anchorDt.getDay() === targetDt.getDay();
  }
  if (block.repeat === 'custom') {
    const days = block.repeatDays || [];
    return days.includes(targetDt.getDay());
  }
  return false;
}

export function getBlocksForDate(
  blocks: ScheduleBlock[],
  targetDate: string,
): ScheduleBlock[] {
  return blocks
    .filter((b) => blockOccursOnDate(b, targetDate))
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
}

export interface OverlapCheckResult {
  valid: boolean;
  error?: string;
  conflictingBlock?: ScheduleBlock;
}

export function validateScheduleBlockPlacement(
  candidate: {
    id?: string;
    date: string;
    startTime: string;
    endTime: string;
  },
  existingBlocks: ScheduleBlock[],
): OverlapCheckResult {
  const start = timeToMinutes(candidate.startTime);
  const end = timeToMinutes(candidate.endTime);

  if (start < TIMELINE_START_MIN || end > TIMELINE_END_MIN) {
    return {
      valid: false,
      error: 'Schedule blocks must stay between 6:00 AM and 11:00 PM.',
    };
  }
  if (end <= start) {
    return {
      valid: false,
      error: 'End time must be after start time.',
    };
  }
  if (end - start < 15) {
    return {
      valid: false,
      error: 'Minimum schedule block duration is 15 minutes.',
    };
  }

  const sameDayBlocks = getBlocksForDate(existingBlocks, candidate.date).filter(
    (b) => b.id !== candidate.id,
  );

  for (const existing of sameDayBlocks) {
    const exStart = timeToMinutes(existing.startTime);
    const exEnd = timeToMinutes(existing.endTime);
    if (start < exEnd && end > exStart) {
      return {
        valid: false,
        conflictingBlock: existing,
        error: `Overlaps with "${existing.title}" (${formatTime12h(existing.startTime)} – ${formatTime12h(existing.endTime)}). Choose a non-overlapping slot.`,
      };
    }
  }

  return { valid: true };
}

export function findNextAvailableSlot(
  date: string,
  durationMinutes: number,
  existingBlocks: ScheduleBlock[],
  preferredStartMin = 9 * 60,
): { startTime: string; endTime: string } | null {
  const dayBlocks = getBlocksForDate(existingBlocks, date);
  const dur = Math.max(15, Math.min(240, durationMinutes));

  for (
    let cursor = Math.max(TIMELINE_START_MIN, preferredStartMin);
    cursor + dur <= TIMELINE_END_MIN;
    cursor += 15
  ) {
    const candidateEnd = cursor + dur;
    const conflicts = dayBlocks.some((b) => {
      const s = timeToMinutes(b.startTime);
      const e = timeToMinutes(b.endTime);
      return cursor < e && candidateEnd > s;
    });
    if (!conflicts) {
      return {
        startTime: minutesToTime(cursor),
        endTime: minutesToTime(candidateEnd),
      };
    }
  }
  return null;
}
