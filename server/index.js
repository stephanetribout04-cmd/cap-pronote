import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import express from 'express';
import {
  ApiError,
  createRateLimiter,
} from './security.js';
import { createCryptoBox } from './crypto-box.js';
import {
  cleanupSessions,
  clearSessionCookie,
  createSession,
  destroySession,
  getSession,
  readSessionToken,
  sessionCookie,
} from './session.js';
import { loginWithCredentials, loginWithQr, verifyPronote } from './pronote.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const INDEX_HTML = path.join(DIST_DIR, 'index.html');

const CSP = [
  "default-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
].join('; ');

const verifyLimiter = createRateLimiter({ windowMs: 60_000, max: 20 });
const loginLimiter = createRateLimiter({ windowMs: 5 * 60_000, max: 12 });
const qrLimiter = createRateLimiter({ windowMs: 5 * 60_000, max: 12 });

function clientKey(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function isSecureRequest(req) {
  return Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
}

function sameOrigin(req, res, next) {
  const origin = req.headers.origin;
  const fetchSite = req.headers['sec-fetch-site'];
  const forbid = () => res.status(403).json({ ok: false, code: 'forbidden_origin', message: 'Requête refusée.' });

  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') return forbid();

  if (origin) {
    let originHost = null;
    try {
      originHost = new URL(origin).host;
    } catch {
      originHost = null;
    }
    if (!originHost) return forbid();

    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    const allowedHosts = [req.headers.host, forwardedHost].filter(Boolean);
    // A reverse proxy can rewrite Host (preview host). Browsers then mark the
    // request Sec-Fetch-Site: same-origin, which a cross-site page cannot forge.
    const hostMatches = allowedHosts.includes(originHost);
    const sameSiteBrowsers = fetchSite === 'same-origin' && /^https?:$/.test(new URL(origin).protocol);
    if (!hostMatches && !sameSiteBrowsers) return forbid();
  }
  return next();
}

function rateLimit(limiter) {
  return (req, res, next) => {
    const result = limiter(clientKey(req));
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      return res.status(429).json({
        ok: false,
        code: 'rate_limited',
        message: 'Trop de tentatives. Patiente un peu avant de réessayer.',
      });
    }
    return next();
  };
}

function sessionPayload(entry) {
  return {
    ok: true,
    connected: true,
    data: entry.dataset,
    profile: entry.dataset.profile,
    meta: {
      ...entry.meta,
      weekNumber: entry.dataset.meta?.weekNumber,
    },
  };
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  const cryptoBox = createCryptoBox();

  const badEncryption = () => new ApiError(400, 'bad_encryption', 'Requête chiffrée illisible. Recharge la page et réessaie.');
  // Sensitive payloads arrive sealed by the browser (see crypto-box.js).
  // Plain JSON stays accepted as a fallback when WebCrypto is unavailable.
  const unlock = (body) => {
    if (body && typeof body === 'object' && Object.hasOwn(body, 'enc')) {
      const keys = Object.keys(body);
      if (keys.length !== 1 || !body.enc || typeof body.enc !== 'object' || Array.isArray(body.enc)) throw badEncryption();
      try {
        return cryptoBox.decrypt(body.enc);
      } catch {
        throw badEncryption();
      }
    }
    return body ?? {};
  };

  // Minimal request log: method, path (without query), status and duration only.
  app.use((req, res, next) => {
    const startedAt = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      console.log(`${req.method} ${req.path} ${res.statusCode} ${durationMs.toFixed(0)}ms`);
    });
    next();
  });

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    next();
  });

  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  app.use('/api', express.json({ limit: '64kb', strict: true }));

  app.get('/api/key', (req, res) => {
    res.json({ ok: true, algorithm: 'RSA-OAEP-256+AES-256-GCM', key: cryptoBox.getPublicKey() });
  });

  app.post('/api/verify', sameOrigin, rateLimit(verifyLimiter), async (req, res, next) => {
    try {
      const { url, academie } = req.body ?? {};
      const report = await verifyPronote({ url, academie });
      res.json(report);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/login', sameOrigin, rateLimit(loginLimiter), async (req, res, next) => {
    try {
      const { url, username, password, academie } = unlock(req.body);
      const result = await loginWithCredentials({ url, username, password, academie });
      const token = createSession({
        pawnoteSession: result.pawnoteSession,
        dataset: result.dataset,
        meta: result.meta,
      });
      res.setHeader('Set-Cookie', sessionCookie(token, { secure: isSecureRequest(req) }));
      res.json(sessionPayload({ dataset: result.dataset, meta: result.meta }));
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/login/qr', sameOrigin, rateLimit(qrLimiter), async (req, res, next) => {
    try {
      const { url, qr, pin, academie } = unlock(req.body);
      const result = await loginWithQr({ url, qr, pin, academie });
      const token = createSession({
        pawnoteSession: result.pawnoteSession,
        dataset: result.dataset,
        meta: result.meta,
      });
      res.setHeader('Set-Cookie', sessionCookie(token, { secure: isSecureRequest(req) }));
      res.json(sessionPayload({ dataset: result.dataset, meta: result.meta }));
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/session', (req, res) => {
    const entry = getSession(readSessionToken(req));
    if (!entry) {
      return res.status(401).json({ ok: false, code: 'unauthenticated', message: 'Session absente ou expirée.' });
    }
    return res.json(sessionPayload(entry));
  });

  app.post('/api/logout', sameOrigin, (req, res) => {
    destroySession(readSessionToken(req));
    res.setHeader('Set-Cookie', clearSessionCookie({ secure: isSecureRequest(req) }));
    res.json({ ok: true });
  });

  app.use('/api', (req, res) => {
    res.status(404).json({ ok: false, code: 'not_found', message: 'Route inconnue.' });
  });

  if (fs.existsSync(INDEX_HTML)) {
    app.use(
      express.static(DIST_DIR, {
        index: false,
        fallthrough: true,
        setHeaders(res, filePath) {
          if (/\/assets\//.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      res.setHeader('Cache-Control', 'no-cache');
      return res.sendFile(INDEX_HTML);
    });
  } else {
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      res
        .status(503)
        .type('text/plain; charset=utf-8')
        .send('Interface non compilée. Lance « npm run build » puis redémarre le serveur.');
    });
  }

  // Error handler: generic responses, no stack traces, no request body in logs.
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);

    if (error?.type === 'entity.too.large') {
      return res.status(413).json({ ok: false, code: 'too_large', message: 'Requête trop volumineuse.' });
    }
    if (error instanceof SyntaxError && 'body' in error) {
      return res.status(400).json({ ok: false, code: 'bad_json', message: 'Requête invalide.' });
    }
    if (error instanceof ApiError) {
      return res.status(error.status).json({ ok: false, code: error.code, message: error.message });
    }
    console.error(`[error] ${req.method} ${req.path} ${error?.name || 'Error'}`);
    return res.status(500).json({ ok: false, code: 'server_error', message: 'Une erreur est survenue. Réessaie.' });
  });

  return app;
}

const cleanupTimer = setInterval(cleanupSessions, 5 * 60_000);
cleanupTimer.unref?.();

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';
  createApp().listen(port, host, () => {
    console.log(`Cap server listening on http://${host}:${port}`);
  });
}
