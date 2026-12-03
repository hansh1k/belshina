import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const STATE_FILE = path.join(DATA_DIR, 'club-state.json');

export interface PersistedClubState {
  standings?: unknown[];
  standingsMeta?: Record<string, unknown>;
  nextMatch?: Record<string, unknown>;
  fixtures?: unknown[];
  players?: unknown[];
  news?: unknown[];
  storeKits?: unknown[];
  orders?: unknown[];
  contacts?: Record<string, unknown>;
  updatedAtIso?: string;
}

const ADMIN_EMAIL = 'feschaaa@gmail.com';
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET ||
  crypto.createHash('sha256').update(`belshina-1976-${process.cwd()}`).digest('hex');

const activeTokens = new Map<string, {email: string; expiresAt: number}>();
const rateLimitMap = new Map<string, {count: number; resetAt: number}>();
const cooldownMap = new Map<string, number>();

export function checkIpRateLimit(
  key: string,
  limit: number,
  windowMs: number
): {allowed: boolean; retryAfterSec: number} {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(key, {count: 1, resetAt: now + windowMs});
    return {allowed: true, retryAfterSec: 0};
  }
  if (entry.count >= limit) {
    return {allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000))};
  }
  entry.count += 1;
  return {allowed: true, retryAfterSec: 0};
}

export function checkForceSyncCooldown(
  key: string,
  cooldownMs: number
): {allowed: boolean; retryAfterSec: number} {
  const now = Date.now();
  const last = cooldownMap.get(key) ?? 0;
  if (now - last < cooldownMs) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((cooldownMs - (now - last)) / 1000)),
    };
  }
  cooldownMap.set(key, now);
  return {allowed: true, retryAfterSec: 0};
}

export function verifyAdminPasscode(email: string, passcode: string): {
  ok: boolean;
  token?: string;
  email?: string;
  error?: string;
} {
  const expectedPasscode = (process.env.ADMIN_PASSCODE || 'belshina1976').trim();
  const cleanEmail = email.trim().toLowerCase() || ADMIN_EMAIL;
  if (passcode.trim() !== expectedPasscode) {
    return {ok: false, error: 'Неверный код доступа администратора.'};
  }
  const raw = `${cleanEmail}:${Date.now()}:${crypto.randomBytes(16).toString('hex')}`;
  const token = crypto.createHmac('sha256', SESSION_SECRET).update(raw).digest('hex');
  activeTokens.set(token, {email: cleanEmail, expiresAt: Date.now() + 12 * 60 * 60 * 1000});
  return {ok: true, token, email: cleanEmail};
}

export function verifyAdminBearer(authHeader?: string): {
  ok: boolean;
  email?: string;
  status: number;
  error?: string;
} {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {ok: false, status: 401, error: 'Требуется авторизация администратора.'};
  }
  const token = authHeader.slice(7).trim();
  const record = activeTokens.get(token);
  if (!record || Date.now() > record.expiresAt) {
    activeTokens.delete(token);
    return {ok: false, status: 401, error: 'Сессия администратора истекла. Войдите снова.'};
  }
  return {ok: true, status: 200, email: record.email};
}

export function revokeAdminToken(authHeader?: string): void {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return;
  activeTokens.delete(authHeader.slice(7).trim());
}

export function readPersistedState(): PersistedClubState {
  try {
    if (!fs.existsSync(STATE_FILE)) return {};
    const raw = fs.readFileSync(STATE_FILE, 'utf-8');
    return JSON.parse(raw) as PersistedClubState;
  } catch {
    return {};
  }
}

export function writePersistedState(patch: Partial<PersistedClubState>): PersistedClubState {
  fs.mkdirSync(DATA_DIR, {recursive: true});
  const current = readPersistedState();
  const merged: PersistedClubState = {
    ...current,
    ...patch,
    updatedAtIso: new Date().toISOString(),
  };
  fs.writeFileSync(STATE_FILE, JSON.stringify(merged, null, 2), 'utf-8');
  return merged;
}
