import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  Mic,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { TaskCategory, TaskPriority, UltronTask } from '../types/ultron';
import {
  formatFriendlyDate,
  formatTime12h,
  getTodayIso,
  sortByDeadline,
  sortByPriorityAndDeadline,
} from '../utils/taskHelpers';

type TaskFilter = 'all' | 'open' | 'completed' | 'due-today' | 'high-priority';
type TaskSort = 'priority' | 'deadline';

interface TasksPageProps {
  tasks: UltronTask[];
  isCapturingCommand: boolean;
  onAddTask: (
    task: Omit<
      UltronTask,
      'id' | 'completed' | 'completedAt' | 'createdAt' | 'updatedAt'
    >,
  ) => void;
  onUpdateTask: (id: string, updates: Partial<UltronTask>) => void;
  onDeleteTask: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onPushToTalk: () => void;
  onLoadSampleTasks: () => void;
}

const PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent'];
const CATEGORIES: TaskCategory[] = [
  'work',
  'project',
  'study',
  'personal',
  'health',
  'errands',
];

const PRIORITY_STYLES: Record<TaskPriority, { pill: string; dot: string }> = {
  urgent: {
    pill: 'border-rose-400/50 bg-rose-500/12 text-rose-800 dark:border-rose-400/40 dark:text-rose-200',
    dot: 'bg-rose-400',
  },
  high: {
    pill: 'border-amber-400/50 bg-amber-500/12 text-amber-800 dark:border-amber-300/40 dark:text-amber-200',
    dot: 'bg-amber-300',
  },
  medium: {
    pill: 'border-[#aa88ff]/45 bg-[#aa88ff]/12 text-[#4f2db3] dark:border-[#aa88ff]/40 dark:text-[#d7c8ff]',
    dot: 'bg-[#aa88ff]',
  },
  low: {
    pill: 'border-black/15 bg-black/5 text-neutral-600 dark:border-[#2a2a2a] dark:bg-white/[0.04] dark:text-[#8a8a8a]',
    dot: 'bg-[#8a8a8a]',
  },
};

export const TasksPage: React.FC<TasksPageProps> = ({
  tasks,
  isCapturingCommand,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onToggleComplete,
  onPushToTalk,
  onLoadSampleTasks,
}) => {
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [sortBy, setSortBy] = useState<TaskSort>('priority');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [category, setCategory] = useState<TaskCategory>('work');
  const [estimatedMinutes, setEstimatedMinutes] = useState(45);

  const todayIso = getTodayIso();
  const openCount = tasks.filter((t) => !t.completed).length;

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setDueDate('');
    setDueTime('');
    setPriority('medium');
    setCategory('work');
    setEstimatedMinutes(45);
    setEditingId(null);
    setShowForm(false);
  };

  const openCreateForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (task: UltronTask) => {
    setEditingId(task.id);
    setTitle(task.title);
    setDescription(task.description || '');
    setDueDate(task.dueDate || '');
    setDueTime(task.dueTime || '');
    setPriority(task.priority);
    setCategory(task.category);
    setEstimatedMinutes(task.estimatedMinutes);
    setShowForm(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = title.trim();
    if (cleanedTitle.length < 2) return;

    const payload = {
      title: cleanedTitle,
      description: description.trim() || undefined,
      dueDate: dueDate || null,
      dueTime: dueTime || null,
      priority,
      category,
      estimatedMinutes: Math.min(480, Math.max(5, Number(estimatedMinutes) || 30)),
    };

    if (editingId) {
      onUpdateTask(editingId, payload);
    } else {
      onAddTask(payload);
    }
    resetForm();
  };

  const filteredTasks = useMemo(() => {
    const filtered = tasks.filter((t) => {
      if (filter === 'open') return !t.completed;
      if (filter === 'completed') return t.completed;
      if (filter === 'due-today') return !t.completed && t.dueDate === todayIso;
      if (filter === 'high-priority')
        return !t.completed && (t.priority === 'high' || t.priority === 'urgent');
      return true;
    });

    return [...filtered].sort(
      sortBy === 'priority' ? sortByPriorityAndDeadline : sortByDeadline,
    );
  }, [filter, sortBy, tasks, todayIso]);

  const filterButtons: Array<{ id: TaskFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'open', label: 'Open' },
    { id: 'completed', label: 'Completed' },
    { id: 'due-today', label: 'Due Today' },
    { id: 'high-priority', label: 'High Priority' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-pixel text-3xl text-[#16161c] dark:text-[#dddddd]">
              Tasks
            </h1>
            <span className="rounded-[4px] border border-black/15 bg-white/80 px-2.5 py-0.5 font-mono text-xs text-[#16161c] dark:border-[#2a2a2a] dark:bg-[#0b0b10] dark:text-[#d7c8ff]">
              OPEN:{openCount}
            </span>
          </div>
          <p className="mt-1.5 font-mono text-xs text-[#5a5a66] dark:text-[#8a8a8a]">
            Add tasks manually or speak a command like “Remind me to submit my project Friday at 5 PM.”
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onPushToTalk}
            className={`inline-flex items-center gap-2 rounded-[4px] border px-3.5 py-2 font-mono text-[11px] uppercase tracking-wider transition ${
              isCapturingCommand
                ? 'border-rose-400 bg-rose-500 text-white animate-pulse'
                : 'axon-chip'
            }`}
          >
            <Mic className="h-3.5 w-3.5 text-[#aa88ff]" />
            {isCapturingCommand ? 'Listening...' : 'Add by Voice'}
          </button>

          <button
            type="button"
            onClick={openCreateForm}
            className="axon-btn-primary inline-flex items-center gap-1.5 px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider"
          >
            <Plus className="h-4 w-4" />
            New Task
          </button>
        </div>
      </div>

      {/* Add / Edit Task Form */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="glass-panel rounded-md p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-black/10 pb-2.5 dark:border-[#2a2a2a]">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#734ce0] dark:text-[#d7c8ff]">
              {editingId ? 'Edit Task Record' : 'New Task Record'}
            </h2>
            <button
              type="button"
              onClick={resetForm}
              className="rounded-[4px] p-1.5 text-[#8a8a8a] hover:bg-black/10 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Task Title *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Submit neural networks report"
                className="w-full rounded-xl border border-black/15 bg-white/80 px-3.5 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-500 focus:outline-none dark:border-white/16 dark:bg-black/55 dark:text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Notes (optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Key details or acceptance criteria"
                className="w-full rounded-xl border border-black/15 bg-white/80 px-3.5 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-500 focus:outline-none dark:border-white/16 dark:bg-black/55 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-black/15 bg-white/80 px-3.5 py-2 text-sm text-neutral-950 focus:border-neutral-500 focus:outline-none dark:border-white/16 dark:bg-black/55 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Due Time
              </label>
              <input
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="w-full rounded-xl border border-black/15 bg-white/80 px-3.5 py-2 text-sm text-neutral-950 focus:border-neutral-500 focus:outline-none dark:border-white/16 dark:bg-black/55 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-xl border border-black/15 bg-white/80 px-3.5 py-2 text-sm capitalize text-neutral-950 focus:border-neutral-500 focus:outline-none dark:border-white/16 dark:bg-neutral-900 dark:text-white"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TaskCategory)}
                  className="w-full rounded-xl border border-black/15 bg-white/80 px-3.5 py-2 text-sm capitalize text-neutral-950 focus:border-neutral-500 focus:outline-none dark:border-white/16 dark:bg-neutral-900 dark:text-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Est. Minutes
                </label>
                <input
                  type="number"
                  min={5}
                  max={480}
                  step={5}
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-black/15 bg-white/80 px-3.5 py-2 text-sm text-neutral-950 focus:border-neutral-500 focus:outline-none dark:border-white/16 dark:bg-black/55 dark:text-white"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={resetForm}
              className="axon-chip px-4 py-2 font-mono text-[11px] uppercase tracking-wider"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="axon-btn-primary px-5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider"
            >
              {editingId ? 'Save Changes' : 'Add Task'}
            </button>
          </div>
        </form>
      )}

      {/* Technical Filter & Sort Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {filterButtons.map((btn) => {
            const active = filter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={`rounded-[4px] border px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition ${
                  active
                    ? 'border-[#aa88ff] bg-[#aa88ff]/15 font-semibold text-[#4f2db3] dark:text-[#d7c8ff]'
                    : 'axon-chip'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 font-mono text-xs">
          <span className="uppercase tracking-wider text-[#5a5a66] dark:text-[#8a8a8a]">
            Sort:
          </span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as TaskSort)}
            className="rounded-[4px] border border-black/15 bg-white/80 px-3 py-1.5 font-mono text-xs text-[#16161c] focus:outline-none dark:border-[#2a2a2a] dark:bg-[#0b0b10] dark:text-[#dddddd]"
          >
            <option value="priority">Priority</option>
            <option value="deadline">Deadline</option>
          </select>
        </div>
      </div>

      {/* Indexed Research Task Records */}
      <div className="space-y-2.5">
        {filteredTasks.length === 0 ? (
          <div className="glass-panel rounded-md border-dashed p-10 text-center">
            <p className="font-mono text-sm uppercase tracking-wider text-[#16161c] dark:text-[#dddddd]">
              {tasks.length === 0 ? 'No Tasks Recorded' : 'No Matching Tasks'}
            </p>
            <p className="mt-1.5 font-mono text-xs text-[#5a5a66] dark:text-[#8a8a8a]">
              Add a task manually, speak a reminder to ULTRON, or load sample tasks.
            </p>
            {tasks.length === 0 && (
              <button
                type="button"
                onClick={onLoadSampleTasks}
                className="axon-btn-primary mt-4 inline-flex items-center gap-1.5 px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Load Sample Tasks
              </button>
            )}
          </div>
        ) : (
          filteredTasks.map((task, idx) => {
            const pStyle = PRIORITY_STYLES[task.priority];
            return (
              <div
                key={task.id}
                className={`glass-panel glass-panel-hover flex flex-col gap-3 rounded-md px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
                  task.completed ? 'opacity-55' : ''
                }`}
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <button
                    type="button"
                    onClick={() => onToggleComplete(task.id)}
                    className="mt-0.5 shrink-0 transition hover:scale-110"
                    aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                  >
                    {task.completed ? (
                      <CheckCircle2 className="h-5 w-5 text-[#aa88ff]" />
                    ) : (
                      <Circle className="h-5 w-5 text-[#8a8a8a] hover:text-[#aa88ff]" />
                    )}
                  </button>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-[#8a8a8a]">
                        #{String(idx + 1).padStart(2, '0')}
                      </span>
                      <span
                        className={`text-sm font-medium ${
                          task.completed
                            ? 'line-through text-[#8a8a8a]'
                            : 'text-[#16161c] dark:text-[#dddddd]'
                        }`}
                      >
                        {task.title}
                      </span>
                    </div>
                    {task.description && (
                      <p className="mt-0.5 text-xs text-[#5a5a66] dark:text-[#8a8a8a]">
                        {task.description}
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[10px] text-[#5a5a66] dark:text-[#8a8a8a]">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-[3px] border px-2 py-0.5 font-medium uppercase ${pStyle.pill}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${pStyle.dot}`} />
                        {task.priority}
                      </span>
                      <span className="rounded-[3px] border border-black/10 bg-black/5 px-2 py-0.5 uppercase dark:border-[#2a2a2a] dark:bg-white/[0.04] dark:text-[#dddddd]">
                        {task.category}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 opacity-75" />
                        {formatFriendlyDate(task.dueDate)}
                        {task.dueTime ? ` at ${formatTime12h(task.dueTime)}` : ''}
                      </span>
                      <span>• {task.estimatedMinutes}m</span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => openEditForm(task)}
                    className="axon-chip p-2"
                    aria-label="Edit task"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    className="axon-chip p-2 hover:border-rose-400/50 hover:text-rose-500 dark:hover:text-rose-300"
                    aria-label="Delete task"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
