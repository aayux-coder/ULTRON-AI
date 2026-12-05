import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  GripVertical,
  Loader2,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  GoogleCalendarEvent,
  ScheduleBlock,
  ScheduleColor,
} from '../types/ultron';
import {
  findNextAvailableSlot,
  formatLongDate,
  formatShortWeekday,
  getBlocksForDate,
  getWeekDates,
  minutesToTime,
  shiftIsoDate,
  snapMinutes,
  TIMELINE_END_HOUR,
  TIMELINE_END_MIN,
  TIMELINE_START_HOUR,
  TIMELINE_START_MIN,
  timeToMinutes,
  TOTAL_TIMELINE_MINUTES,
  validateScheduleBlockPlacement,
} from '../utils/scheduleHelpers';
import { formatTime12h, getTodayIso } from '../utils/taskHelpers';
import { ScheduleBlockModal } from './ScheduleBlockModal';

interface TodaysPlanPageProps {
  scheduleBlocks: ScheduleBlock[];
  calendarEvents?: GoogleCalendarEvent[];
  isGeneratingAi: boolean;
  onSaveBlock: (
    payload: Omit<ScheduleBlock, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string,
  ) => void;
  onMoveOrResizeBlock: (
    blockId: string,
    updates: { date?: string; startTime: string; endTime: string },
  ) => void;
  onDuplicateBlock: (block: ScheduleBlock) => void;
  onDeleteBlock: (id: string) => void;
  onGenerateAiPlan: (targetDate: string) => void;
  onClearAiBlocks: (targetDate: string) => void;
}

const HOUR_HEIGHT = 64;
const HOURS = Array.from(
  { length: TIMELINE_END_HOUR - TIMELINE_START_HOUR + 1 },
  (_, i) => TIMELINE_START_HOUR + i,
);

const MONO_BLOCK_CLASSES: Record<ScheduleColor, string> = {
  cyan: 'border-[#aa88ff]/40 bg-[#aa88ff]/12 text-[#16161c] dark:bg-[#aa88ff]/12 dark:text-[#d7c8ff]',
  violet:
    'border-[#aa88ff]/55 bg-[#aa88ff]/18 text-[#16161c] dark:bg-[#aa88ff]/16 dark:text-[#e9e0ff]',
  rose: 'border-rose-400/45 bg-rose-500/15 text-[#16161c] dark:bg-rose-500/12 dark:text-rose-100',
  blue: 'border-[#d7c8ff]/40 bg-[#d7c8ff]/14 text-[#16161c] dark:bg-white/[0.08] dark:text-[#dddddd]',
  emerald:
    'border-emerald-400/40 bg-emerald-400/15 text-[#16161c] dark:bg-emerald-400/10 dark:text-emerald-100',
  amber:
    'border-amber-300/45 bg-amber-300/18 text-[#16161c] dark:bg-amber-300/10 dark:text-amber-100',
  slate:
    'border-black/20 bg-neutral-300/60 text-[#16161c] dark:border-[#2a2a2a] dark:bg-[#111118]/90 dark:text-[#dddddd]',
};

type DragState = {
  mode: 'move' | 'resize';
  block: ScheduleBlock;
  startY: number;
  origStartMin: number;
  origEndMin: number;
  previewStartMin: number;
  previewEndMin: number;
};

export const TodaysPlanPage: React.FC<TodaysPlanPageProps> = ({
  scheduleBlocks,
  calendarEvents = [],
  isGeneratingAi,
  onSaveBlock,
  onMoveOrResizeBlock,
  onDuplicateBlock,
  onDeleteBlock,
  onGenerateAiPlan,
  onClearAiBlocks,
}) => {
  const todayIso = getTodayIso();
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [viewMode, setViewMode] = useState<'day' | 'week'>('day');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBlock, setEditingBlock] = useState<ScheduleBlock | null>(null);
  const [prefillStart, setPrefillStart] = useState('09:00');
  const [prefillEnd, setPrefillEnd] = useState('10:00');
  const [overlapBanner, setOverlapBanner] = useState<string | null>(null);
  const [nowMinutes, setNowMinutes] = useState<number>(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });

  const [dragState, setDragState] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  dragRef.current = dragState;

  useEffect(() => {
    const id = window.setInterval(() => {
      const d = new Date();
      setNowMinutes(d.getHours() * 60 + d.getMinutes());
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  const dayBlocks = useMemo(
    () => getBlocksForDate(scheduleBlocks, selectedDate),
    [scheduleBlocks, selectedDate],
  );

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  const aiBlocksOnSelectedDay = useMemo(
    () => dayBlocks.filter((b) => b.source === 'ai' && b.date === selectedDate),
    [dayBlocks, selectedDate],
  );

  const calendarEventsOnSelectedDay = useMemo(
    () =>
      calendarEvents.filter((ev) => {
        if (!ev.start) return false;
        const evDate = ev.start.slice(0, 10);
        return evDate === selectedDate;
      }),
    [calendarEvents, selectedDate],
  );

  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;
      const deltaY = e.clientY - current.startY;
      const deltaMin = snapMinutes((deltaY / HOUR_HEIGHT) * 60, 15);

      if (current.mode === 'move') {
        const dur = current.origEndMin - current.origStartMin;
        const maxStart = TIMELINE_END_MIN - dur;
        const nextStart = Math.min(
          maxStart,
          Math.max(TIMELINE_START_MIN, current.origStartMin + deltaMin),
        );
        const nextEnd = nextStart + dur;
        setDragState((prev) =>
          prev
            ? { ...prev, previewStartMin: nextStart, previewEndMin: nextEnd }
            : null,
        );
      } else {
        const minEnd = current.origStartMin + 15;
        const nextEnd = Math.min(
          TIMELINE_END_MIN,
          Math.max(minEnd, current.origEndMin + deltaMin),
        );
        setDragState((prev) => (prev ? { ...prev, previewEndMin: nextEnd } : null));
      }
    };

    const handlePointerUp = () => {
      const current = dragRef.current;
      setDragState(null);
      if (!current) return;

      const newStart = minutesToTime(current.previewStartMin);
      const newEnd = minutesToTime(current.previewEndMin);
      if (newStart === current.block.startTime && newEnd === current.block.endTime) {
        return;
      }

      const check = validateScheduleBlockPlacement(
        {
          id: current.block.id,
          date: selectedDate,
          startTime: newStart,
          endTime: newEnd,
        },
        scheduleBlocks,
      );

      if (!check.valid) {
        setOverlapBanner(
          check.error || 'Cannot move block because it overlaps an existing block.',
        );
        return;
      }

      setOverlapBanner(null);
      onMoveOrResizeBlock(current.block.id, {
        date: current.block.repeat === 'none' ? selectedDate : current.block.date,
        startTime: newStart,
        endTime: newEnd,
      });
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [dragState !== null, onMoveOrResizeBlock, scheduleBlocks, selectedDate]);

  const openAddModalAt = (startTime?: string, dateOverride?: string) => {
    setOverlapBanner(null);
    setEditingBlock(null);
    if (dateOverride) setSelectedDate(dateOverride);
    const targetDate = dateOverride || selectedDate;

    if (startTime) {
      const sMin = timeToMinutes(startTime);
      const eMin = Math.min(TIMELINE_END_MIN, sMin + 60);
      setPrefillStart(minutesToTime(sMin));
      setPrefillEnd(minutesToTime(eMin));
    } else {
      const free = findNextAvailableSlot(targetDate, 60, scheduleBlocks, 9 * 60);
      if (free) {
        setPrefillStart(free.startTime);
        setPrefillEnd(free.endTime);
      } else {
        setPrefillStart('09:00');
        setPrefillEnd('10:00');
      }
    }
    setModalOpen(true);
  };

  const openEditModal = (block: ScheduleBlock) => {
    setOverlapBanner(null);
    setEditingBlock(block);
    setModalOpen(true);
  };

  const timelineHeight = (TIMELINE_END_HOUR - TIMELINE_START_HOUR) * HOUR_HEIGHT;
  const showCurrentTime =
    nowMinutes >= TIMELINE_START_MIN && nowMinutes <= TIMELINE_END_MIN;
  const currentTimeTopPx = ((nowMinutes - TIMELINE_START_MIN) / 60) * HOUR_HEIGHT;

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-pixel text-3xl text-[#16161c] dark:text-[#dddddd]">
            Today’s Plan
          </h1>
          <p className="mt-1.5 font-mono text-xs text-[#5a5a66] dark:text-[#8a8a8a]">
            Build and organize your day from 6:00 AM to 11:00 PM, or optionally let ULTRON suggest blocks in open slots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openAddModalAt()}
            className="axon-btn-primary inline-flex items-center gap-2 px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider"
          >
            <Plus className="h-4 w-4" />
            Add Schedule Block
          </button>

          <button
            type="button"
            disabled={isGeneratingAi}
            onClick={() => onGenerateAiPlan(selectedDate)}
            className="axon-chip inline-flex items-center gap-2 px-3.5 py-2 font-mono text-[11px] uppercase tracking-wider disabled:opacity-50"
          >
            {isGeneratingAi ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#aa88ff]" />
            ) : (
              <Sparkles className="h-4 w-4 text-[#aa88ff]" />
            )}
            Generate AI Plan
          </button>

          {aiBlocksOnSelectedDay.length > 0 && (
            <button
              type="button"
              onClick={() => onClearAiBlocks(selectedDate)}
              className="axon-chip px-3 py-2 font-mono text-[11px] uppercase tracking-wider hover:border-rose-400/50 hover:text-rose-500 dark:hover:text-rose-300"
            >
              Clear AI Suggestions
            </button>
          )}
        </div>
      </div>

      {/* Motion-Study Navigation Bar */}
      <div className="glass-panel flex flex-col gap-3 rounded-md p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setSelectedDate((d) => shiftIsoDate(d, viewMode === 'week' ? -7 : -1))
            }
            className="axon-chip inline-flex items-center gap-1 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            {viewMode === 'week' ? 'Previous Week' : 'Previous Day'}
          </button>

          <button
            type="button"
            onClick={() => setSelectedDate(todayIso)}
            className={`rounded-[4px] border px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition ${
              selectedDate === todayIso
                ? 'border-[#aa88ff] bg-[#aa88ff]/18 text-[#4f2db3] dark:text-[#d7c8ff]'
                : 'axon-chip'
            }`}
          >
            Today
          </button>

          <button
            type="button"
            onClick={() =>
              setSelectedDate((d) => shiftIsoDate(d, viewMode === 'week' ? 7 : 1))
            }
            className="axon-chip inline-flex items-center gap-1 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider"
          >
            {viewMode === 'week' ? 'Next Week' : 'Next Day'}
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="rounded-[4px] border border-black/15 bg-white/80 px-3 py-1.5 font-mono text-xs text-[#16161c] focus:outline-none dark:border-[#2a2a2a] dark:bg-[#08080c] dark:text-[#dddddd]"
            aria-label="Select schedule date"
          />
        </div>

        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <span className="font-mono text-xs font-semibold text-[#16161c] dark:text-[#d7c8ff]">
            {formatLongDate(selectedDate)}
          </span>

          <div className="inline-flex rounded-[4px] border border-black/15 bg-white/75 p-0.5 dark:border-[#2a2a2a] dark:bg-[#08080c]">
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className={`inline-flex items-center gap-1 rounded-[3px] px-3 py-1 font-mono text-[11px] uppercase tracking-wider transition ${
                viewMode === 'day'
                  ? 'bg-[#aa88ff] font-semibold text-[#050507]'
                  : 'text-[#5a5a66] dark:text-[#8a8a8a]'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              Day
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`inline-flex items-center gap-1 rounded-[3px] px-3 py-1 font-mono text-[11px] uppercase tracking-wider transition ${
                viewMode === 'week'
                  ? 'bg-[#aa88ff] font-semibold text-[#050507]'
                  : 'text-[#5a5a66] dark:text-[#8a8a8a]'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Week
            </button>
          </div>
        </div>
      </div>

      {/* Overlap Validation Banner */}
      {overlapBanner && (
        <div className="glass-panel flex items-center justify-between gap-3 rounded-2xl border-[#f3b8d0]/55 px-4 py-3 text-xs text-rose-800 dark:text-[#f7c8db]">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{overlapBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setOverlapBanner(null)}
            className="font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Google Calendar Events Overlay Strip (Read-Only, never overwrites manual blocks) */}
      {calendarEventsOnSelectedDay.length > 0 && (
        <div className="glass-panel rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-[#c8b6ff]">
              <Calendar className="h-3.5 w-3.5" />
              Google Calendar Events ({calendarEventsOnSelectedDay.length})
            </span>
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Synced from Google Calendar • Manual blocks preserved
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {calendarEventsOnSelectedDay.map((ev) => (
              <a
                key={ev.id}
                href={ev.htmlLink || '#'}
                target={ev.htmlLink ? '_blank' : undefined}
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-[#c8b6ff]/40 bg-[#c8b6ff]/15 px-3 py-1.5 text-xs text-neutral-900 transition hover:bg-[#c8b6ff]/25 dark:text-white"
              >
                <span className="font-mono text-[11px] opacity-80">
                  {ev.allDay
                    ? 'All Day'
                    : new Date(ev.start).toLocaleTimeString([], {
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                </span>
                <span className="font-medium">{ev.summary}</span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* DAY VIEW TIMELINE */}
      {viewMode === 'day' && (
        <div className="glass-panel overflow-hidden rounded-md p-4 sm:p-6">
          {dayBlocks.length === 0 && (
            <div className="mb-4 flex flex-col items-center justify-between gap-3 rounded-md border border-dashed border-black/15 bg-white/40 p-4 text-center dark:border-[#2a2a2a] dark:bg-white/[0.02] sm:flex-row sm:text-left">
              <div>
                <div className="text-sm font-semibold text-[#16161c] dark:text-[#dddddd]">
                  No schedule blocks for {selectedDate === todayIso ? 'today' : selectedDate} yet
                </div>
                <p className="mt-0.5 font-mono text-xs text-[#5a5a66] dark:text-[#8a8a8a]">
                  Click any time slot below, press “Add Schedule Block”, or try optional “Generate AI Plan”.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openAddModalAt('09:00')}
                className="axon-btn-primary shrink-0 px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider"
              >
                + Add First Block
              </button>
            </div>
          )}

          <div className="relative overflow-x-auto">
            <div
              className="relative flex select-none"
              style={{ height: `${timelineHeight + 24}px`, minWidth: '520px' }}
            >
              {/* Hour Axis */}
              <div className="w-20 shrink-0 pr-3">
                {HOURS.map((hour) => {
                  const top = (hour - TIMELINE_START_HOUR) * HOUR_HEIGHT;
                  const label =
                    hour === 12
                      ? '12:00 PM'
                      : hour > 12
                        ? `${hour - 12}:00 PM`
                        : `${hour}:00 AM`;
                  return (
                    <div
                      key={hour}
                      style={{ top: `${top}px` }}
                      className="absolute left-0 w-18 -translate-y-2 text-right font-mono text-[11px] text-neutral-500 dark:text-neutral-400"
                    >
                      {label}
                    </div>
                  );
                })}
              </div>

              {/* Vertical Time Grid */}
              <div
                className="relative flex-1 rounded-md border border-black/12 bg-white/55 dark:border-[#2a2a2a] dark:bg-[#07070b]/80"
                style={{ height: `${timelineHeight}px` }}
              >
                {HOURS.slice(0, -1).map((hour) => {
                  const top = (hour - TIMELINE_START_HOUR) * HOUR_HEIGHT;
                  const hhmm = `${String(hour).padStart(2, '0')}:00`;
                  return (
                    <div
                      key={hour}
                      style={{ top: `${top}px`, height: `${HOUR_HEIGHT}px` }}
                      onClick={() => openAddModalAt(hhmm)}
                      title={`Click to add block at ${formatTime12h(hhmm)}`}
                      className="group absolute inset-x-0 cursor-pointer border-b border-black/10 transition hover:bg-black/[0.03] dark:border-white/10 dark:hover:bg-white/[0.04]"
                    >
                      <div className="pointer-events-none absolute inset-x-0 top-1/2 border-b border-dashed border-black/5 dark:border-white/5" />
                      <span className="pointer-events-none absolute right-3 top-1.5 text-[10px] font-medium text-neutral-600 opacity-0 transition group-hover:opacity-100 dark:text-neutral-300">
                        + Add at {formatTime12h(hhmm)}
                      </span>
                    </div>
                  );
                })}

                {/* Current-Time Indicator */}
                {selectedDate === todayIso && showCurrentTime && (
                  <div
                    style={{ top: `${currentTimeTopPx}px` }}
                    className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                  >
                    <span className="-ml-1.5 h-2.5 w-2.5 rounded-full bg-[#aa88ff] shadow-[0_0_10px_#aa88ff]" />
                    <div className="h-[1.5px] flex-1 bg-gradient-to-r from-[#aa88ff] via-[#d7c8ff] to-transparent" />
                    <span className="mr-2 rounded-[3px] bg-[#aa88ff] px-2 py-0.5 font-mono text-[9px] font-bold text-[#050507]">
                      NOW
                    </span>
                  </div>
                )}

                {/* Scheduled Blocks */}
                {dayBlocks.map((block) => {
                  const isDragging = dragState?.block.id === block.id;
                  const startMin = isDragging
                    ? dragState.previewStartMin
                    : timeToMinutes(block.startTime);
                  const endMin = isDragging
                    ? dragState.previewEndMin
                    : timeToMinutes(block.endTime);

                  const topPx =
                    ((startMin - TIMELINE_START_MIN) / TOTAL_TIMELINE_MINUTES) *
                    timelineHeight;
                  const heightPx = Math.max(
                    26,
                    ((endMin - startMin) / TOTAL_TIMELINE_MINUTES) * timelineHeight,
                  );
                  const toneClass =
                    MONO_BLOCK_CLASSES[block.color] || MONO_BLOCK_CLASSES.slate;
                  const isCompact = heightPx < 54;
                  const isAi = block.source === 'ai';

                  return (
                    <div
                      key={block.id}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => {
                        if ((e.target as HTMLElement).closest('button')) return;
                        e.stopPropagation();
                        setDragState({
                          mode: 'move',
                          block,
                          startY: e.clientY,
                          origStartMin: timeToMinutes(block.startTime),
                          origEndMin: timeToMinutes(block.endTime),
                          previewStartMin: timeToMinutes(block.startTime),
                          previewEndMin: timeToMinutes(block.endTime),
                        });
                      }}
                      style={{ top: `${topPx + 1}px`, height: `${heightPx - 2}px` }}
                      className={`group absolute left-2 right-2 z-10 flex flex-col justify-between overflow-hidden rounded-xl border px-3 py-1.5 backdrop-blur-md transition-shadow cursor-grab active:cursor-grabbing ${toneClass} ${
                        isAi ? 'border-dashed' : ''
                      } ${
                        isDragging
                          ? 'z-30 ring-2 ring-white/80 shadow-xl opacity-95'
                          : 'hover:shadow-md'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="flex items-start gap-1.5 min-w-0">
                          <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-45" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-xs font-semibold">
                                {block.title}
                              </span>
                              {isAi && (
                                <span className="inline-flex items-center gap-0.5 rounded-full border border-[#c8b6ff]/50 bg-[#c8b6ff]/20 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-neutral-900 dark:text-[#e9e0ff]">
                                  <Sparkles className="h-2.5 w-2.5" />
                                  AI Suggested
                                </span>
                              )}
                              {block.repeat !== 'none' && (
                                <span title={`Repeats ${block.repeat}`} className="inline-flex">
                                  <Repeat className="h-3 w-3 opacity-70" />
                                </span>
                              )}
                            </div>

                            {!isCompact && (
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] opacity-80">
                                <span className="font-mono">
                                  {formatTime12h(minutesToTime(startMin))} –{' '}
                                  {formatTime12h(minutesToTime(endMin))}
                                </span>
                                <span>• {block.category}</span>
                                <span className="uppercase">• {block.priority}</span>
                              </div>
                            )}

                            {!isCompact && heightPx >= 86 && block.notes && (
                              <p className="mt-1 line-clamp-2 text-[11px] opacity-75">
                                {block.notes}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => openEditModal(block)}
                            className="rounded-md p-1 hover:bg-black/10 dark:hover:bg-white/10"
                            title="Edit block"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateBlock(block)}
                            className="rounded-md p-1 hover:bg-black/10 dark:hover:bg-white/10"
                            title="Duplicate block"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteBlock(block.id)}
                            className="rounded-md p-1 hover:bg-black/10 dark:hover:text-[#f3b8d0]"
                            title="Delete block"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setDragState({
                            mode: 'resize',
                            block,
                            startY: e.clientY,
                            origStartMin: timeToMinutes(block.startTime),
                            origEndMin: timeToMinutes(block.endTime),
                            previewStartMin: timeToMinutes(block.startTime),
                            previewEndMin: timeToMinutes(block.endTime),
                          });
                        }}
                        title="Drag to resize duration"
                        className="absolute inset-x-0 bottom-0 flex h-2.5 cursor-ns-resize items-center justify-center opacity-0 transition group-hover:opacity-100"
                      >
                        <div className="h-1 w-10 rounded-full bg-current opacity-40" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* WEEKLY VIEW */}
      {viewMode === 'week' && (
        <div className="glass-panel overflow-x-auto rounded-md p-4 sm:p-5">
          <div className="min-w-[820px]">
            <div className="grid grid-cols-[64px_repeat(7,1fr)] gap-2 border-b border-black/10 pb-3 dark:border-[#2a2a2a]">
              <div />
              {weekDates.map((d) => {
                const { weekday, dayNum } = formatShortWeekday(d);
                const isToday = d === todayIso;
                const isSelected = d === selectedDate;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setSelectedDate(d);
                      setViewMode('day');
                    }}
                    className={`rounded-[4px] border px-2 py-2 text-center transition ${
                      isToday
                        ? 'border-[#aa88ff] bg-[#aa88ff]/18 text-[#4f2db3] dark:text-[#d7c8ff]'
                        : isSelected
                          ? 'border-black/20 bg-black/5 dark:border-[#2a2a2a] dark:bg-white/[0.06]'
                          : 'border-transparent hover:border-black/15 dark:hover:border-[#2a2a2a]'
                    }`}
                  >
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-wider opacity-75">
                      {weekday}
                    </div>
                    <div className="font-mono text-base font-semibold">{dayNum}</div>
                  </button>
                );
              })}
            </div>

            <div
              className="relative mt-2 grid grid-cols-[64px_repeat(7,1fr)] gap-2"
              style={{ height: `${timelineHeight * 0.72}px` }}
            >
              <div className="relative">
                {HOURS.filter((h) => h % 2 === 0).map((h) => {
                  const top =
                    ((h - TIMELINE_START_HOUR) /
                      (TIMELINE_END_HOUR - TIMELINE_START_HOUR)) *
                    (timelineHeight * 0.72);
                  return (
                    <div
                      key={h}
                      style={{ top: `${top}px` }}
                      className="absolute right-2 -translate-y-2 font-mono text-[10px] text-neutral-500 dark:text-neutral-400"
                    >
                      {h > 12 ? `${h - 12} PM` : h === 12 ? '12 PM' : `${h} AM`}
                    </div>
                  );
                })}
              </div>

              {weekDates.map((d) => {
                const blocksForCol = getBlocksForDate(scheduleBlocks, d);
                const colHeight = timelineHeight * 0.72;
                return (
                  <div
                    key={d}
                    onClick={() => openAddModalAt('09:00', d)}
                    className="relative rounded-xl border border-black/10 bg-white/45 dark:border-white/12 dark:bg-black/40"
                  >
                    {d === todayIso && showCurrentTime && (
                      <div
                        style={{
                          top: `${
                            ((nowMinutes - TIMELINE_START_MIN) /
                              TOTAL_TIMELINE_MINUTES) *
                            colHeight
                          }px`,
                        }}
                        className="pointer-events-none absolute inset-x-0 z-20 h-[2px] bg-[#f3b8d0]"
                      />
                    )}
                    {blocksForCol.map((b) => {
                      const s = timeToMinutes(b.startTime);
                      const e = timeToMinutes(b.endTime);
                      const top =
                        ((s - TIMELINE_START_MIN) / TOTAL_TIMELINE_MINUTES) *
                        colHeight;
                      const height = Math.max(
                        22,
                        ((e - s) / TOTAL_TIMELINE_MINUTES) * colHeight,
                      );
                      const toneClass =
                        MONO_BLOCK_CLASSES[b.color] || MONO_BLOCK_CLASSES.slate;
                      return (
                        <div
                          key={`${d}-${b.id}`}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setSelectedDate(d);
                            openEditModal(b);
                          }}
                          style={{ top: `${top}px`, height: `${height}px` }}
                          className={`absolute inset-x-1 cursor-pointer overflow-hidden rounded-lg border px-1.5 py-1 text-[10px] ${toneClass} ${
                            b.source === 'ai' ? 'border-dashed' : ''
                          }`}
                        >
                          <div className="truncate font-semibold">{b.title}</div>
                          {height >= 36 && (
                            <div className="truncate font-mono text-[9px] opacity-80">
                              {formatTime12h(b.startTime)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <ScheduleBlockModal
        isOpen={modalOpen}
        editingBlock={editingBlock}
        initialDate={selectedDate}
        initialStartTime={prefillStart}
        initialEndTime={prefillEnd}
        existingBlocks={scheduleBlocks}
        onClose={() => setModalOpen(false)}
        onSave={onSaveBlock}
        onDuplicate={onDuplicateBlock}
        onDelete={onDeleteBlock}
      />
    </div>
  );
};
