import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../index.js';

const app = createApp();
let server;
let baseUrl;

async function startServer() {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
}

async function stopServer() {
  await new Promise((resolve) => server.close(resolve));
}

async function post(path, body, headers = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  let json = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }
  return { response, json };
}

test.before(startServer);
test.after(stopServer);

test('security headers are set on every response', async () => {
  const response = await fetch(`${baseUrl}/api/session`);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.match(response.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(response.headers.get('x-powered-by'), null);
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('unauthenticated session returns 401 without data', async () => {
  const response = await fetch(`${baseUrl}/api/session`);
  assert.equal(response.status, 401);
  const json = await response.json();
  assert.deepEqual(json, { ok: false, code: 'unauthenticated', message: 'Session absente ou expirée.' });
});

test('cross-origin POST requests are refused', async () => {
  const { response, json } = await post(
    '/api/verify',
    { url: 'https://demo.index-education.net/pronote/eleve.html' },
    { Origin: 'https://evil.example' },
  );
  assert.equal(response.status, 403);
  assert.equal(json.code, 'forbidden_origin');

  const fetchSite = await post(
    '/api/logout',
    {},
    { 'Sec-Fetch-Site': 'cross-site' },
  );
  assert.equal(fetchSite.response.status, 403);
});

test('private and invalid URLs are rejected before any network access', async () => {
  for (const url of ['https://127.0.0.1/pronote/', 'https://localhost/pronote/', 'http://demo.index-education.net/pronote/', 'ftp://x/']) {
    const { response, json } = await post('/api/verify', { url });
    assert.equal(response.status, 400, url);
    assert.equal(json.ok, false);
    assert.equal(json.code, 'bad_url');
  }
});

test('malformed JSON and oversized bodies return clean errors', async () => {
  const badJson = await fetch(`${baseUrl}/api/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad',
  });
  assert.equal(badJson.status, 400);
  assert.equal((await badJson.json()).code, 'bad_json');

  const big = await fetch(`${baseUrl}/api/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'x'.repeat(70_000) }),
  });
  assert.equal(big.status, 413);
  assert.equal((await big.json()).code, 'too_large');
});

test('login validates inputs and rejects private URLs', async () => {
  const missing = await post('/api/login', { url: 'https://demo.index-education.net/pronote/eleve.html', username: '', password: '' });
  assert.equal(missing.response.status, 400);
  assert.equal(missing.json.code, 'bad_credentials_input');

  const privateUrl = await post('/api/login', {
    url: 'https://10.0.0.1/pronote/',
    username: 'demonstration',
    password: 'pronotevs',
  });
  assert.equal(privateUrl.response.status, 400);
  assert.equal(privateUrl.json.code, 'bad_url');
});

test('QR login validates payload and PIN without contacting Pronote', async () => {
  const badPin = await post('/api/login/qr', {
    url: 'https://demo.index-education.net/pronote/eleve.html',
    qr: { url: 'https://demo.index-education.net/pronote/mobile.eleve.html', jeton: 'a', login: 'demonstration' },
    pin: '12',
  });
  assert.equal(badPin.response.status, 400);
  assert.equal(badPin.json.code, 'bad_pin');

  const badQr = await post('/api/login/qr', {
    url: 'https://demo.index-education.net/pronote/eleve.html',
    qr: { url: 'javascript:alert(1)', jeton: 'a', login: 'demonstration' },
    pin: '1234',
  });
  assert.equal(badQr.response.status, 400);
  assert.equal(badQr.json.code, 'bad_url');
});

test('unknown API routes return JSON 404', async () => {
  const response = await fetch(`${baseUrl}/api/does-not-exist`);
  assert.equal(response.status, 404);
  const json = await response.json();
  assert.equal(json.code, 'not_found');
});

test('server includes nosniff on static responses and does not expose server files', async () => {
  const response = await fetch(`${baseUrl}/..%2f..%2fpackage.json`);
  assert.equal([200, 404].includes(response.status), true);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  const text = await response.text();
  assert.equal(text.includes('pawnote'), false);
});

// Live test against the official Pronote demo server (skipped when offline).
const LIVE = process.env.CAP_SKIP_LIVE !== '1';
const DEMO_URL = 'https://demo.index-education.net/pronote/eleve.html';

test('live: verify, login, session and logout on Pronote demo server', { skip: !LIVE, timeout: 90_000 }, async () => {
  const verify = await post('/api/verify', { url: DEMO_URL, academie: 'Académie de Lille' });
  assert.equal(verify.response.status, 200);
  assert.equal(verify.json.ok, true);
  assert.equal(verify.json.school, 'SITE DE DEMONSTRATION');
  assert.match(verify.json.version, /^\d{4}\.\d+\.\d+$/);
  const ids = verify.json.checks.map((check) => check.id);
  assert.deepEqual(ids, ['pronote', 'api', 'export', 'login']);

  const wrong = await post('/api/login', { url: DEMO_URL, username: 'demonstration', password: 'definitely-wrong-password' });
  assert.equal(wrong.response.status, 401);
  assert.equal(wrong.json.code, 'bad_credentials');
  assert.equal(wrong.response.headers.get('set-cookie'), null);

  const login = await post('/api/login', { url: DEMO_URL, username: 'demonstration', password: 'pronotevs' });
  assert.equal(login.response.status, 200, JSON.stringify(login.json));
  assert.equal(login.json.ok, true);
  assert.equal(login.json.data.profile.firstName, 'Fanny');
  assert.equal(login.json.data.profile.lycee, 'SITE DE DEMONSTRATION');
  assert.equal(Array.isArray(login.json.data.schedule), true);
  assert.equal(login.json.data.schedule.length > 0, true);

  const setCookie = login.response.headers.get('set-cookie');
  assert.match(setCookie, /cap_sid=/);
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Strict/);
  const cookie = setCookie.split(';')[0];

  const session = await fetch(`${baseUrl}/api/session`, { headers: { Cookie: cookie } });
  assert.equal(session.status, 200);
  const sessionJson = await session.json();
  assert.equal(sessionJson.connected, true);
  assert.equal(sessionJson.meta.url, DEMO_URL);
  assert.equal(sessionJson.meta.method, 'credentials');

  const html = await fetch(`${baseUrl}/`, { headers: { Cookie: cookie } });
  assert.equal(html.status, 200);
  assert.match(await html.text(), /<div id="root">/);

  const logout = await fetch(`${baseUrl}/api/logout`, { method: 'POST', headers: { Cookie: cookie } });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get('set-cookie'), /cap_sid=;/);

  const after = await fetch(`${baseUrl}/api/session`, { headers: { Cookie: cookie } });
  assert.equal(after.status, 401);
});

test('live: QR login with a fake payload returns a clean error', { skip: !LIVE, timeout: 60_000 }, async () => {
  const result = await post('/api/login/qr', {
    url: DEMO_URL,
    qr: { url: 'https://demo.index-education.net/pronote/mobile.eleve.html', jeton: 'fake-jeton', login: 'demonstration' },
    pin: '0000',
  });
  assert.equal(result.response.status >= 400 && result.response.status < 500 || result.response.status === 502, true);
  assert.equal(result.json.ok, false);
  assert.equal(result.response.headers.get('set-cookie'), null);
});
