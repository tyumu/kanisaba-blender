import crypto from 'node:crypto';
import { Firestore } from '@google-cloud/firestore';
import { hashToken } from './session';

export type ProgressMap = Record<string, Record<string, boolean>>;

interface UserDoc {
  username: string;
  avatarUrl: string | null;
  progress: ProgressMap;
  updatedAt: string;
}

let firestoreClient: Firestore | null | undefined;
const memoryUsers = new Map<string, UserDoc>();
const memoryAddonTokens = new Map<string, { userId: string; username: string; createdAt: string }>();

function getFirestore(): Firestore | null {
  if (firestoreClient !== undefined) return firestoreClient;

  const enabled =
    Boolean(process.env.GOOGLE_CLOUD_PROJECT) ||
    Boolean(process.env.K_SERVICE) ||
    Boolean(process.env.FIRESTORE_EMULATOR_HOST) ||
    process.env.USE_FIRESTORE === 'true';

  if (!enabled) {
    firestoreClient = null;
    return null;
  }

  try {
    firestoreClient = new Firestore();
    return firestoreClient;
  } catch {
    firestoreClient = null;
    return null;
  }
}

export async function upsertUserProfile(userId: string, username: string, avatarUrl: string | null): Promise<void> {
  const db = getFirestore();
  const now = new Date().toISOString();

  if (!db) {
    const existing = memoryUsers.get(userId);
    memoryUsers.set(userId, {
      username,
      avatarUrl,
      progress: existing?.progress ?? {},
      updatedAt: now,
    });
    return;
  }

  await db
    .collection('users')
    .doc(userId)
    .set({ username, avatarUrl, updatedAt: now }, { merge: true });
}

export async function getUserProgress(userId: string): Promise<ProgressMap> {
  const db = getFirestore();
  if (!db) {
    return memoryUsers.get(userId)?.progress ?? {};
  }

  const snap = await db.collection('users').doc(userId).get();
  if (!snap.exists) return {};
  const data = snap.data() as Partial<UserDoc> | undefined;
  return data?.progress ?? {};
}

export async function updateStepProgress(
  userId: string,
  courseSlug: string,
  stepId: string,
  done: boolean
): Promise<Record<string, boolean>> {
  const db = getFirestore();
  const now = new Date().toISOString();

  if (!db) {
    const existing = memoryUsers.get(userId) ?? {
      username: '',
      avatarUrl: null,
      progress: {},
      updatedAt: now,
    };
    const courseProgress = { ...(existing.progress[courseSlug] ?? {}), [stepId]: done };
    existing.progress = { ...existing.progress, [courseSlug]: courseProgress };
    existing.updatedAt = now;
    memoryUsers.set(userId, existing);
    return courseProgress;
  }

  const ref = db.collection('users').doc(userId);
  await ref.set(
    {
      progress: {
        [courseSlug]: {
          [stepId]: done,
        },
      },
      updatedAt: now,
    },
    { merge: true }
  );

  const updated = await getUserProgress(userId);
  return updated[courseSlug] ?? {};
}

export async function createAddonToken(userId: string, username: string): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const now = new Date().toISOString();
  const db = getFirestore();

  if (!db) {
    memoryAddonTokens.set(tokenHash, { userId, username, createdAt: now });
    return rawToken;
  }

  await db.collection('addonTokens').doc(tokenHash).set({
    userId,
    username,
    createdAt: now,
  });

  return rawToken;
}

export async function resolveAddonToken(rawToken: string): Promise<{ userId: string; username: string } | null> {
  const tokenHash = hashToken(rawToken);
  const db = getFirestore();

  if (!db) {
    const entry = memoryAddonTokens.get(tokenHash);
    return entry ? { userId: entry.userId, username: entry.username } : null;
  }

  const snap = await db.collection('addonTokens').doc(tokenHash).get();
  if (!snap.exists) return null;
  const data = snap.data() as { userId?: string; username?: string } | undefined;
  if (!data?.userId) return null;
  return { userId: data.userId, username: data.username ?? '' };
}
