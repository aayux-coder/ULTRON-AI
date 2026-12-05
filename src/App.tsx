import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from './components/AppShell';
import { ChatPage } from './components/ChatPage';
import { CommandCenterPage } from './components/CommandCenterPage';
import { GoogleAppsPage } from './components/GoogleAppsPage';
import { UltronLanding } from './components/landing/UltronLanding';
import { SettingsPage } from './components/SettingsPage';
import { TasksPage } from './components/TasksPage';
import { ToastContainer } from './components/ToastContainer';
import { TodaysPlanPage } from './components/TodaysPlanPage';
import { useFocusClock } from './hooks/useFocusClock';
import { useTheme } from './hooks/useTheme';
import { useVoiceAssistant } from './hooks/useVoiceAssistant';
import { useVoiceOutput } from './hooks/useVoiceOutput';
import {
  fetchApiHealth,
  generateDailyPlanApi,
  sendChatToUltron,
  verifyApiConnections,
} from './services/api';
import {
  fetchCalendarEvents,
  fetchIntegrationsHealth,
} from './services/googleIntegrationsApi';
import {
  isFirebaseConfigured,
  signInWithGoogle,
  signOutUser,
  subscribeToAuthChanges,
} from './services/firebase';
import {
  clearChatHistoryInFirestore,
  deleteScheduleBlockFromFirestore,
  deleteTaskFromFirestore,
  ensureUserProfileDoc,
  loadUserFirestoreData,
  syncAllTasksToFirestore,
  syncChatMessageToFirestore,
  syncIntegrationStatusToFirestore,
  syncPreferencesToFirestore,
  syncScheduleBlocksBatchToFirestore,
  syncScheduleBlockToFirestore,
  syncTaskToFirestore,
} from './services/firestoreSync';
import type {
  ApiStatus,
  AuthUserProfile,
  ChatMessage,
  GoogleCalendarEvent,
  IntegrationsHealthResponse,
  NavTab,
  ScheduleBlock,
  ScheduleCategory,
  ScheduleColor,
  ThemePreference,
  ToastItem,
  UltronSettings,
  UltronState,
  UltronTask,
} from './types/ultron';
import {
  findNextAvailableSlot,
  timeToMinutes,
} from './utils/scheduleHelpers';
import {
  DEFAULT_SETTINGS,
  getSampleTasks,
  loadChatHistory,
  loadGlobalTheme,
  loadScheduleBlocks,
  loadSettings,
  loadTasks,
  saveChatHistory,
  saveGlobalTheme,
  saveScheduleBlocks,
  saveSettings,
  saveTasks,
} from './utils/storage';
import { getTodayIso, validateExtractedTaskClient } from './utils/taskHelpers';

const THEME_CYCLE: ThemePreference[] = ['dark', 'light', 'system'];

function mapCategoryFromAi(
  rawType: 'focus' | 'break' | 'review',
  taskCategory?: string,
): { category: ScheduleCategory; color: ScheduleColor } {
  if (rawType === 'break') return { category: 'Break', color: 'emerald' };
  if (rawType === 'review') return { category: 'Other', color: 'slate' };
  switch (taskCategory) {
    case 'study':
      return { category: 'Study', color: 'violet' };
    case 'project':
      return { category: 'Assignment', color: 'blue' };
    case 'health':
      return { category: 'Exercise', color: 'emerald' };
    case 'work':
      return { category: 'Meeting', color: 'cyan' };
    default:
      return { category: 'Personal', color: 'cyan' };
  }
}

export const App: React.FC = () => {
  // Authentication state
  const [authChecking, setAuthChecking] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [guestTheme, setGuestTheme] = useState<ThemePreference>(() =>
    loadGlobalTheme(),
  );

  // App state
  const [activeTab, setActiveTab] = useState<NavTab>('command-center');
  const [showHomeLanding, setShowHomeLanding] = useState(false);
  const pendingTabRef = useRef<NavTab>('command-center');
  const [tasks, setTasks] = useState<UltronTask[]>([]);
  const [scheduleBlocks, setScheduleBlocks] = useState<ScheduleBlock[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [settings, setSettings] = useState<UltronSettings>(() => ({
    ...DEFAULT_SETTINGS,
    theme: loadGlobalTheme(),
  }));
  const [apiStatus, setApiStatus] = useState<ApiStatus>({
    geminiConfigured: false,
    elevenLabsConfigured: false,
    elevenLabsVoiceIdConfigured: false,
    demoMode: true,
    serverHealthy: true,
    geminiState: 'unconfigured',
    geminiMessage: 'Checking backend configuration...',
    elevenLabsState: 'unconfigured',
    elevenLabsMessage: 'Checking backend configuration...',
  });
  const [isVerifyingConnections, setIsVerifyingConnections] = useState(false);
  const [integrationsHealth, setIntegrationsHealth] =
    useState<IntegrationsHealthResponse>({
      serverHealthy: true,
      geminiConfigured: false,
      calendar: {
        configured: false,
        connected: false,
        status: 'unconfigured',
        message: 'Checking Google Calendar integration...',
      },
      gmail: {
        configured: false,
        connected: false,
        status: 'unconfigured',
        message: 'Checking Gmail integration...',
      },
      youtube: {
        configured: false,
        connected: false,
        status: 'unconfigured',
        message: 'Checking YouTube Data API...',
      },
      maps: {
        configured: false,
        connected: false,
        status: 'unconfigured',
        message: 'Checking Google Places API...',
      },
    });
  const [calendarEvents, setCalendarEvents] = useState<GoogleCalendarEvent[]>([]);
  const focusClock = useFocusClock();

  const [isThinking, setIsThinking] = useState(false);
  const [isGeneratingAiPlan, setIsGeneratingAiPlan] = useState(false);
  const [hasErrorState, setHasErrorState] = useState(false);
  const [firestoreSyncError, setFirestoreSyncError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const errorTimerRef = useRef<number | null>(null);
  const userRef = useRef(user);
  const tasksRef = useRef(tasks);
  const scheduleBlocksRef = useRef(scheduleBlocks);
  const messagesRef = useRef(messages);
  const settingsRef = useRef(settings);

  userRef.current = user;
  tasksRef.current = tasks;
  scheduleBlocksRef.current = scheduleBlocks;
  messagesRef.current = messages;
  settingsRef.current = settings;

  const activeThemePref = user ? settings.theme : guestTheme;
  const resolvedTheme = useTheme(activeThemePref);

  const pushToast = useCallback(
    (type: ToastItem['type'], title: string, message?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const reportFirestoreError = useCallback(
    (actionLabel: string, err: unknown) => {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : `Failed to sync ${actionLabel} to Firestore. Changes are saved locally.`;
      setFirestoreSyncError(msg);
      pushToast('warning', 'Cloud Sync Warning', msg);
    },
    [pushToast],
  );

  const triggerErrorGlow = useCallback(() => {
    setHasErrorState(true);
    if (errorTimerRef.current !== null) {
      window.clearTimeout(errorTimerRef.current);
    }
    errorTimerRef.current = window.setTimeout(() => {
      setHasErrorState(false);
    }, 3500);
  }, []);

  // Subscribe to Firebase Authentication
  useEffect(() => {
    const unsubscribe = subscribeToAuthChanges(
      (authUser) => {
        setUser(authUser);
        setAuthChecking(false);
        setIsSigningIn(false);
        if (authUser) {
          setShowHomeLanding(false);
          setActiveTab(pendingTabRef.current);
          pendingTabRef.current = 'command-center';
        }
      },
      (errMsg) => {
        setAuthError(errMsg);
        setAuthChecking(false);
        setIsSigningIn(false);
      },
    );
    return unsubscribe;
  }, []);

  // Load offline localStorage + hydrate from Firestore whenever signed-in user changes
  useEffect(() => {
    if (!user) {
      setTasks([]);
      setScheduleBlocks([]);
      setMessages([]);
      setFirestoreSyncError(null);
      return;
    }

    let cancelled = false;
    const uid = user.uid;

    // Immediate offline cache load
    const cachedTasks = loadTasks(uid);
    const cachedBlocks = loadScheduleBlocks(uid);
    const cachedMsgs = loadChatHistory(uid);
    const cachedSettings = loadSettings(uid, user.displayName);

    setTasks(cachedTasks);
    setScheduleBlocks(cachedBlocks);
    setMessages(cachedMsgs);
    setSettings(cachedSettings);

    const hydrateCloud = async () => {
      try {
        await ensureUserProfileDoc(user);
        const cloud = await loadUserFirestoreData(uid);
        if (cancelled) return;

        if (cloud.tasks && cloud.tasks.length > 0) {
          setTasks(cloud.tasks);
          saveTasks(cloud.tasks, uid);
        } else if (cachedTasks.length > 0) {
          await syncAllTasksToFirestore(uid, cachedTasks);
        }

        if (cloud.scheduleBlocks && cloud.scheduleBlocks.length > 0) {
          setScheduleBlocks(cloud.scheduleBlocks);
          saveScheduleBlocks(cloud.scheduleBlocks, uid);
        } else if (cachedBlocks.length > 0) {
          await syncScheduleBlocksBatchToFirestore(uid, cachedBlocks);
        }

        if (cloud.conversations && cloud.conversations.length > 0) {
          setMessages(cloud.conversations);
          saveChatHistory(cloud.conversations, uid);
        }

        if (cloud.preferences) {
          const merged: UltronSettings = {
            ...cachedSettings,
            ...cloud.preferences,
            userName:
              cloud.preferences.userName || cachedSettings.userName || user.displayName,
          };
          setSettings(merged);
          saveSettings(merged, uid);
        } else {
          await syncPreferencesToFirestore(uid, cachedSettings);
        }

        setFirestoreSyncError(null);
      } catch (err) {
        if (!cancelled) {
          reportFirestoreError('workspace data', err);
        }
      }
    };

    void hydrateCloud();
    return () => {
      cancelled = true;
    };
  }, [user?.uid, reportFirestoreError]);

  // Persist localStorage whenever signed-in state changes
  useEffect(() => {
    if (!user) return;
    saveTasks(tasks, user.uid);
  }, [tasks, user]);

  useEffect(() => {
    if (!user) return;
    saveScheduleBlocks(scheduleBlocks, user.uid);
  }, [scheduleBlocks, user]);

  useEffect(() => {
    if (!user) return;
    saveChatHistory(messages, user.uid);
  }, [messages, user]);

  useEffect(() => {
    if (!user) return;
    saveSettings(settings, user.uid);
  }, [settings, user]);

  const refreshStatus = useCallback(async () => {
    setIsVerifyingConnections(true);
    try {
      const health = await fetchApiHealth();
      setApiStatus(health);
      if (health.serverHealthy && (health.geminiConfigured || health.elevenLabsConfigured)) {
        const verified = await verifyApiConnections();
        setApiStatus(verified);
      }
    } finally {
      setIsVerifyingConnections(false);
    }
  }, []);

  const refreshIntegrationsHealth = useCallback(async () => {
    const uid = userRef.current?.uid;
    try {
      const health = await fetchIntegrationsHealth(uid);
      setIntegrationsHealth(health);

      if (uid) {
        void syncIntegrationStatusToFirestore(uid, {
          calendarConnected: health.calendar.connected,
          gmailConnected: health.gmail.connected,
        }).catch(() => {});

        if (health.calendar.connected) {
          void fetchCalendarEvents({
            uid,
            timeMin: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
          })
            .then((evs) => setCalendarEvents(evs))
            .catch(() => {});
        } else {
          setCalendarEvents([]);
        }
      }
    } catch {
      // keep previous health state
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    if (user?.uid) {
      void refreshIntegrationsHealth();
    } else {
      setCalendarEvents([]);
    }
  }, [user?.uid, refreshIntegrationsHealth]);

  const voiceOutput = useVoiceOutput({
    voiceEnabled: settings.voiceEnabled,
    voiceVolume: settings.voiceVolume,
    onVoiceFailure: (reason) => {
      pushToast('warning', 'Voice Output Disabled for Reply', reason);
    },
  });

  const handleGoogleSignIn = useCallback(async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      const res = await signInWithGoogle();
      if (!res.redirected) {
        setIsSigningIn(false);
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to sign in with Google.',
      );
      setIsSigningIn(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    voiceOutput.stopSpeaking();
    try {
      await signOutUser();
      setActiveTab('command-center');
      pushToast('info', 'Signed Out', 'Your session has been closed securely.');
    } catch {
      pushToast('error', 'Sign Out Failed', 'Please try signing out again.');
    }
  }, [pushToast, voiceOutput]);

  const updateSettings = useCallback(
    (partial: Partial<UltronSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...partial };
        const uid = userRef.current?.uid;
        if (uid) {
          void syncPreferencesToFirestore(uid, next).catch((err) =>
            reportFirestoreError('preferences', err),
          );
        }
        return next;
      });
    },
    [reportFirestoreError],
  );

  const cycleTheme = useCallback(() => {
    const current = userRef.current ? settingsRef.current.theme : guestTheme;
    const next = THEME_CYCLE[(THEME_CYCLE.indexOf(current) + 1) % THEME_CYCLE.length];
    saveGlobalTheme(next);
    if (userRef.current) {
      updateSettings({ theme: next });
    } else {
      setGuestTheme(next);
    }
  }, [guestTheme, updateSettings]);

  // Task handlers
  const handleAddTask = useCallback(
    (
      input: Omit<
        UltronTask,
        'id' | 'completed' | 'completedAt' | 'createdAt' | 'updatedAt'
      >,
    ) => {
      const now = new Date().toISOString();
      const newTask: UltronTask = {
        ...input,
        id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        completed: false,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      setTasks((prev) => [newTask, ...prev]);
      if (userRef.current) {
        void syncTaskToFirestore(userRef.current.uid, newTask).catch((err) =>
          reportFirestoreError('new task', err),
        );
      }
      pushToast('success', 'Task Added', newTask.title);
      return newTask;
    },
    [pushToast, reportFirestoreError],
  );

  const handleUpdateTask = useCallback(
    (id: string, updates: Partial<UltronTask>) => {
      setTasks((prev) => {
        let updatedTask: UltronTask | null = null;
        const next = prev.map((t) => {
          if (t.id !== id) return t;
          updatedTask = { ...t, ...updates, updatedAt: new Date().toISOString() };
          return updatedTask;
        });
        if (updatedTask && userRef.current) {
          void syncTaskToFirestore(userRef.current.uid, updatedTask).catch((err) =>
            reportFirestoreError('task update', err),
          );
        }
        return next;
      });
      pushToast('info', 'Task Updated');
    },
    [pushToast, reportFirestoreError],
  );

  const handleDeleteTask = useCallback(
    (id: string) => {
      setTasks((prev) => prev.filter((t) => t.id !== id));
      if (userRef.current) {
        void deleteTaskFromFirestore(userRef.current.uid, id).catch((err) =>
          reportFirestoreError('task deletion', err),
        );
      }
      pushToast('info', 'Task Deleted');
    },
    [pushToast, reportFirestoreError],
  );

  const handleToggleComplete = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      setTasks((prev) => {
        let toggled: UltronTask | null = null;
        const next = prev.map((t) => {
          if (t.id !== id) return t;
          toggled = {
            ...t,
            completed: !t.completed,
            completedAt: !t.completed ? now : null,
            updatedAt: now,
          };
          return toggled;
        });
        if (toggled && userRef.current) {
          void syncTaskToFirestore(userRef.current.uid, toggled).catch((err) =>
            reportFirestoreError('task completion', err),
          );
        }
        return next;
      });
    },
    [reportFirestoreError],
  );

  // Schedule Block handlers
  const handleSaveScheduleBlock = useCallback(
    (
      payload: Omit<ScheduleBlock, 'id' | 'createdAt' | 'updatedAt'>,
      editingId?: string,
    ) => {
      const now = new Date().toISOString();
      if (editingId) {
        setScheduleBlocks((prev) => {
          let updated: ScheduleBlock | null = null;
          const next = prev.map((b) => {
            if (b.id !== editingId) return b;
            updated = { ...b, ...payload, updatedAt: now };
            return updated;
          });
          if (updated && userRef.current) {
            void syncScheduleBlockToFirestore(userRef.current.uid, updated).catch((err) =>
              reportFirestoreError('schedule block', err),
            );
          }
          return next;
        });
        pushToast('success', 'Schedule Block Updated', payload.title);
      } else {
        const newBlock: ScheduleBlock = {
          ...payload,
          id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          createdAt: now,
          updatedAt: now,
        };
        setScheduleBlocks((prev) => [...prev, newBlock]);
        if (userRef.current) {
          void syncScheduleBlockToFirestore(userRef.current.uid, newBlock).catch((err) =>
            reportFirestoreError('new schedule block', err),
          );
        }
        pushToast('success', 'Schedule Block Added', newBlock.title);
      }
    },
    [pushToast, reportFirestoreError],
  );

  const handleMoveOrResizeBlock = useCallback(
    (blockId: string, updates: { date?: string; startTime: string; endTime: string }) => {
      const now = new Date().toISOString();
      setScheduleBlocks((prev) => {
        let updated: ScheduleBlock | null = null;
        const next = prev.map((b) => {
          if (b.id !== blockId) return b;
          updated = {
            ...b,
            date: updates.date || b.date,
            startTime: updates.startTime,
            endTime: updates.endTime,
            updatedAt: now,
          };
          return updated;
        });
        if (updated && userRef.current) {
          void syncScheduleBlockToFirestore(userRef.current.uid, updated).catch((err) =>
            reportFirestoreError('schedule resize/move', err),
          );
        }
        return next;
      });
    },
    [reportFirestoreError],
  );

  const handleDuplicateScheduleBlock = useCallback(
    (block: ScheduleBlock) => {
      const dur = Math.max(
        15,
        timeToMinutes(block.endTime) - timeToMinutes(block.startTime),
      );
      const nextSlot = findNextAvailableSlot(
        block.date,
        dur,
        scheduleBlocksRef.current,
        timeToMinutes(block.endTime),
      );
      if (!nextSlot) {
        pushToast(
          'warning',
          'No Free Slot Available',
          'Could not find a non-overlapping slot on this day to duplicate the block.',
        );
        return;
      }

      const now = new Date().toISOString();
      const copy: ScheduleBlock = {
        ...block,
        id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        startTime: nextSlot.startTime,
        endTime: nextSlot.endTime,
        source: 'manual',
        createdAt: now,
        updatedAt: now,
      };
      setScheduleBlocks((prev) => [...prev, copy]);
      if (userRef.current) {
        void syncScheduleBlockToFirestore(userRef.current.uid, copy).catch((err) =>
          reportFirestoreError('duplicated block', err),
        );
      }
      pushToast('success', 'Schedule Block Duplicated', `${copy.title} (${copy.startTime})`);
    },
    [pushToast, reportFirestoreError],
  );

  const handleDeleteScheduleBlock = useCallback(
    (id: string) => {
      setScheduleBlocks((prev) => prev.filter((b) => b.id !== id));
      if (userRef.current) {
        void deleteScheduleBlockFromFirestore(userRef.current.uid, id).catch((err) =>
          reportFirestoreError('schedule block deletion', err),
        );
      }
      pushToast('info', 'Schedule Block Deleted');
    },
    [pushToast, reportFirestoreError],
  );

  const handleClearAiBlocks = useCallback(
    (targetDate: string) => {
      const toRemove = scheduleBlocksRef.current.filter(
        (b) => b.source === 'ai' && b.date === targetDate,
      );
      if (toRemove.length === 0) return;

      setScheduleBlocks((prev) =>
        prev.filter((b) => !(b.source === 'ai' && b.date === targetDate)),
      );
      if (userRef.current) {
        const uid = userRef.current.uid;
        void Promise.all(
          toRemove.map((b) => deleteScheduleBlockFromFirestore(uid, b.id)),
        ).catch((err) => reportFirestoreError('clearing AI blocks', err));
      }
      pushToast('info', 'AI Suggestions Cleared', `Kept all manually created blocks.`);
    },
    [pushToast, reportFirestoreError],
  );

  const handleGenerateAiPlan = useCallback(
    async (targetDate = getTodayIso()) => {
      setIsGeneratingAiPlan(true);
      try {
        const plan = await generateDailyPlanApi({
          tasks: tasksRef.current,
          userName: settingsRef.current.userName,
          targetDate,
          startHour: 9,
        });

        // Preserve all existing manual & non-overlapping blocks; place AI blocks only in open gaps
        let workingPool = [...scheduleBlocksRef.current];
        const createdAiBlocks: ScheduleBlock[] = [];
        const now = new Date().toISOString();

        for (const suggested of plan.blocks) {
          const desiredStart = Math.max(6 * 60, timeToMinutes(suggested.startTime));
          const desiredDur = Math.max(
            15,
            Math.min(180, timeToMinutes(suggested.endTime) - timeToMinutes(suggested.startTime)),
          );
          const openSlot = findNextAvailableSlot(
            targetDate,
            desiredDur,
            workingPool,
            desiredStart,
          );
          if (!openSlot) continue;

          const linkedTask = suggested.taskId
            ? tasksRef.current.find((t) => t.id === suggested.taskId)
            : undefined;
          const mapped = mapCategoryFromAi(suggested.type, linkedTask?.category);

          const aiBlock: ScheduleBlock = {
            id: `ai-blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            date: targetDate,
            startTime: openSlot.startTime,
            endTime: openSlot.endTime,
            title: suggested.title,
            notes: suggested.reason,
            category: mapped.category,
            color: mapped.color,
            priority: suggested.isUrgent ? 'urgent' : linkedTask?.priority || 'medium',
            repeat: 'none',
            source: 'ai',
            linkedTaskId: suggested.taskId,
            completed: false,
            createdAt: now,
            updatedAt: now,
          };

          workingPool.push(aiBlock);
          createdAiBlocks.push(aiBlock);
        }

        if (createdAiBlocks.length === 0) {
          pushToast(
            'warning',
            'Schedule Full',
            'No open slots were available without overlapping your existing blocks.',
          );
          return;
        }

        setScheduleBlocks((prev) => [...prev, ...createdAiBlocks]);
        if (userRef.current) {
          void syncScheduleBlocksBatchToFirestore(
            userRef.current.uid,
            createdAiBlocks,
          ).catch((err) => reportFirestoreError('AI plan blocks', err));
        }

        pushToast(
          'success',
          'AI Plan Suggestions Added',
          `Added ${createdAiBlocks.length} AI-suggested block${
            createdAiBlocks.length > 1 ? 's' : ''
          } into free slots without touching your manual blocks.`,
        );
      } catch {
        triggerErrorGlow();
        pushToast('error', 'AI Planner Unavailable', 'Could not generate suggestions.');
      } finally {
        setIsGeneratingAiPlan(false);
      }
    },
    [pushToast, reportFirestoreError, triggerErrorGlow],
  );

  // Chat command handler
  const handleSendCommand = useCallback(
    async (rawText: string, options?: { forceSearch?: boolean }) => {
      const text = rawText.trim();
      if (!text) return;

      setHasErrorState(false);
      voiceOutput.stopSpeaking();

      const userMsg: ChatMessage = {
        id: `msg-u-${Date.now()}`,
        role: 'user',
        content: text,
        timestamp: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, userMsg]);
      if (userRef.current) {
        void syncChatMessageToFirestore(userRef.current.uid, userMsg).catch((err) =>
          reportFirestoreError('chat message', err),
        );
      }
      setIsThinking(true);

      try {
        const result = await sendChatToUltron({
          message: text,
          history: messagesRef.current,
          tasks: tasksRef.current,
          userName: settingsRef.current.userName,
          forceSearch: options?.forceSearch,
        });

        let taskActionId: string | undefined;

        if (result.extractedTask) {
          const validated = validateExtractedTaskClient(result.extractedTask);
          if (validated) {
            setTasks((prev) => [validated, ...prev]);
            taskActionId = validated.id;
            if (userRef.current) {
              void syncTaskToFirestore(userRef.current.uid, validated).catch((err) =>
                reportFirestoreError('extracted task', err),
              );
            }
            pushToast('success', 'Task Added Successfully', validated.title);
          } else {
            pushToast(
              'warning',
              'Task Validation Skipped',
              'Extracted task data did not pass validation.',
            );
          }
        }

        if (result.completeTaskId) {
          handleToggleComplete(result.completeTaskId);
          pushToast('success', 'Task Completed');
        }

        if (result.generatePlan) {
          void handleGenerateAiPlan(getTodayIso());
        }

        const assistantMsg: ChatMessage = {
          id: `msg-a-${Date.now()}`,
          role: 'assistant',
          content: result.reply,
          timestamp: new Date().toISOString(),
          sources: result.sources,
          isDemo: result.isDemo,
          intent: result.intent,
          taskActionId,
        };

        setMessages((prev) => [...prev, assistantMsg]);
        if (userRef.current) {
          void syncChatMessageToFirestore(userRef.current.uid, assistantMsg).catch(
            (err) => reportFirestoreError('assistant reply', err),
          );
        }

        if (settingsRef.current.voiceEnabled) {
          void voiceOutput.speakText(result.reply, {
            allowDemoTts: settingsRef.current.autoSpeakInDemo,
          });
        }
      } catch (err) {
        triggerErrorGlow();
        const errorText =
          err instanceof Error && err.message
            ? err.message
            : 'I’m temporarily unable to reach my intelligence system. Please try again.';

        const errMsg: ChatMessage = {
          id: `msg-err-${Date.now()}`,
          role: 'assistant',
          content: errorText,
          timestamp: new Date().toISOString(),
          isError: true,
        };
        setMessages((prev) => [...prev, errMsg]);
        pushToast('error', 'Gemini Request Error', errorText);
      } finally {
        setIsThinking(false);
      }
    },
    [
      handleGenerateAiPlan,
      handleToggleComplete,
      pushToast,
      reportFirestoreError,
      triggerErrorGlow,
      voiceOutput,
    ],
  );

  const voiceAssistant = useVoiceAssistant({
    microphoneMode: settings.microphoneMode,
    isBusy: isThinking || voiceOutput.isSpeaking,
    onCommand: (cmd) => {
      void handleSendCommand(cmd);
    },
    onPermissionError: (msg) => {
      triggerErrorGlow();
      pushToast('warning', 'Microphone Unavailable', msg);
    },
  });

  const ultronState: UltronState = useMemo(() => {
    if (hasErrorState) return 'error';
    if (isThinking) return 'thinking';
    if (voiceOutput.isSpeaking) return 'speaking';
    if (voiceAssistant.isCapturingCommand) return 'listening';
    return 'idle';
  }, [
    hasErrorState,
    isThinking,
    voiceAssistant.isCapturingCommand,
    voiceOutput.isSpeaking,
  ]);

  const latestReply = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return messages[i];
    }
    return null;
  }, [messages]);

  const openTasksCount = useMemo(
    () => tasks.filter((t) => !t.completed).length,
    [tasks],
  );

  const handleTestVoice = useCallback(async () => {
    const result = await voiceOutput.speakText(
      'ULTRON online. Voice systems operational.',
      {
        force: true,
        allowDemoTts: settingsRef.current.autoSpeakInDemo,
      },
    );
    if (result.ok) {
      pushToast('success', 'Voice Systems Operational', 'Test audio played successfully.');
    } else if (result.reason) {
      pushToast('error', 'Voice Test Failed', result.reason);
    }
  }, [pushToast, voiceOutput]);

  const toggleVoice = useCallback(() => {
    const next = !settingsRef.current.voiceEnabled;
    if (!next) {
      voiceOutput.stopSpeaking();
    }
    updateSettings({ voiceEnabled: next });
  }, [updateSettings, voiceOutput]);

  const clearChat = useCallback(() => {
    setMessages([]);
    if (userRef.current) {
      void clearChatHistoryInFirestore(userRef.current.uid).catch((err) =>
        reportFirestoreError('chat clear', err),
      );
    }
    pushToast('info', 'Conversation Cleared');
  }, [pushToast, reportFirestoreError]);

  const loadSampleTasks = useCallback(() => {
    const sample = getSampleTasks();
    setTasks(sample);
    if (userRef.current) {
      void syncAllTasksToFirestore(userRef.current.uid, sample).catch((err) =>
        reportFirestoreError('sample tasks', err),
      );
    }
    pushToast('success', 'Sample Tasks Added');
  }, [pushToast, reportFirestoreError]);

  const handleLandingNavigateApp = useCallback(
    (tab: NavTab) => {
      if (userRef.current) {
        setActiveTab(tab);
        setShowHomeLanding(false);
      } else {
        pendingTabRef.current = tab;
        void handleGoogleSignIn();
      }
    },
    [handleGoogleSignIn],
  );

  // Protect all main app pages until user signs in, and allow optional Home screen after sign-in
  if (authChecking || !user || showHomeLanding) {
    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <UltronLanding
          isSignedIn={Boolean(user)}
          isCheckingAuth={authChecking}
          isSigningIn={isSigningIn}
          authError={authError}
          firebaseConfigured={isFirebaseConfigured}
          apiStatus={apiStatus}
          theme={activeThemePref}
          onCycleTheme={cycleTheme}
          onSignIn={() => void handleGoogleSignIn()}
          onNavigateApp={handleLandingNavigateApp}
        />
      </>
    );
  }

  return (
    <>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <AppShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        openTasksCount={openTasksCount}
        ultronState={ultronState}
        voiceEnabled={settings.voiceEnabled}
        onToggleVoice={toggleVoice}
        theme={settings.theme}
        resolvedTheme={resolvedTheme}
        onCycleTheme={cycleTheme}
        user={user}
        onSignOut={() => void handleSignOut()}
        onOpenLandingHome={() => setShowHomeLanding(true)}
        focusClock={focusClock.state}
        onToggleFocusClock={() =>
          focusClock.state.running ? focusClock.pause() : focusClock.resume()
        }
      >
        {activeTab === 'command-center' && (
            <CommandCenterPage
              userName={settings.userName}
              tasks={tasks}
              scheduleBlocks={scheduleBlocks}
              ultronState={ultronState}
              audioLevel={voiceOutput.audioLevel}
              resolvedTheme={resolvedTheme}
              apiStatus={apiStatus}
              latestReply={latestReply}
              voiceEnabled={settings.voiceEnabled}
              isSpeaking={voiceOutput.isSpeaking}
              hasReplayableAudio={Boolean(voiceOutput.lastSpokenText)}
              microphoneMode={settings.microphoneMode}
              micPermission={voiceAssistant.permissionStatus}
              speechSupported={voiceAssistant.speechSupported}
              wakeArmed={voiceAssistant.wakeArmed}
              isCapturingCommand={voiceAssistant.isCapturingCommand}
              interimTranscript={voiceAssistant.interimTranscript}
              wakeStatusText={voiceAssistant.wakeStatusText}
              onToggleWake={() => void voiceAssistant.toggleWakeListener()}
              onPushToTalk={() => void voiceAssistant.triggerPushToTalk()}
              onToggleVoice={toggleVoice}
              onStopSpeaking={voiceOutput.stopSpeaking}
              onReplayLast={() =>
                voiceOutput.replayLast(settings.autoSpeakInDemo)
              }
              onSendCommand={(txt) => void handleSendCommand(txt)}
              onCompleteTask={handleToggleComplete}
              onNavigate={setActiveTab}
              onGenerateAiPlan={() => void handleGenerateAiPlan(getTodayIso())}
            />
          )}

          {activeTab === 'chat' && (
            <ChatPage
              messages={messages}
              ultronState={ultronState}
              audioLevel={voiceOutput.audioLevel}
              resolvedTheme={resolvedTheme}
              apiStatus={apiStatus}
              voiceEnabled={settings.voiceEnabled}
              isSpeaking={voiceOutput.isSpeaking}
              isCapturingCommand={voiceAssistant.isCapturingCommand}
              interimTranscript={voiceAssistant.interimTranscript}
              onSendMessage={(txt, opts) => void handleSendCommand(txt, opts)}
              onSpeakMessage={(txt) =>
                void voiceOutput.speakText(txt, {
                  force: true,
                  allowDemoTts: settings.autoSpeakInDemo,
                })
              }
              onStopSpeaking={voiceOutput.stopSpeaking}
              onToggleVoice={toggleVoice}
              onPushToTalk={() => void voiceAssistant.triggerPushToTalk()}
              onClearChat={clearChat}
            />
          )}

          {activeTab === 'tasks' && (
            <TasksPage
              tasks={tasks}
              isCapturingCommand={voiceAssistant.isCapturingCommand}
              onAddTask={handleAddTask}
              onUpdateTask={handleUpdateTask}
              onDeleteTask={handleDeleteTask}
              onToggleComplete={handleToggleComplete}
              onPushToTalk={() => void voiceAssistant.triggerPushToTalk()}
              onLoadSampleTasks={loadSampleTasks}
            />
          )}

          {activeTab === 'plan' && (
            <TodaysPlanPage
              scheduleBlocks={scheduleBlocks}
              calendarEvents={calendarEvents}
              isGeneratingAi={isGeneratingAiPlan}
              onSaveBlock={handleSaveScheduleBlock}
              onMoveOrResizeBlock={handleMoveOrResizeBlock}
              onDuplicateBlock={handleDuplicateScheduleBlock}
              onDeleteBlock={handleDeleteScheduleBlock}
              onGenerateAiPlan={(date) => void handleGenerateAiPlan(date)}
              onClearAiBlocks={handleClearAiBlocks}
            />
          )}

          {activeTab === 'google-apps' && (
            <GoogleAppsPage
              user={user}
              userName={settings.userName}
              integrationsHealth={integrationsHealth}
              onRefreshIntegrations={refreshIntegrationsHealth}
              onCalendarEventsLoaded={setCalendarEvents}
              focusClock={focusClock}
              onSuggestAddTask={(title) => {
                handleAddTask({
                  title,
                  dueDate: getTodayIso(),
                  dueTime: null,
                  priority: 'medium',
                  category: 'work',
                  estimatedMinutes: 25,
                });
                setActiveTab('tasks');
              }}
              onOpenScheduleBuilder={() => setActiveTab('plan')}
              onNotify={pushToast}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsPage
              user={user}
              settings={settings}
              apiStatus={apiStatus}
              isVerifyingConnections={isVerifyingConnections}
              firebaseConfigured={isFirebaseConfigured}
              firestoreSyncError={firestoreSyncError}
              micPermission={voiceAssistant.permissionStatus}
              speechSupported={voiceAssistant.speechSupported}
              isSpeaking={voiceOutput.isSpeaking}
              lastVoiceError={voiceOutput.lastVoiceError}
              onUpdateSettings={updateSettings}
              onRetryConnections={() => void refreshStatus()}
              onRequestMic={() => void voiceAssistant.requestMicPermission()}
              onTestVoice={handleTestVoice}
              onStopSpeaking={voiceOutput.stopSpeaking}
              onClearChat={clearChat}
              onResetSampleTasks={loadSampleTasks}
              onSignOut={() => void handleSignOut()}
            />
          )}
      </AppShell>
    </>
  );
};

export default App;
