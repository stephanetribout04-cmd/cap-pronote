import crypto from 'node:crypto';

export const SESSION_COOKIE = 'cap_sid';
export const IDLE_TTL_MS = 30 * 60 * 1000;
export const ABSOLUTE_TTL_MS = 4 * 60 * 60 * 1000;
const MAX_SESSIONS = 300;

const sessions = new Map();

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(data) {
  cleanupSessions();
  while (sessions.size >= MAX_SESSIONS) {
    const oldest = sessions.keys().next().value;
    if (oldest === undefined) break;
    sessions.delete(oldest);
  }
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  sessions.set(hashToken(token), { ...data, createdAt: now, lastSeen: now });
  return token;
}

export function getSession(token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 200) return null;
  const key = hashToken(token);
  const entry = sessions.get(key);
  if (!entry) return null;
  const now = Date.now();
  if (now - entry.lastSeen > IDLE_TTL_MS || now - entry.createdAt > ABSOLUTE_TTL_MS) {
    sessions.delete(key);
    return null;
  }
  entry.lastSeen = now;
  return entry;
}

export function destroySession(token) {
  if (typeof token === 'string' && token) sessions.delete(hashToken(token));
}

export function cleanupSessions(now = Date.now()) {
  for (const [key, entry] of sessions) {
    if (now - entry.lastSeen > IDLE_TTL_MS || now - entry.createdAt > ABSOLUTE_TTL_MS) {
      sessions.delete(key);
    }
  }
}

export function sessionCount() {
  return sessions.size;
}

export function parseCookies(header) {
  const result = {};
  if (typeof header !== 'string') return result;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!name || Object.prototype.hasOwnProperty.call(result, name)) continue;
    try {
      result[name] = decodeURIComponent(value);
    } catch {
      result[name] = value;
    }
  }
  return result;
}

export function readSessionToken(req) {
  return parseCookies(req.headers.cookie)[SESSION_COOKIE] ?? null;
}

export function sessionCookie(token, { secure }) {
  return [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${Math.floor(ABSOLUTE_TTL_MS / 1000)}`,
    secure ? 'Secure' : null,
  ]
    .filter(Boolean)
    .join('; ');
}

export function clearSessionCookie({ secure }) {
  return [
    `${SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=0',
    secure ? 'Secure' : null,
  ]
    .filter(Boolean)
    .join('; ');
}
