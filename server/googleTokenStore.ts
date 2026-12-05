import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type OAuthGoogleService = 'calendar' | 'gmail';

export interface StoredOAuthToken {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // epoch ms
  scope: string;
  updatedAt: string;
}

interface EncryptedRecord {
  iv: string;
  tag: string;
  data: string;
}

type EncryptedStoreFile = Record<string, EncryptedRecord>;

const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_PATH = path.join(DATA_DIR, 'google-tokens.enc.json');

function getEncryptionKey(): Buffer {
  const raw = process.env.INTEGRATION_TOKEN_ENCRYPTION_KEY?.trim() || '';
  if (raw.length < 16) {
    throw new Error(
      'INTEGRATION_TOKEN_ENCRYPTION_KEY must be set on the server (minimum 16 characters).',
    );
  }
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

function readStoreFile(): EncryptedStoreFile {
  try {
    if (!fs.existsSync(STORE_PATH)) return {};
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as EncryptedStoreFile) : {};
  } catch {
    return {};
  }
}

function writeStoreFile(store: EncryptedStoreFile): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
}

function recordKey(uid: string, service: OAuthGoogleService): string {
  return `${uid}::${service}`;
}

function encryptPayload(payload: StoredOAuthToken): EncryptedRecord {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const json = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(json, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  };
}

function decryptPayload(rec: EncryptedRecord): StoredOAuthToken | null {
  try {
    const key = getEncryptionKey();
    const iv = Buffer.from(rec.iv, 'base64');
    const tag = Buffer.from(rec.tag, 'base64');
    const data = Buffer.from(rec.data, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString(
      'utf8',
    );
    return JSON.parse(decrypted) as StoredOAuthToken;
  } catch {
    return null;
  }
}

export function isTokenEncryptionConfigured(): boolean {
  return (process.env.INTEGRATION_TOKEN_ENCRYPTION_KEY?.trim() || '').length >= 16;
}

export function hasStoredToken(uid: string, service: OAuthGoogleService): boolean {
  if (!uid || !isTokenEncryptionConfigured()) return false;
  const store = readStoreFile();
  const rec = store[recordKey(uid, service)];
  if (!rec) return false;
  return decryptPayload(rec) !== null;
}

export function getStoredTokenMetadata(
  uid: string,
  service: OAuthGoogleService,
): { connected: boolean; scopes: string[]; updatedAt?: string } {
  if (!uid || !isTokenEncryptionConfigured()) {
    return { connected: false, scopes: [] };
  }
  const store = readStoreFile();
  const rec = store[recordKey(uid, service)];
  if (!rec) return { connected: false, scopes: [] };
  const payload = decryptPayload(rec);
  if (!payload) return { connected: false, scopes: [] };
  return {
    connected: true,
    scopes: payload.scope ? payload.scope.split(/\s+/).filter(Boolean) : [],
    updatedAt: payload.updatedAt,
  };
}

export function saveEncryptedToken(
  uid: string,
  service: OAuthGoogleService,
  token: StoredOAuthToken,
): void {
  const store = readStoreFile();
  const existing = store[recordKey(uid, service)];
  let refreshToken = token.refreshToken;
  if (!refreshToken && existing) {
    const prev = decryptPayload(existing);
    if (prev?.refreshToken) {
      refreshToken = prev.refreshToken;
    }
  }
  store[recordKey(uid, service)] = encryptPayload({
    ...token,
    refreshToken,
    updatedAt: new Date().toISOString(),
  });
  writeStoreFile(store);
}

export function deleteStoredToken(uid: string, service: OAuthGoogleService): void {
  const store = readStoreFile();
  const key = recordKey(uid, service);
  if (key in store) {
    delete store[key];
    writeStoreFile(store);
  }
}

export async function getValidAccessToken(
  uid: string,
  service: OAuthGoogleService,
): Promise<string> {
  if (!uid) {
    throw new Error('User authentication is required for this Google integration.');
  }
  const store = readStoreFile();
  const rec = store[recordKey(uid, service)];
  if (!rec) {
    throw new Error(
      `Google ${service === 'calendar' ? 'Calendar' : 'Gmail'} is not connected for this account.`,
    );
  }
  const token = decryptPayload(rec);
  if (!token) {
    throw new Error('Stored integration token could not be decrypted. Please reconnect.');
  }

  // Return immediately if still valid for at least 60 seconds
  if (token.expiresAt > Date.now() + 60_000) {
    return token.accessToken;
  }

  if (!token.refreshToken) {
    deleteStoredToken(uid, service);
    throw new Error(
      `Google ${service === 'calendar' ? 'Calendar' : 'Gmail'} session expired. Please reconnect.`,
    );
  }

  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() || '';
  if (!clientId || !clientSecret) {
    throw new Error('Google OAuth client credentials are not configured on the server.');
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: token.refreshToken,
    grant_type: 'refresh_token',
  });

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!resp.ok) {
    deleteStoredToken(uid, service);
    throw new Error('Unable to refresh Google access token. Please reconnect your account.');
  }

  const refreshed = (await resp.json()) as {
    access_token: string;
    expires_in?: number;
    scope?: string;
  };

  const updated: StoredOAuthToken = {
    accessToken: refreshed.access_token,
    refreshToken: token.refreshToken,
    expiresAt: Date.now() + (refreshed.expires_in ?? 3600) * 1000,
    scope: refreshed.scope || token.scope,
    updatedAt: new Date().toISOString(),
  };

  saveEncryptedToken(uid, service, updated);
  return updated.accessToken;
}

export async function revokeAndDeleteToken(
  uid: string,
  service: OAuthGoogleService,
): Promise<void> {
  try {
    const store = readStoreFile();
    const rec = store[recordKey(uid, service)];
    const token = rec ? decryptPayload(rec) : null;
    if (token?.accessToken) {
      await fetch(
        `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token.accessToken)}`,
        { method: 'POST' },
      ).catch(() => {});
    }
  } finally {
    deleteStoredToken(uid, service);
  }
}
