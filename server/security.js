import dns from 'node:dns/promises';
import net from 'node:net';

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.expose = true;
  }
}

const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa', '.lan'];
const BLOCKED_HOSTS = new Set(['localhost', 'localhost.localdomain', 'ip6-localhost', 'ip6-loopback', 'metadata.google.internal']);

export function isPrivateIp(ip) {
  let address = String(ip || '').trim();
  const zone = address.indexOf('%');
  if (zone !== -1) address = address.slice(0, zone);
  if (!address) return true;

  if (net.isIPv4(address)) {
    const [a, b, c] = address.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 0 && c === 0) return true;
    if (a === 192 && b === 0 && c === 2) return true;
    if (a === 192 && b === 168) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a === 198 && b === 51 && c === 100) return true;
    if (a === 203 && b === 0 && c === 113) return true;
    if (a >= 224) return true;
    return false;
  }

  if (net.isIPv6(address)) {
    const lower = address.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (/^fe[89ab]/.test(lower)) return true;
    if (lower.startsWith('ff')) return true;
    if (lower.startsWith('2001:db8')) return true;
    const mappedDotted = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mappedDotted) return isPrivateIp(mappedDotted[1]);
    const mappedHex = lower.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHex) {
      const high = parseInt(mappedHex[1], 16);
      const low = parseInt(mappedHex[2], 16);
      const v4 = `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
      return isPrivateIp(v4);
    }
    return false;
  }

  return true;
}

export function normalizePronoteUrl(input) {
  if (typeof input !== 'string') {
    throw new ApiError(400, 'bad_url', 'Adresse Pronote invalide.');
  }
  let raw = input.trim();
  if (!raw || raw.length > 500) {
    throw new ApiError(400, 'bad_url', 'Adresse Pronote invalide.');
  }
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `https://${raw}`;

  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new ApiError(400, 'bad_url', 'Adresse Pronote invalide.');
  }
  if (url.protocol !== 'https:') {
    throw new ApiError(400, 'bad_url', 'L’adresse doit commencer par https://.');
  }
  if (url.username || url.password) {
    throw new ApiError(400, 'bad_url', 'N’écris pas d’identifiants dans l’adresse.');
  }
  if (url.port && url.port !== '443') {
    throw new ApiError(400, 'bad_url', 'Seul le port sécurisé 443 est accepté.');
  }

  const host = url.hostname.toLowerCase();
  if (!host || BLOCKED_HOSTS.has(host) || BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    throw new ApiError(400, 'bad_url', 'Cette adresse n’est pas autorisée.');
  }

  url.username = '';
  url.password = '';
  url.hash = '';
  url.search = '';
  if (!url.pathname) url.pathname = '/';
  return url;
}

export async function assertPublicHost(url) {
  const host = url.hostname;
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new ApiError(400, 'bad_url', 'Cette adresse n’est pas autorisée.');
    return;
  }
  let records;
  try {
    records = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new ApiError(422, 'dns_failed', 'Impossible de trouver ce site. Vérifie l’adresse Pronote.');
  }
  if (!records.length || records.some((record) => isPrivateIp(record.address))) {
    throw new ApiError(400, 'bad_url', 'Cette adresse n’est pas autorisée.');
  }
}

/**
 * Fetch a public HTTPS resource with SSRF protections, timeouts and bounded reads.
 */
export async function safeFetch(inputUrl, { maxBytes = 400_000, timeoutMs = 9000, maxRedirects = 4 } = {}) {
  let current = inputUrl instanceof URL ? inputUrl : normalizePronoteUrl(String(inputUrl));
  const chain = [current.toString()];

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    await assertPublicHost(current);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetch(current, {
        redirect: 'manual',
        signal: controller.signal,
        cache: 'no-store',
        headers: {
          accept: 'text/html,application/json;q=0.9,*/*;q=0.1',
          'user-agent': 'Cap/1.0 (lecture Pronote)',
        },
      });
    } catch {
      clearTimeout(timer);
      throw new ApiError(502, 'unreachable', 'Le site ne répond pas. Vérifie l’adresse et réessaie.');
    }

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      clearTimeout(timer);
      try {
        await response.body?.cancel();
      } catch {
        // The body is not needed.
      }
      const location = response.headers.get('location');
      if (!location) throw new ApiError(502, 'bad_redirect', 'Réponse inattendue du site.');
      let next;
      try {
        next = new URL(location, current);
      } catch {
        throw new ApiError(502, 'bad_redirect', 'Réponse inattendue du site.');
      }
      if (next.protocol !== 'https:' || next.port && next.port !== '443' || next.username || next.password) {
        throw new ApiError(502, 'bad_redirect', 'Redirection non sécurisée refusée.');
      }
      next.hash = '';
      current = next;
      chain.push(current.toString());
      continue;
    }

    const chunks = [];
    let total = 0;
    try {
      if (response.body) {
        for await (const chunk of response.body) {
          total += chunk.length;
          if (total > maxBytes) throw new ApiError(502, 'too_large', 'Réponse trop volumineuse.');
          chunks.push(chunk);
        }
      }
    } catch (error) {
      clearTimeout(timer);
      if (error instanceof ApiError) throw error;
      throw new ApiError(502, 'unreachable', 'Lecture du site impossible.');
    }
    clearTimeout(timer);
    return {
      status: response.status,
      headers: response.headers,
      url: current.toString(),
      chain,
      body: Buffer.concat(chunks).toString('utf8'),
    };
  }

  throw new ApiError(502, 'too_many_redirects', 'Trop de redirections.');
}

const NAMED_ENTITIES = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&eacute;': 'é',
  '&egrave;': 'è',
  '&agrave;': 'à',
  '&ccedil;': 'ç',
  '&ocirc;': 'ô',
  '&icirc;': 'î',
  '&ecirc;': 'ê',
  '&laquo;': '«',
  '&raquo;': '»',
  '&rsquo;': '’',
  '&hellip;': '…',
};

/**
 * Convert untrusted HTML (Pronote content) to plain text.
 */
export function stripHtml(value) {
  if (!value) return '';
  let text = String(value);
  text = text.replace(/<\s*(script|style|iframe|object|embed|template)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, ' ');
  text = text.replace(/<\s*br\s*\/?>/gi, '\n');
  text = text.replace(/<\s*\/\s*(p|div|li|tr|h[1-6]|blockquote)\s*>/gi, '\n');
  text = text.replace(/<[^>]*>/g, ' ');
  text = text.replace(/&(nbsp|amp|lt|gt|quot|#39|apos|eacute|egrave|agrave|ccedil|ocirc|icirc|ecirc|laquo|raquo|rsquo|hellip);/gi, (match) => {
    return NAMED_ENTITIES[match.toLowerCase()] ?? NAMED_ENTITIES[match] ?? match;
  });
  text = text.replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
    const code = parseInt(hex, 16);
    return Number.isFinite(code) && code > 31 && code < 0x10000 ? String.fromCodePoint(code) : ' ';
  });
  text = text.replace(/&#(\d+);/g, (_, dec) => {
    const code = Number(dec);
    return Number.isFinite(code) && code > 31 && code < 0x10000 ? String.fromCodePoint(code) : ' ';
  });
  text = text.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/[ \t]{2,}/g, ' ');
  return text
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function withTimeout(promise, ms, onTimeout) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(onTimeout()), ms);
    timer.unref?.();
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function createRateLimiter({ windowMs, max }) {
  const hits = new Map();

  const prune = (now) => {
    for (const [key, entry] of hits) {
      if (now - entry.start >= windowMs) hits.delete(key);
    }
  };

  return function check(key) {
    const now = Date.now();
    if (hits.size > 2000) prune(now);
    let entry = hits.get(key);
    if (!entry || now - entry.start >= windowMs) {
      entry = { start: now, count: 0 };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((entry.start + windowMs - now) / 1000)) };
    }
    return { allowed: true };
  };
}
