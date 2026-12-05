import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import type {
  AuthUserProfile,
  ChatMessage,
  ScheduleBlock,
  UltronSettings,
  UltronTask,
} from '../types/ultron';
import { getFirebaseDb } from './firebase';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) clean[k] = v;
  }
  return clean;
}

export interface HydratedUserData {
  tasks: UltronTask[] | null;
  scheduleBlocks: ScheduleBlock[] | null;
  preferences: Partial<UltronSettings> | null;
  conversations: ChatMessage[] | null;
}

export async function ensureUserProfileDoc(user: AuthUserProfile): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;

  const userRef = doc(db, 'users', user.uid);
  await setDoc(
    userRef,
    {
      uid: user.uid,
      displayName: user.displayName,
      email: user.email,
      photoURL: user.photoURL,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export async function loadUserFirestoreData(uid: string): Promise<HydratedUserData> {
  const db = getFirebaseDb();
  if (!db) {
    return {
      tasks: null,
      scheduleBlocks: null,
      preferences: null,
      conversations: null,
    };
  }

  const [tasksSnap, blocksSnap, prefsSnap, convSnap] = await Promise.all([
    getDocs(collection(db, 'users', uid, 'tasks')),
    getDocs(collection(db, 'users', uid, 'scheduleBlocks')),
    getDoc(doc(db, 'users', uid, 'preferences', 'main')),
    getDocs(
      query(
        collection(db, 'users', uid, 'conversations'),
        orderBy('timestamp', 'asc'),
        limit(100),
      ),
    ),
  ]);

  const tasks: UltronTask[] = tasksSnap.docs.map((d) => d.data() as UltronTask);
  const scheduleBlocks: ScheduleBlock[] = blocksSnap.docs.map(
    (d) => d.data() as ScheduleBlock,
  );
  const preferences = prefsSnap.exists()
    ? (prefsSnap.data() as Partial<UltronSettings>)
    : null;
  const conversations: ChatMessage[] = convSnap.docs.map(
    (d) => d.data() as ChatMessage,
  );

  return { tasks, scheduleBlocks, preferences, conversations };
}

export async function syncTaskToFirestore(uid: string, task: UltronTask): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await setDoc(
    doc(db, 'users', uid, 'tasks', task.id),
    stripUndefined(task as unknown as Record<string, unknown>),
  );
}

export async function deleteTaskFromFirestore(uid: string, taskId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await deleteDoc(doc(db, 'users', uid, 'tasks', taskId));
}

export async function syncAllTasksToFirestore(uid: string, tasks: UltronTask[]): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  const batch = writeBatch(db);
  for (const task of tasks) {
    batch.set(
      doc(db, 'users', uid, 'tasks', task.id),
      stripUndefined(task as unknown as Record<string, unknown>),
    );
  }
  await batch.commit();
}

export async function syncScheduleBlockToFirestore(
  uid: string,
  block: ScheduleBlock,
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await setDoc(
    doc(db, 'users', uid, 'scheduleBlocks', block.id),
    stripUndefined(block as unknown as Record<string, unknown>),
  );
}

export async function deleteScheduleBlockFromFirestore(
  uid: string,
  blockId: string,
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await deleteDoc(doc(db, 'users', uid, 'scheduleBlocks', blockId));
}

export async function syncScheduleBlocksBatchToFirestore(
  uid: string,
  blocks: ScheduleBlock[],
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  const batch = writeBatch(db);
  for (const block of blocks) {
    batch.set(
      doc(db, 'users', uid, 'scheduleBlocks', block.id),
      stripUndefined(block as unknown as Record<string, unknown>),
    );
  }
  await batch.commit();
}

export async function syncPreferencesToFirestore(
  uid: string,
  settings: UltronSettings,
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await setDoc(
    doc(db, 'users', uid, 'preferences', 'main'),
    {
      ...settings,
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );
}

export async function syncChatMessageToFirestore(
  uid: string,
  message: ChatMessage,
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  await setDoc(
    doc(db, 'users', uid, 'conversations', message.id),
    stripUndefined(message as unknown as Record<string, unknown>),
  );
}

export async function clearChatHistoryInFirestore(uid: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  const snap = await getDocs(collection(db, 'users', uid, 'conversations'));
  if (snap.empty) return;
  const batch = writeBatch(db);
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
}

export async function syncIntegrationStatusToFirestore(
  uid: string,
  status: {
    calendarConnected: boolean;
    gmailConnected: boolean;
  },
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  // Store ONLY non-sensitive boolean connection flags — never tokens or secrets
  await setDoc(
    doc(db, 'users', uid, 'preferences', 'integrations'),
    {
      calendarConnected: Boolean(status.calendarConnected),
      gmailConnected: Boolean(status.gmailConnected),
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );
}
