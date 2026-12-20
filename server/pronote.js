import crypto from 'node:crypto';
import {
  AccountKind,
  BadCredentialsError,
  SecurityError,
  AccountDisabledError,
  AccessDeniedError,
  RateLimitedError,
  SuspendedIPError,
  PageUnavailableError,
  BusyPageError,
  UnreachableError,
  AuthenticateError,
  ServerSideError,
  createSessionHandle,
  loginCredentials,
  loginQrCode,
  instance,
} from '@blockshub/pawnote-lts';
import { ApiError, assertPublicHost, normalizePronoteUrl, safeFetch, withTimeout } from './security.js';
import { buildCapData } from './cap-data.js';

export function mapLoginError(error) {
  if (error instanceof ApiError) return error;
  const name = error?.name || '';
  if (name === 'BadCredentialsError') {
    return new ApiError(401, 'bad_credentials', 'Identifiant ou mot de passe refusé.');
  }
  if (error instanceof SecurityError || name === 'SecurityError') {
    return new ApiError(
      409,
      'security_required',
      'Ton compte Pronote demande une validation supplémentaire (code PIN ou appareil reconnu). Connecte-toi une fois dans ton navigateur, puis utilise la liaison par QR code.',
    );
  }
  if (error instanceof AccountDisabledError || name === 'AccountDisabledError') {
    return new ApiError(403, 'account_disabled', 'Ce compte Pronote est désactivé.');
  }
  if (error instanceof AccessDeniedError || name === 'AccessDeniedError') {
    return new ApiError(403, 'access_denied', 'Cet accès Pronote n’est pas autorisé pour ce compte.');
  }
  if (error instanceof RateLimitedError || name === 'RateLimitedError') {
    return new ApiError(429, 'pronote_rate_limited', 'Pronote limite les tentatives. Réessaie dans quelques minutes.');
  }
  if (error instanceof SuspendedIPError || name === 'SuspendedIPError') {
    return new ApiError(429, 'pronote_suspended', 'Pronote bloque temporairement les connexions depuis cette adresse. Réessaie plus tard.');
  }
  if (
    error instanceof PageUnavailableError ||
    error instanceof BusyPageError ||
    error instanceof UnreachableError ||
    error instanceof AuthenticateError ||
    error instanceof ServerSideError ||
    ['PageUnavailableError', 'BusyPageError', 'UnreachableError', 'AuthenticateError', 'ServerSideError'].includes(name)
  ) {
    return new ApiError(502, 'pronote_unavailable', 'Pronote n’a pas accepté la connexion. Vérifie l’adresse et réessaie.');
  }
  if (name === 'SessionExpiredError') {
    return new ApiError(401, 'session_expired', 'La session Pronote a expiré. Reconnecte-toi.');
  }
  return new ApiError(502, 'pronote_error', 'Connexion à Pronote impossible pour le moment.');
}

function validateAcademy(value) {
  if (value === undefined || value === null || value === '') return 'Académie de Lille';
  if (typeof value !== 'string') throw new ApiError(400, 'bad_academy', 'Académie invalide.');
  const trimmed = value.trim();
  if (trimmed.length > 80) throw new ApiError(400, 'bad_academy', 'Académie invalide.');
  return trimmed || 'Académie de Lille';
}

export function validateCredentials({ username, password }) {
  if (typeof username !== 'string' || typeof password !== 'string') {
    throw new ApiError(400, 'bad_credentials_input', 'Renseigne ton identifiant et ton mot de passe.');
  }
  const login = username.trim();
  if (!login || login.length > 120) {
    throw new ApiError(400, 'bad_credentials_input', 'Renseigne un identifiant valide.');
  }
  if (!password || password.length > 256) {
    throw new ApiError(400, 'bad_credentials_input', 'Renseigne ton mot de passe.');
  }
  return { username: login, password };
}

const PLACEHOLDER_SCHOOL = /^[ée]tablissement\s+[àa]\s+renseigner$/i;

export async function verifyPronote({ url, academie }) {
  const normalized = normalizePronoteUrl(url);
  const academy = validateAcademy(academie);
  const normalizedUrl = normalized.toString();

  const probe = await safeFetch(normalized, { maxBytes: 250_000, timeoutMs: 9000 });
  const serverHeader = String(probe.headers.get('server') || '');
  const directPronote =
    probe.status >= 200 && probe.status < 400 && (/pronote/i.test(serverHeader) || /pronote|index-education/i.test(probe.body));
  // Some schools send the web page to their ENT login (CAS/SAML). The Pronote
  // mobile endpoints still answer on the original address, and `instance` can
  // read them. This is how Cap detects a Pronote protected by an ENT.
  const redirectedTo = probe.chain.length > 1 ? new URL(probe.url).host : '';

  let info = null;
  if (directPronote || redirectedTo) {
    try {
      info = await withTimeout(
        instance(directPronote ? probe.url : normalizedUrl),
        12_000,
        () => new ApiError(504, 'timeout', 'Pronote met trop de temps à répondre.'),
      );
    } catch (error) {
      if (error instanceof ApiError) throw error;
    }
  }
  if (!info) {
    if (directPronote) {
      throw new ApiError(422, 'pronote_unreadable', 'Pronote répond, mais Cap n’a pas pu lire ses informations. Vérifie l’adresse.');
    }
    throw new ApiError(422, 'not_pronote', 'Aucun Pronote trouvé à cette adresse.');
  }

  const version = Array.isArray(info.version) ? info.version.join('.') : '';
  const rawSchool = String(info.name || '').trim();
  const school = PLACEHOLDER_SCHOOL.test(rawSchool) ? '' : rawSchool;
  const ent = directPronote ? null : { host: redirectedTo };

  const checks = [
    {
      id: 'pronote',
      status: 'ok',
      label: 'Pronote trouvé',
      detail: version ? `Version ${version}${school ? ` · ${school}` : ''}` : school || 'Instance Pronote accessible.',
    },
  ];

  if (ent) {
    checks.push({
      id: 'ent',
      status: 'info',
      label: 'Accès protégé par l’ENT',
      detail: `Ton Pronote passe par l’ENT ${ent.host}. À l’étape 2, utilise tes identifiants Pronote (pas ton mot de passe ENT). Le QR code fonctionne aussi si ton ENT l’autorise.`,
    });
  }

  checks.push(
    {
      id: 'api',
      status: 'info',
      label: 'API officielle',
      detail:
        'Aucune API publique n’est fournie par Pronote. Cap utilise l’interface interne de Pronote, comme l’application mobile. Ce n’est pas une API officielle reconnue par Index Éducation.',
    },
    {
      id: 'export',
      status: 'info',
      label: 'Export et autorisation',
      detail:
        'Cap ne peut pas vérifier depuis l’extérieur si ton établissement autorise un export ou un accès tiers. Seul ton lycée ou ton collège peut te le confirmer.',
    },
    {
      id: 'login',
      status: 'info',
      label: 'Connexion',
      detail: ent
        ? `Entre tes identifiants Pronote à l’étape 2 (souvent donnés par ton établissement, différents de ceux de l’ENT ${ent.host}). Si ton ENT affiche un QR code, tu peux aussi choisir « QR code ENT ».`
        : 'Avec tes identifiants Pronote si l’accès direct est activé par ton établissement. Si ton établissement passe par l’ENT (EduConnect), utilise la liaison par QR code.',
    },
  );

  return {
    ok: true,
    academie: academy,
    url: ent ? normalizedUrl : probe.url,
    ent,
    school,
    version,
    checks,
  };
}

async function createConnectedSession(session, { academie, url }) {
  const dataset = await buildCapData(session, { academie, url, now: new Date() });
  return { pawnoteSession: session, dataset };
}

export async function loginWithCredentials({ url, username, password, academie }) {
  const normalized = normalizePronoteUrl(url);
  const academy = validateAcademy(academie);
  const credentials = validateCredentials({ username, password });
  await assertPublicHost(normalized);

  const session = createSessionHandle();
  const deviceUUID = crypto.randomUUID();

  try {
    await withTimeout(
      loginCredentials(session, {
        url: normalized.toString(),
        username: credentials.username,
        password: credentials.password,
        kind: AccountKind.STUDENT,
        deviceUUID,
      }),
      30_000,
      () => new ApiError(504, 'timeout', 'Pronote met trop de temps à répondre. Réessaie.'),
    );
  } catch (error) {
    throw mapLoginError(error);
  }

  const connected = await createConnectedSession(session, { academie: academy, url: normalized.toString() });
  return {
    ...connected,
    meta: {
      academie: academy,
      url: normalized.toString(),
      method: 'credentials',
      connectedAt: new Date().toISOString(),
    },
  };
}

export function validateQrPayload({ qr, pin }) {
  if (!qr || typeof qr !== 'object') {
    throw new ApiError(400, 'bad_qr', 'QR code illisible. Réessaie avec une capture nette du QR code Pronote.');
  }
  const { url, jeton, login } = qr;
  if (typeof url !== 'string' || typeof jeton !== 'string' || typeof login !== 'string') {
    throw new ApiError(400, 'bad_qr', 'Ce QR code ne vient pas de Pronote.');
  }
  if (!jeton.trim() || !login.trim() || jeton.length > 4000 || login.length > 4000) {
    throw new ApiError(400, 'bad_qr', 'Ce QR code ne vient pas de Pronote.');
  }
  if (typeof pin !== 'string' || !/^\d{4}$/.test(pin)) {
    throw new ApiError(400, 'bad_pin', 'Le code de vérification doit contenir 4 chiffres.');
  }
  return { url, jeton: jeton.trim(), login: login.trim(), pin };
}

export async function loginWithQr({ url, qr, pin, academie }) {
  const academy = validateAcademy(academie);
  const payload = validateQrPayload({ qr, pin });
  const qrUrl = normalizePronoteUrl(payload.url);
  await assertPublicHost(qrUrl);
  const fallbackUrl = url ? normalizePronoteUrl(url).toString() : qrUrl.toString();

  const session = createSessionHandle();
  const deviceUUID = crypto.randomUUID();

  try {
    await withTimeout(
      loginQrCode(session, {
        deviceUUID,
        pin: payload.pin,
        qr: { url: qrUrl.toString(), jeton: payload.jeton, login: payload.login },
      }),
      30_000,
      () => new ApiError(504, 'timeout', 'Pronote met trop de temps à répondre. Réessaie.'),
    );
  } catch (error) {
    throw mapLoginError(error);
  }

  const connected = await createConnectedSession(session, { academie: academy, url: fallbackUrl });
  return {
    ...connected,
    meta: {
      academie: academy,
      url: fallbackUrl,
      method: 'qr',
      connectedAt: new Date().toISOString(),
    },
  };
}
