import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiError,
  createRateLimiter,
  isPrivateIp,
  normalizePronoteUrl,
  safeFetch,
  stripHtml,
  withTimeout,
} from '../security.js';
import { triageMessage, parisParts, parisZonedToUtc } from '../cap-data.js';
import { mapLoginError, validateCredentials, validateQrPayload } from '../pronote.js';
import {
  cleanupSessions,
  createSession,
  destroySession,
  getSession,
  parseCookies,
  sessionCookie,
  sessionCount,
} from '../session.js';

test('isPrivateIp blocks private, loopback, link-local and reserved ranges', () => {
  for (const ip of [
    '127.0.0.1',
    '10.0.0.5',
    '172.16.4.2',
    '172.31.255.255',
    '192.168.1.10',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '::1',
    '::',
    'fd00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    'not-an-ip',
    '',
  ]) {
    assert.equal(isPrivateIp(ip), true, `${ip} must be blocked`);
  }
  for (const ip of ['8.8.8.8', '1.1.1.1', '51.15.0.1', '2001:4860:4860::8888']) {
    assert.equal(isPrivateIp(ip), false, `${ip} must be allowed`);
  }
});

test('normalizePronoteUrl accepts real Pronote addresses and forces https', () => {
  const url = normalizePronoteUrl('demo.index-education.net/pronote/eleve.html?x=1#top');
  assert.equal(url.protocol, 'https:');
  assert.equal(url.hostname, 'demo.index-education.net');
  assert.equal(url.pathname, '/pronote/eleve.html');
  assert.equal(url.search, '');
  assert.equal(url.hash, '');

  const withPort = normalizePronoteUrl('https://E212079H.index-education.net:443/pronote/eleve.html');
  assert.equal(withPort.hostname, 'e212079h.index-education.net');
});

test('normalizePronoteUrl rejects unsafe or malformed URLs', () => {
  for (const bad of [
    'http://demo.index-education.net/pronote/',
    'https://localhost/pronote/',
    'https://app.localhost/pronote/',
    'https://printer.local/pronote/',
    'https://intranet.internal/pronote/',
    'https://user:pass@demo.index-education.net/pronote/',
    'https://demo.index-education.net:8443/pronote/',
    'ftp://demo.index-education.net/pronote/',
    'javascript:alert(1)',
    '',
    42,
    'https://' + 'a'.repeat(600) + '.net/',
  ]) {
    assert.throws(() => normalizePronoteUrl(bad), (error) => error instanceof ApiError && error.status === 400, String(bad));
  }
});

test('safeFetch refuses loopback targets (SSRF)', async () => {
  await assert.rejects(() => safeFetch('https://127.0.0.1/pronote/'), (error) => error.code === 'bad_url');
  await assert.rejects(() => safeFetch('https://localhost/pronote/'), (error) => error.code === 'bad_url');
});

test('stripHtml removes scripts, tags and decodes entities', () => {
  const html = '<p>Bonjour&nbsp;<b>Fanny</b>,</p><script>alert(1)</script><p>DS &laquo; maths &raquo; &#224; 8h &amp; plus</p>';
  const text = stripHtml(html);
  assert.equal(text.includes('<'), false);
  assert.equal(text.includes('alert'), false);
  assert.equal(text.includes('Bonjour'), true);
  assert.equal(text.includes('« maths »'), true);
  assert.equal(text.includes('à 8h & plus'), true);
  assert.equal(stripHtml(null), '');
});

test('rate limiter blocks after max hits and recovers', () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 2 });
  assert.equal(limiter('1.2.3.4').allowed, true);
  assert.equal(limiter('1.2.3.4').allowed, true);
  const blocked = limiter('1.2.3.4');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSeconds > 0, true);
  assert.equal(limiter('5.6.7.8').allowed, true);
});

test('withTimeout resolves and rejects correctly', async () => {
  assert.equal(await withTimeout(Promise.resolve('ok'), 50, () => new Error('late')), 'ok');
  await assert.rejects(
    () => withTimeout(new Promise(() => {}), 10, () => new ApiError(504, 'timeout', 'Trop lent.')),
    (error) => error.status === 504,
  );
});

test('sessions are hashed, expire on logout and never expose the token', () => {
  cleanupSessions();
  const token = createSession({ dataset: { secret: 'data' }, meta: {} });
  assert.equal(typeof token, 'string');
  assert.equal(token.length >= 40, true);
  assert.equal(sessionCount(), 1);
  const entry = getSession(token);
  assert.equal(entry.dataset.secret, 'data');
  assert.equal(getSession('x'.repeat(50)), null);
  destroySession(token);
  assert.equal(getSession(token), null);
});

test('session cookies use HttpOnly, SameSite=Strict and Secure when https', () => {
  const secure = sessionCookie('abc', { secure: true });
  assert.match(secure, /HttpOnly/);
  assert.match(secure, /SameSite=Strict/);
  assert.match(secure, /Secure/);
  assert.doesNotMatch(sessionCookie('abc', { secure: false }), /Secure/);
});

test('parseCookies keeps first duplicate and ignores malformed pairs', () => {
  const cookies = parseCookies('cap_sid=first; other=1; cap_sid=second; broken; empty=');
  assert.equal(cookies.cap_sid, 'first');
  assert.equal(cookies.other, '1');
  assert.equal(cookies.broken, undefined);
  assert.equal(cookies.empty, '');
});

test('validateCredentials validates shape without exposing values', () => {
  assert.deepEqual(validateCredentials({ username: ' eleve ', password: 'secret' }), {
    username: 'eleve',
    password: 'secret',
  });
  assert.throws(() => validateCredentials({ username: '', password: 'x' }), (error) => error.code === 'bad_credentials_input');
  assert.throws(() => validateCredentials({ username: 'a', password: '' }), (error) => error.code === 'bad_credentials_input');
  assert.throws(() => validateCredentials({ username: 12, password: 'x' }), (error) => error.code === 'bad_credentials_input');
  assert.throws(() => validateCredentials({ username: 'a'.repeat(121), password: 'x' }), (error) => error.code === 'bad_credentials_input');
});

test('validateQrPayload checks Pronote QR structure and 4-digit PIN', () => {
  const valid = validateQrPayload({
    qr: { url: 'https://demo.index-education.net/pronote/mobile.eleve.html', jeton: 'abc', login: 'demonstration' },
    pin: '1234',
  });
  assert.equal(valid.pin, '1234');
  assert.throws(() => validateQrPayload({ qr: { url: 'x' }, pin: '1234' }), (error) => error.code === 'bad_qr');
  assert.throws(
    () => validateQrPayload({ qr: { url: 'https://x.test/', jeton: 'a', login: 'b' }, pin: '12' }),
    (error) => error.code === 'bad_pin',
  );
  assert.throws(() => validateQrPayload({ qr: null, pin: '1234' }), (error) => error.code === 'bad_qr');
});

test('mapLoginError maps Pronote errors to generic client messages', () => {
  const bad = mapLoginError({ name: 'BadCredentialsError' });
  assert.equal(bad.status, 401);
  assert.equal(bad.code, 'bad_credentials');
  assert.equal(/password|mot de passe :/i.test(bad.message), false);

  const security = mapLoginError({ name: 'SecurityError' });
  assert.equal(security.status, 409);
  assert.equal(security.code, 'security_required');

  const unknown = mapLoginError(new Error('secret-password-inside-error'));
  assert.equal(unknown.status, 502);
  assert.equal(unknown.message.includes('secret-password-inside-error'), false);
});

test('triageMessage flags schedule changes as important and routine mail as low', () => {
  const urgent = triageMessage({
    subject: 'DS de maths avancé à 8h',
    body: 'Le contrôle de mathématiques est déplacé jeudi à 8h en salle 204.',
    unread: true,
  });
  assert.equal(urgent.category, 'important');
  assert.equal(urgent.reason.length > 0, true);
  assert.equal(urgent.action, 'Marquer comme traité');

  const routine = triageMessage({
    subject: 'Newsletter du club lecture',
    body: 'Retrouvez nos coups de cœur du mois à la bibliothèque.',
    unread: true,
  });
  assert.equal(routine.category, 'low');

  const info = triageMessage({
    subject: 'Sortie pédagogique',
    body: 'Pensez à rapporter votre autorisation signée avant mardi.',
    unread: true,
  });
  assert.equal(info.category, 'important');

  const mine = triageMessage({
    subject: 'Re: autorisation',
    body: 'C’est envoyé.',
    byMe: true,
  });
  assert.equal(mine.category, 'low');
});

test('Paris time helpers convert winter and summer dates', () => {
  const winter = parisParts(new Date('2026-01-15T11:30:00Z'));
  assert.equal(winter.hour, 12);
  const summer = parisParts(new Date('2026-07-15T10:30:00Z'));
  assert.equal(summer.hour, 12);
  const utc = parisZonedToUtc(2026, 12, 21, 8, 0);
  assert.equal(utc.toISOString(), '2026-12-21T07:00:00.000Z');
});
