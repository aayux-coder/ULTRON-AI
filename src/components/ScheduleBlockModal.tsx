import React, { useEffect, useState } from 'react';
import { AlertCircle, Copy, Trash2, X } from 'lucide-react';
import type {
  ScheduleBlock,
  ScheduleCategory,
  ScheduleColor,
  ScheduleRepeat,
  TaskPriority,
} from '../types/ultron';
import {
  SCHEDULE_CATEGORIES,
  SCHEDULE_COLORS,
  validateScheduleBlockPlacement,
} from '../utils/scheduleHelpers';

interface ScheduleBlockModalProps {
  isOpen: boolean;
  editingBlock: ScheduleBlock | null;
  initialDate: string;
  initialStartTime: string;
  initialEndTime: string;
  existingBlocks: ScheduleBlock[];
  onClose: () => void;
  onSave: (
    payload: Omit<ScheduleBlock, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string,
  ) => void;
  onDuplicate?: (block: ScheduleBlock) => void;
  onDelete?: (id: string) => void;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];

const SWATCH_OVERRIDE: Record<ScheduleColor, { label: string; dot: string }> = {
  cyan: { label: 'Pale Silver', dot: 'bg-neutral-200' },
  violet: { label: 'Lavender', dot: 'bg-[#c8b6ff]' },
  rose: { label: 'Soft Pink', dot: 'bg-[#f3b8d0]' },
  blue: { label: 'Periwinkle', dot: 'bg-[#b8c5ff]' },
  emerald: { label: 'Sage Mist', dot: 'bg-[#b7e4c7]' },
  amber: { label: 'Warm Sand', dot: 'bg-[#fde68a]' },
  slate: { label: 'Charcoal', dot: 'bg-neutral-500' },
};

export const ScheduleBlockModal: React.FC<ScheduleBlockModalProps> = ({
  isOpen,
  editingBlock,
  initialDate,
  initialStartTime,
  initialEndTime,
  existingBlocks,
  onClose,
  onSave,
  onDuplicate,
  onDelete,
}) => {
  const [date, setDate] = useState(initialDate);
  const [startTime, setStartTime] = useState(initialStartTime);
  const [endTime, setEndTime] = useState(initialEndTime);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [category, setCategory] = useState<ScheduleCategory>('Study');
  const [color, setColor] = useState<ScheduleColor>('violet');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [repeat, setRepeat] = useState<ScheduleRepeat>('none');
  const [repeatDays, setRepeatDays] = useState<number[]>([1, 3, 5]);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setValidationError(null);
    if (editingBlock) {
      setDate(editingBlock.date);
      setStartTime(editingBlock.startTime);
      setEndTime(editingBlock.endTime);
      setTitle(editingBlock.title);
      setNotes(editingBlock.notes || '');
      setCategory(editingBlock.category);
      setColor(editingBlock.color);
      setPriority(editingBlock.priority);
      setRepeat(editingBlock.repeat);
      setRepeatDays(editingBlock.repeatDays || [1, 3, 5]);
    } else {
      setDate(initialDate);
      setStartTime(initialStartTime);
      setEndTime(initialEndTime);
      setTitle('');
      setNotes('');
      setCategory('Study');
      setColor('violet');
      setPriority('medium');
      setRepeat('none');
      setRepeatDays([1, 3, 5]);
    }
  }, [editingBlock, initialDate, initialEndTime, initialStartTime, isOpen]);

  if (!isOpen) return null;

  const toggleCustomDay = (dayIdx: number) => {
    setRepeatDays((prev) =>
      prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx].sort(),
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = title.trim();
    if (cleanedTitle.length < 2) {
      setValidationError('Please enter a title (at least 2 characters).');
      return;
    }

    if (repeat === 'custom' && repeatDays.length === 0) {
      setValidationError('Select at least one weekday for Custom repeat.');
      return;
    }

    const check = validateScheduleBlockPlacement(
      {
        id: editingBlock?.id,
        date,
        startTime,
        endTime,
      },
      existingBlocks,
    );

    if (!check.valid) {
      setValidationError(check.error || 'Schedule conflict detected.');
      return;
    }

    onSave(
      {
        date,
        startTime,
        endTime,
        title: cleanedTitle,
        notes: notes.trim() || undefined,
        category,
        color,
        priority,
        repeat,
        repeatDays: repeat === 'custom' ? repeatDays : undefined,
        source: editingBlock?.source === 'ai' ? 'manual' : editingBlock?.source || 'manual',
        linkedTaskId: editingBlock?.linkedTaskId,
        completed: editingBlock?.completed || false,
      },
      editingBlock?.id,
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="glass-panel max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-black/10 pb-3 dark:border-white/15">
          <h2 className="font-pixel text-lg text-neutral-950 dark:text-white">
            {editingBlock ? 'Edit Schedule Block' : 'Add Schedule Block'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-neutral-500 hover:bg-black/10 dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {validationError && (
            <div className="flex items-start gap-2 rounded-xl border border-[#f3b8d0]/55 bg-[#f3b8d0]/15 p-3 text-xs text-rose-800 dark:text-[#f7c8db]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Title *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Deep Study: Linear Algebra"
              className="w-full rounded-xl border border-black/15 bg-white/85 px-3.5 py-2 text-sm text-neutral-950 focus:border-neutral-500 focus:outline-none dark:border-white/16 dark:bg-black/60 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setValidationError(null);
                }}
                className="w-full rounded-xl border border-black/15 bg-white/85 px-3 py-2 text-sm text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/60 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Start Time
              </label>
              <input
                type="time"
                required
                min="06:00"
                max="22:45"
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value);
                  setValidationError(null);
                }}
                className="w-full rounded-xl border border-black/15 bg-white/85 px-3 py-2 text-sm text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/60 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                End Time
              </label>
              <input
                type="time"
                required
                min="06:15"
                max="23:00"
                value={endTime}
                onChange={(e) => {
                  setEndTime(e.target.value);
                  setValidationError(null);
                }}
                className="w-full rounded-xl border border-black/15 bg-white/85 px-3 py-2 text-sm text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/60 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ScheduleCategory)}
                className="w-full rounded-xl border border-black/15 bg-white/85 px-3 py-2 text-sm text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-neutral-900 dark:text-white"
              >
                {SCHEDULE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-xl border border-black/15 bg-white/85 px-3 py-2 text-sm capitalize text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-neutral-900 dark:text-white"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Block Tone
            </label>
            <div className="flex flex-wrap gap-2">
              {SCHEDULE_COLORS.map((c) => {
                const meta = SWATCH_OVERRIDE[c.id];
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setColor(c.id)}
                    className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
                      color === c.id
                        ? 'border-white bg-white font-semibold text-neutral-950 shadow-sm'
                        : 'border-black/15 bg-white/60 text-neutral-700 dark:border-white/16 dark:bg-black/50 dark:text-neutral-300'
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${meta.dot} ring-1 ring-black/15`} />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Repeat
            </label>
            <select
              value={repeat}
              onChange={(e) => setRepeat(e.target.value as ScheduleRepeat)}
              className="w-full rounded-xl border border-black/15 bg-white/85 px-3 py-2 text-sm text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-neutral-900 dark:text-white"
            >
              <option value="none">Does not repeat</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="custom">Custom</option>
            </select>

            {repeat === 'custom' && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {WEEKDAY_LABELS.map((lbl, idx) => {
                  const active = repeatDays.includes(idx);
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => toggleCustomDay(idx)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                        active
                          ? 'border-white bg-white text-neutral-950'
                          : 'border-black/15 text-neutral-600 dark:border-white/16 dark:text-neutral-400'
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Description or Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Location, agenda, or focus notes..."
              className="w-full rounded-xl border border-black/15 bg-white/85 px-3.5 py-2 text-sm text-neutral-950 focus:outline-none dark:border-white/16 dark:bg-black/60 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-4 dark:border-white/15">
            {editingBlock ? (
              <div className="flex items-center gap-2">
                {onDuplicate && (
                  <button
                    type="button"
                    onClick={() => {
                      onDuplicate(editingBlock);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-black/15 px-3.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-black/5 dark:border-white/16 dark:text-neutral-200 dark:hover:bg-white/10"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Duplicate
                  </button>
                )}
                {onDelete && (
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(editingBlock.id);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#f3b8d0]/55 bg-[#f3b8d0]/15 px-3.5 py-1.5 text-xs font-medium text-rose-800 hover:bg-[#f3b8d0]/25 dark:text-[#f7c8db]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                )}
              </div>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-black/15 px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-black/5 dark:border-white/16 dark:text-neutral-300 dark:hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full bg-white px-5 py-2 text-xs font-semibold text-neutral-950 shadow-md ring-1 ring-black/10 hover:bg-neutral-100"
              >
                {editingBlock ? 'Save Changes' : 'Save Block'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
