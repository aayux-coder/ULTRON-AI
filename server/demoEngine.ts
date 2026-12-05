import {
  validateExtractedTask,
  type TaskCategory,
  type TaskPriority,
  type ValidatedTaskInput,
} from './validation.ts';

export interface ServerTask {
  id: string;
  title: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: TaskPriority;
  category: TaskCategory;
  estimatedMinutes: number;
  completed: boolean;
}

export interface ServerPlanBlock {
  id: string;
  startTime: string;
  endTime: string;
  title: string;
  type: 'focus' | 'break' | 'review';
  taskId?: string;
  priority?: TaskPriority;
  category?: TaskCategory;
  isUrgent?: boolean;
  reason?: string;
}

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
};

function formatDateIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return formatDateIso(dt);
}

function resolveRelativeWeekday(baseIso: string, weekdayName: string): string {
  const map: Record<string, number> = {
    sunday: 0,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
  };
  const targetDay = map[weekdayName.toLowerCase()];
  if (targetDay === undefined) return baseIso;
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const current = dt.getDay();
  let diff = (targetDay - current + 7) % 7;
  if (diff === 0) diff = 7;
  dt.setDate(dt.getDate() + diff);
  return formatDateIso(dt);
}

function parseTimeFromSpeech(text: string): { dueTime: string | null; cleaned: string } {
  const match = text.match(/\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (match) {
    let hour = Number(match[1]);
    const minute = Number(match[2] ?? '0');
    const meridiem = match[3].toLowerCase();
    if (hour >= 1 && hour <= 12 && minute >= 0 && minute <= 59) {
      if (meridiem === 'pm' && hour !== 12) hour += 12;
      if (meridiem === 'am' && hour === 12) hour = 0;
      const dueTime = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      return {
        dueTime,
        cleaned: text.replace(match[0], '').trim(),
      };
    }
  }

  const milMatch = text.match(/\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (milMatch) {
    const dueTime = `${milMatch[1].padStart(2, '0')}:${milMatch[2]}`;
    return {
      dueTime,
      cleaned: text.replace(milMatch[0], '').trim(),
    };
  }

  return { dueTime: null, cleaned: text };
}

function parseDateFromSpeech(
  text: string,
  todayIso: string,
): { dueDate: string | null; cleaned: string } {
  if (/\btoday\b/i.test(text)) {
    return { dueDate: todayIso, cleaned: text.replace(/\b(?:by\s+|for\s+|on\s+)?today\b/i, '').trim() };
  }
  if (/\btomorrow\b/i.test(text)) {
    return {
      dueDate: addDays(todayIso, 1),
      cleaned: text.replace(/\b(?:by\s+|for\s+|on\s+)?tomorrow\b/i, '').trim(),
    };
  }
  const dayMatch = text.match(
    /\b(?:on\s+|by\s+|this\s+|next\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
  );
  if (dayMatch) {
    return {
      dueDate: resolveRelativeWeekday(todayIso, dayMatch[1]),
      cleaned: text.replace(dayMatch[0], '').trim(),
    };
  }
  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    return {
      dueDate: isoMatch[1],
      cleaned: text.replace(isoMatch[0], '').trim(),
    };
  }
  return { dueDate: null, cleaned: text };
}

function inferCategory(text: string): TaskCategory {
  const lower = text.toLowerCase();
  if (/\b(study|exam|notes|lecture|assignment|homework|read|course)\b/.test(lower)) return 'study';
  if (/\b(project|deploy|code|repo|build|prototype|design|presentation|slides)\b/.test(lower))
    return 'project';
  if (/\b(workout|gym|run|meditate|doctor|sleep|water|health)\b/.test(lower)) return 'health';
  if (/\b(groceries|buy|clean|laundry|pay|bank|errand|pickup)\b/.test(lower)) return 'errands';
  if (/\b(meeting|client|email|report|review|sprint|office|standup)\b/.test(lower)) return 'work';
  return 'personal';
}

function inferPriority(text: string): TaskPriority {
  const lower = text.toLowerCase();
  if (/\b(urgent|asap|critical|immediately)\b/.test(lower)) return 'urgent';
  if (/\b(high priority|important|submit|deadline|exam)\b/.test(lower)) return 'high';
  if (/\b(low priority|whenever|optional|someday)\b/.test(lower)) return 'low';
  return 'medium';
}

function minutesToTime(totalMinutes: number): string {
  const clamped = Math.min(23 * 60 + 45, Math.max(0, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function buildSmartSchedule(
  tasks: ServerTask[],
  todayIso: string,
  startHour = 9,
): {
  summary: string;
  mostUrgentTaskId: string | null;
  blocks: ServerPlanBlock[];
} {
  const openTasks = tasks
    .filter((t) => !t.completed)
    .sort((a, b) => {
      const aDueToday = a.dueDate && a.dueDate <= todayIso ? 1 : 0;
      const bDueToday = b.dueDate && b.dueDate <= todayIso ? 1 : 0;
      if (aDueToday !== bDueToday) return bDueToday - aDueToday;

      const pDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (pDiff !== 0) return pDiff;

      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      return 0;
    });

  if (openTasks.length === 0) {
    return {
      summary: 'Your schedule is clear. Add a task or focus goal and I will structure your time blocks.',
      mostUrgentTaskId: null,
      blocks: [
        {
          id: 'block-review',
          startTime: minutesToTime(startHour * 60),
          endTime: minutesToTime(startHour * 60 + 30),
          title: 'Daily Planning & Goal Calibration',
          type: 'review',
          reason: 'Clear backlog and set key priorities for the day.',
        },
      ],
    };
  }

  const mostUrgent = openTasks[0];
  const blocks: ServerPlanBlock[] = [];
  let cursor = startHour * 60;

  const selected = openTasks.slice(0, 5);
  selected.forEach((task, idx) => {
    const duration = Math.min(90, Math.max(20, task.estimatedMinutes || 45));
    blocks.push({
      id: `block-focus-${task.id}`,
      startTime: minutesToTime(cursor),
      endTime: minutesToTime(cursor + duration),
      title: task.title,
      type: 'focus',
      taskId: task.id,
      priority: task.priority,
      category: task.category,
      isUrgent: task.id === mostUrgent.id,
      reason:
        task.id === mostUrgent.id
          ? 'Highest urgency based on priority and approaching deadline.'
          : `${task.priority.toUpperCase()} priority ${task.category} session.`,
    });
    cursor += duration;

    if (idx < selected.length - 1) {
      const breakDuration = idx === 1 ? 15 : 10;
      blocks.push({
        id: `block-break-${idx}`,
        startTime: minutesToTime(cursor),
        endTime: minutesToTime(cursor + breakDuration),
        title: breakDuration >= 15 ? 'Recharge & Hydration Break' : 'Short Reset Break',
        type: 'break',
        reason: 'Protects focus quality between deep work intervals.',
      });
      cursor += breakDuration;
    }
  });

  blocks.push({
    id: 'block-wrapup',
    startTime: minutesToTime(cursor + 10),
    endTime: minutesToTime(cursor + 25),
    title: 'End-of-Day Progress Check',
    type: 'review',
    reason: 'Review completed milestones and prep tomorrow’s top action.',
  });

  return {
    summary: `Prioritized ${selected.length} key session${selected.length > 1 ? 's' : ''} with short recovery breaks, leading with "${mostUrgent.title}".`,
    mostUrgentTaskId: mostUrgent.id,
    blocks,
  };
}

export interface DemoChatResponse {
  reply: string;
  intent: string;
  extractedTask?: ValidatedTaskInput;
  completeTaskId?: string;
  generatePlan?: boolean;
  sources?: Array<{ title: string; url: string; domain: string }>;
  isDemo: true;
}

export function runDemoChat(params: {
  message: string;
  tasks: ServerTask[];
  userName: string;
  todayIso: string;
}): DemoChatResponse {
  const { message, tasks, userName, todayIso } = params;
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();
  const openTasks = tasks.filter((t) => !t.completed);

  // 1. Plan my day
  if (/\b(plan my day|daily plan|schedule my day|what should i focus on|next best action|focus)\b/i.test(lower)) {
    const plan = buildSmartSchedule(tasks, todayIso);
    const top = openTasks[0];
    if (/\b(focus|next best action)\b/i.test(lower) && top) {
      return {
        intent: 'plan_day',
        generatePlan: true,
        reply: `${userName}, your highest-leverage move right now is "${top.title}"${top.dueDate ? ` (due ${top.dueDate}${top.dueTime ? ` at ${top.dueTime}` : ''})` : ''}. I have also refreshed your time-block plan with short breaks so you stay sharp.`,
        isDemo: true,
      };
    }
    return {
      intent: 'plan_day',
      generatePlan: true,
      reply: `Understood, ${userName}. ${plan.summary} Open Today’s Plan to review or adjust your schedule.`,
      isDemo: true,
    };
  }

  // 2. List tasks
  if (
    /\b(what is on my task list|my tasks|list tasks|show tasks|open tasks|due today|what do i have)\b/i.test(
      lower,
    )
  ) {
    if (openTasks.length === 0) {
      return {
        intent: 'list_tasks',
        reply: `Your task list is completely clear, ${userName}. Either you are remarkably ahead of schedule, or we have not logged your next objective yet.`,
        isDemo: true,
      };
    }
    const dueToday = openTasks.filter((t) => t.dueDate === todayIso);
    const preview = openTasks
      .slice(0, 4)
      .map(
        (t) =>
          `${t.title} (${t.priority}${t.dueDate ? `, due ${t.dueDate}` : ''})`,
      )
      .join('; ');
    return {
      intent: 'list_tasks',
      reply: `You have ${openTasks.length} open task${openTasks.length > 1 ? 's' : ''}${dueToday.length > 0 ? `, with ${dueToday.length} due today` : ''}. Top items: ${preview}.`,
      isDemo: true,
    };
  }

  // 3. Complete task
  if (/\b(complete|finish|mark done|check off)\b/i.test(lower)) {
    const match = openTasks.find((t) =>
      lower.includes(t.title.toLowerCase().slice(0, 14)),
    );
    if (match) {
      return {
        intent: 'complete_task',
        completeTaskId: match.id,
        reply: `Marked "${match.title}" as completed. One less thing standing in your way, ${userName}.`,
        isDemo: true,
      };
    }
  }

  // 4. Add task
  if (
    /\b(remind me to|add a task|add task|create task|new task|schedule|need to|todo)\b/i.test(
      lower,
    )
  ) {
    let rawTitle = trimmed
      .replace(
        /^(?:hey\s+ultron[,\s]*)?(?:please\s+)?(?:remind me to|add a task(?: to)?|add task(?: to)?|create(?: a)? task(?: to)?|new task:?|i need to)\s+/i,
        '',
      )
      .trim();

    const timeParsed = parseTimeFromSpeech(rawTitle);
    const dateParsed = parseDateFromSpeech(timeParsed.cleaned, todayIso);
    const cleanTitle = dateParsed.cleaned.replace(/[.,!?]+$/, '').trim();

    const validation = validateExtractedTask({
      intent: 'add_task',
      task_title: cleanTitle || rawTitle,
      due_date: dateParsed.dueDate,
      due_time: timeParsed.dueTime,
      priority: inferPriority(trimmed),
      category: inferCategory(trimmed),
      estimated_minutes: 45,
    });

    if (validation.valid) {
      const d = validation.data;
      const when = d.due_date
        ? ` for ${d.due_date}${d.due_time ? ` at ${d.due_time}` : ''}`
        : '';
      return {
        intent: 'add_task',
        extractedTask: d,
        reply: `Task added successfully: "${d.task_title}"${when} (${d.priority} priority).`,
        isDemo: true,
      };
    }

    return {
      intent: 'add_task',
      reply: `I am ready to add that task, ${userName}, but I need a clear title. Try saying: "Remind me to submit my project Friday at 5 PM."`,
      isDemo: true,
    };
  }

  // 5. Web search (Demo Mode simulated search)
  if (/\b(search|look up|latest|news|headlines|web|what is happening|trending)\b/i.test(lower)) {
    const isAiNews = /\b(ai|artificial intelligence|tech|technology|headlines)\b/i.test(lower);
    const isIdeas = /\b(idea|ideas|project)\b/i.test(lower);

    if (isIdeas) {
      return {
        intent: 'web_search',
        reply: `In Demo Mode (live Gemini web search is off until GEMINI_API_KEY is configured), here are three high-impact AI project ideas: an interactive voice-first study coach, a local-first meeting action extractor, and a real-time code review assistant. Connect your Gemini key in the server environment for live grounded search results.`,
        sources: [
          { title: 'Google AI for Developers — Gemini API Overview', url: 'https://ai.google.dev/gemini-api/docs', domain: 'ai.google.dev' },
          { title: 'MDN Web Speech API Documentation', url: 'https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API', domain: 'developer.mozilla.org' },
        ],
        isDemo: true,
      };
    }

    return {
      intent: 'web_search',
      reply: isAiNews
        ? `Demo Mode is active because GEMINI_API_KEY is not configured yet. Once connected, I can fetch live Google-grounded AI and technology headlines with clickable sources. Meanwhile, I can still organize your tasks, build Today’s Plan, and answer general questions.`
        : `Demo Mode is active because GEMINI_API_KEY is not configured yet. Add GEMINI_API_KEY in your server .env file to enable live web-grounded answers.`,
      sources: [
        { title: 'Gemini Grounding with Google Search', url: 'https://ai.google.dev/gemini-api/docs/grounding', domain: 'ai.google.dev' },
      ],
      isDemo: true,
    };
  }

  // 6. General chat / greeting / summary
  if (/\b(hello|hi|hey|good morning|good afternoon|good evening|status)\b/i.test(lower)) {
    return {
      intent: 'general_chat',
      reply: `Online and ready, ${userName}. You currently have ${openTasks.length} open task${openTasks.length === 1 ? '' : 's'}. Ask me to plan your day, capture a reminder, or check your priorities.`,
      isDemo: true,
    };
  }

  if (/\b(summar|recap|overview)\b/i.test(lower)) {
    const completedCount = tasks.filter((t) => t.completed).length;
    return {
      intent: 'summarize',
      reply: `Here is your current brief, ${userName}: ${completedCount} task${completedCount === 1 ? '' : 's'} completed and ${openTasks.length} remaining. ${openTasks[0] ? `Your top priority is "${openTasks[0].title}".` : 'Your queue is clear.'}`,
      isDemo: true,
    };
  }

  return {
    intent: 'general_chat',
    reply: `I am currently running in Demo Mode because GEMINI_API_KEY is not configured on the server. I can still add tasks from natural commands, summarize your list, and generate Today’s Plan—just say "Plan my day" or "Remind me to review notes tomorrow at 4 PM."`,
    isDemo: true,
  };
}
