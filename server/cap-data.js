import {
  translateToWeekNumber,
  timetableFromWeek,
  resourcesFromWeek,
  assignmentsFromWeek,
  discussions,
  discussionMessages,
  news,
} from '@blockshub/pawnote-lts';
import { ApiError, stripHtml, withTimeout } from './security.js';

const DAY_MS = 86_400_000;
const TIME_ZONE = 'Europe/Paris';

const PALETTE = [
  { color: '#FF8A5B', soft: '#FFF0E8', ink: '#9A3F16' },
  { color: '#8B7CF6', soft: '#F0EDFF', ink: '#5544C4' },
  { color: '#2FB59A', soft: '#E7F8F4', ink: '#14705F' },
  { color: '#E9AE3B', soft: '#FFF6DC', ink: '#805B08' },
  { color: '#4C9FE8', soft: '#EAF4FE', ink: '#1C67A6' },
  { color: '#E26D9B', soft: '#FDECF3', ink: '#A13263' },
  { color: '#62B96B', soft: '#ECF8EE', ink: '#2D7437' },
];

const AVATAR_TONES = [
  { bg: '#FFE4D8', fg: '#9A3F16' },
  { bg: '#EFEAFF', fg: '#5544C4' },
  { bg: '#E7F8F4', fg: '#14705F' },
  { bg: '#FFF2CC', fg: '#805B08' },
  { bg: '#EAF4FE', fg: '#1C67A6' },
  { bg: '#FDECF3', fg: '#A13263' },
  { bg: '#ECF8EE', fg: '#2D7437' },
  { bg: '#17352B', fg: '#D7FF63' },
];

const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const DAY_KEYS = ['lun', 'mar', 'mer', 'jeu', 'ven'];
const MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const SUBJECT_NAMES = {
  FRANCAIS: 'Français',
  'FRANÇAIS': 'Français',
  MATHEMATIQUES: 'Mathématiques',
  'MATHÉMATIQUES': 'Mathématiques',
  'HISTOIRE-GEOGRAPHIE': 'Histoire-Géo',
  'HISTOIRE-GÉOGRAPHIE': 'Histoire-Géo',
  'PHYSIQUE-CHIMIE': 'Physique-Chimie',
  'SCIENCES DE LA VIE ET DE LA TERRE': 'SVT',
  SVT: 'SVT',
  'ANGLAIS LV1': 'Anglais',
  'ANGLAIS LV2': 'Anglais',
  'ANGLAIS LVA': 'Anglais',
  'ANGLAIS LVB': 'Anglais',
  ANGLAIS: 'Anglais',
  'ESPAGNOL LV1': 'Espagnol',
  'ESPAGNOL LV2': 'Espagnol',
  'ESPAGNOL LVA': 'Espagnol',
  'ESPAGNOL LVB': 'Espagnol',
  ESPAGNOL: 'Espagnol',
  'ALLEMAND LV1': 'Allemand',
  'ALLEMAND LV2': 'Allemand',
  ALLEMAND: 'Allemand',
  'ITALIEN LV1': 'Italien',
  'ITALIEN LV2': 'Italien',
  'ITALIEN LVA': 'Italien',
  'ITALIEN LVB': 'Italien',
  PHILOSOPHIE: 'Philosophie',
  SES: 'SES',
  'SCIENCES ECONOMIQUES ET SOCIALES': 'SES',
  'SCIENCES ÉCONOMIQUES ET SOCIALES': 'SES',
  'ENSEIGNEMENT SCIENTIFIQUE': 'Enseign. scient.',
  'NUMERIQUE ET SCIENCES INFORMATIQUES': 'NSI',
  'NUMÉRIQUE ET SCIENCES INFORMATIQUES': 'NSI',
  NSI: 'NSI',
  EPS: 'EPS',
  'EDUCATION PHYSIQUE ET SPORTIVE': 'EPS',
  'ÉDUCATION PHYSIQUE ET SPORTIVE': 'EPS',
  'ARTS PLASTIQUES': 'Arts plastiques',
  MUSIQUE: 'Musique',
  THEATRE: 'Théâtre',
  'THÉÂTRE': 'Théâtre',
  EMC: 'EMC',
  'ENSEIGNEMENT MORAL ET CIVIQUE': 'EMC',
  ORIENTATION: 'Orientation',
  'ACC. PERSONNALISE': 'Accompagnement',
  'ACCOMPAGNEMENT PERSONNALISE': 'Accompagnement',
  'ACCOMPAGNEMENT PERSONNALISÉ': 'Accompagnement',
  'VIE DE CLASSE': 'Vie de classe',
};

const SHORT_NAMES = {
  Mathématiques: 'Maths',
  'Histoire-Géo': 'Hist.-Géo',
  'Physique-Chimie': 'Physique',
  Philosophie: 'Philo',
  Français: 'Français',
  'Enseign. scient.': 'Enseign. sci.',
  'Arts plastiques': 'Arts',
  Accompagnement: 'Accompagn.',
  'Vie de classe': 'Vie classe',
};

const pad2 = (value) => String(value).padStart(2, '0');
const capitalize = (value) => (value ? value.charAt(0).toUpperCase() + value.slice(1) : '');

function slugify(value) {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function hashString(value) {
  let hash = 0;
  const text = String(value ?? '');
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function parisParts(date) {
  const formatter = new Intl.DateTimeFormat('fr-FR', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  });
  const parts = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour === 24 ? 0 : parts.hour,
    minute: parts.minute,
  };
}

export function parisTime(date) {
  const parts = parisParts(date);
  return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

export function parisZonedToUtc(year, month, day, hour, minute) {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const parts = parisParts(new Date(guess));
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  const offset = asUtc - guess;
  return new Date(guess - offset);
}

export function triageMessage({ subject = '', body = '', unread = false, byMe = false }) {
  const text = `${subject}\n${body}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const importantRules = [
    {
      re: /\b(devoir surveille|ds|controle|evaluation|interrogation|interro|oral blanc)\b/,
      score: 4,
      reason: 'Une évaluation est annoncée : cela change tes priorités de révision.',
    },
    {
      re: /\b(a rendre|rendre|date limite|avant le|pour le|au plus tard|deposer|depot|remettre)\b/,
      score: 3,
      reason: 'Un travail ou un document est attendu avec une échéance.',
    },
    {
      re: /\b(autorisation|signer|signature|repondre|reponse|confirmer|confirmation|obligatoire|convocation|inscription|inscrire|reserver|paiement|regler)\b/,
      score: 3,
      reason: 'Une action ou une réponse est attendue de ta part.',
    },
    {
      re: /\b(annule|annulee|reporte|reportee|deplace|deplacee|changement|exceptionnel|urgent|urgence|important)\b/,
      score: 3,
      reason: 'Changement ou information urgente à prendre en compte.',
    },
    {
      re: /\b(absence|retard|punition|colle|retenue|infirmerie)\b/,
      score: 2,
      reason: 'Un événement de vie scolaire à vérifier.',
    },
  ];

  const lowRules = [
    /\b(newsletter|sondage|concours|club|exposition|nouveautes|lettre d.?information|bons usages|bonnes pratiques|rappel general|menu|menus|cantine|restauration)\b/,
    /\b(information generale|informations generales|a tous les eleves|pour information|sans reponse|ne pas repondre)\b/,
  ];

  let score = 0;
  let bestReason = '';
  let bestScore = 0;
  for (const rule of importantRules) {
    if (rule.re.test(text)) {
      score += rule.score;
      if (rule.score > bestScore) {
        bestScore = rule.score;
        bestReason = rule.reason;
      }
    }
  }
  for (const rule of lowRules) {
    if (rule.test(text)) score -= 2;
  }
  if (unread) score += 1;
  // A message I sent needs no action: keep it out of the important piles.
  if (byMe) score -= 6;

  let category;
  if (score >= 3) category = 'important';
  else if (score >= 0) category = 'read';
  else category = 'low';

  let reason;
  if (category === 'important') reason = bestReason || 'Ce message change ton planning ou demande une action.';
  else if (category === 'read') reason = 'Utile à connaître, mais rien à faire dans l’immédiat.';
  else reason = 'Information générale sans échéance. Tu peux passer à autre chose.';

  return { category, reason, action: category === 'important' ? 'Marquer comme traité' : null };
}

function displaySubjectName(rawName) {
  const raw = String(rawName || '').replace(/\s+/g, ' ').trim();
  if (!raw) return 'Cours';
  const upper = raw.toUpperCase();
  if (SUBJECT_NAMES[upper]) return SUBJECT_NAMES[upper];
  const hasLower = /[a-zà-ÿ]/.test(raw);
  if (hasLower) return raw;
  return raw
    .toLowerCase()
    .split(' ')
    .map((word) => {
      if (/^(lv[abc]?\d?|[ivx]+|\d+)$/i.test(word)) return word.toUpperCase();
      return capitalize(word);
    })
    .join(' ');
}

function shortSubjectName(name) {
  if (SHORT_NAMES[name]) return SHORT_NAMES[name];
  if (name.length <= 11) return name;
  const firstWord = name.split(' ')[0].replace(/-/g, ' ');
  return firstWord.length <= 11 ? firstWord : `${firstWord.slice(0, 9)}…`;
}

function genericBring(subjectName, short) {
  const normalized = subjectName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/\b(eps|sport|escalade|natation|danse|athletisme|musculation)\b/.test(normalized)) {
    return ['tenue de sport', 'chaussures de sport'];
  }
  const lower = subjectName.toLowerCase();
  if (/^[aeiouyhàâäéèêëîïôöùûü]/.test(lower)) return [`cahier d’${lower}`, 'trousse'];
  return [`cahier de ${lower}`, 'trousse'];
}

function shortChapter(description, fallback) {
  const clean = String(description || '').replace(/\s+/g, ' ').trim();
  if (!clean) return fallback;
  return clean.length > 48 ? `${clean.slice(0, 46).trim()}…` : clean;
}

function initialsFromName(name) {
  const words = String(name || '')
    .replace(/[^\p{L}\s.-]/gu, ' ')
    .split(/[\s.-]+/)
    .filter(Boolean);
  if (!words.length) return 'EL';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function roleFromKind(kind) {
  switch (kind) {
    case 3:
      return 'Professeur';
    case 4:
      return 'Élève';
    case 5:
      return 'Parent';
    case 6:
      return 'Vie scolaire';
    default:
      return 'Pronote';
  }
}

function parseProfile(user) {
  const resource = user?.resources?.[0] ?? {};
  const rawName = String(user?.name || resource.name || 'Élève').replace(/\s+/g, ' ').trim();
  const stripped = rawName.replace(/^(PARENT|PARENTS|ELEVE|ÉLÈVE|RESPONSABLE|M\.|MME|MR|MONSIEUR|MADAME)\s+/i, '').trim() || rawName;
  const words = stripped.split(' ').filter(Boolean);
  const mixedWord = words.find((word) => /[a-zà-ÿ]/.test(word) && /^[A-ZÀ-Ý]/.test(word));
  const firstRaw = mixedWord || (words.length > 1 ? words[words.length - 1] : words[0]) || 'Élève';
  const firstName = capitalize(firstRaw.toLowerCase());

  let fullName = stripped;
  if (mixedWord && words.length > 1) {
    const others = words.filter((word) => word !== mixedWord).map((word) => capitalize(word.toLowerCase()));
    fullName = `${firstName} ${others.join(' ')}`.trim();
  }

  const className = String(resource.className || '').trim();
  const establishmentName = String(resource.establishmentName || '').trim();

  return {
    firstName,
    fullName,
    initials: initialsFromName(fullName || firstName),
    classe: className || 'Élève',
    lycee: establishmentName || 'Établissement',
  };
}

function formatMessageTime(date, now) {
  const target = parisParts(date);
  const todayUtc = Date.UTC(now.year, now.month - 1, now.day);
  const targetUtc = Date.UTC(target.year, target.month - 1, target.day);
  const dayDiff = Math.round((todayUtc - targetUtc) / DAY_MS);
  const time = `${pad2(target.hour)}:${pad2(target.minute)}`;
  if (dayDiff === 0) return `Aujourd’hui · ${time}`;
  if (dayDiff === 1) return `Hier · ${time}`;
  const weekday = new Date(targetUtc).getUTCDay();
  if (dayDiff > 1 && dayDiff <= 6) return `${DAY_NAMES[(weekday + 6) % 7]} · ${time}`;
  const month = MONTHS[target.month - 1];
  if (target.year !== now.year) return `${target.day} ${month} ${target.year} · ${time}`;
  return `${DAY_NAMES[(weekday + 6) % 7]} ${target.day} ${month} · ${time}`;
}

function detectKind(text) {
  const value = String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/\binterro|interrogation|oral\b/.test(value)) return 'Interro';
  if (/\bds\b|devoir surveille|controle|evaluation/.test(value)) return 'DS';
  if (/\bdm\b|devoir maison|redaction|dissertation/.test(value)) return 'DM';
  if (/\bfiche|reviser|revisions|relire|apprendre|lecon\b/.test(value)) return 'Fiche';
  return 'Exercices';
}

const KIND_MINUTES = { DS: 40, DM: 30, Interro: 20, Exercices: 25, Fiche: 20 };
const KIND_ADVICE = {
  DS: 'Relis d’abord ta fiche méthode, puis refais un exercice sans regarder la correction.',
  DM: 'Commence par un plan court, puis rédige au propre.',
  Interro: 'Relis la leçon 10 minutes chaque soir et interroge-toi à voix haute.',
  Exercices: 'Fais les exercices dans l’ordre, puis vérifie avec la correction.',
  Fiche: 'Fais une fiche recto avec les idées clés, puis relis-la le lendemain.',
};

function sortMessagesForDisplay(messages) {
  const order = { important: 0, read: 1, low: 2 };
  return [...messages].sort((a, b) => {
    if (order[a.category] !== order[b.category]) return order[a.category] - order[b.category];
    return new Date(b.timestamp) - new Date(a.timestamp);
  });
}

/**
 * Turn the raw Pronote session into the dataset used by the Cap interface.
 */
export async function buildCapData(session, { academie, url, now = new Date() }) {
  const nowParts = parisParts(now);
  const todayUtcMs = Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day);
  const jsDay = new Date(todayUtcMs).getUTCDay();
  const weekdayIndex = jsDay >= 1 && jsDay <= 5 ? jsDay - 1 : -1;
  const offsetToMonday = jsDay === 0 ? 1 : jsDay === 6 ? 2 : 1 - jsDay;
  const mondayUtcMs = todayUtcMs + offsetToMonday * DAY_MS;

  const firstMonday = session.instance?.firstMonday instanceof Date ? session.instance.firstMonday : new Date(mondayUtcMs);
  const weekNumber = translateToWeekNumber(new Date(mondayUtcMs), firstMonday);

  const [ttResult, resourcesResult, homeworkResult, discussionsResult, newsResult] = await Promise.allSettled([
    withTimeout(timetableFromWeek(session, weekNumber), 20_000, () => new ApiError(504, 'timeout', 'Pronote met trop de temps à répondre.')),
    withTimeout(resourcesFromWeek(session, weekNumber), 20_000, () => new Error('timeout')),
    withTimeout(assignmentsFromWeek(session, weekNumber, weekNumber + 1), 20_000, () => new Error('timeout')),
    withTimeout(discussions(session), 20_000, () => new Error('timeout')),
    withTimeout(news(session), 20_000, () => new Error('timeout')),
  ]);

  if (ttResult.status !== 'fulfilled') {
    const reason = ttResult.reason;
    if (reason instanceof ApiError) throw reason;
    throw new ApiError(502, 'pronote_unavailable', 'Impossible de lire ton emploi du temps Pronote.');
  }

  const timetable = ttResult.value;
  const resources = resourcesResult.status === 'fulfilled' ? resourcesResult.value ?? [] : [];
  const assignments = homeworkResult.status === 'fulfilled' ? homeworkResult.value ?? [] : [];
  const discussionsData = discussionsResult.status === 'fulfilled' ? discussionsResult.value : null;
  const newsData = newsResult.status === 'fulfilled' ? newsResult.value : null;

  const lessonContent = new Map();
  for (const resource of resources) {
    const first = resource?.contents?.[0];
    if (!first) continue;
    const text = stripHtml(first.title || '') || stripHtml(first.description || '');
    if (text) lessonContent.set(resource.id, text.slice(0, 140));
  }

  // Subjects registry (keyed slugs, with palette).
  const subjectByPronoteId = new Map();
  const subjects = {};
  let paletteIndex = 0;

  const ensureSubject = (pronoteSubject, fallbackName) => {
    const pronoteId = pronoteSubject?.id ?? null;
    if (pronoteId && subjectByPronoteId.has(pronoteId)) return subjectByPronoteId.get(pronoteId);
    const name = displaySubjectName(pronoteSubject?.name || fallbackName);
    let baseKey = slugify(name) || 'cours';
    let key = baseKey;
    let suffix = 2;
    while (subjects[key]) {
      key = `${baseKey}-${suffix}`;
      suffix += 1;
    }
    const palette = PALETTE[paletteIndex % PALETTE.length];
    paletteIndex += 1;
    subjects[key] = {
      name,
      short: shortSubjectName(name),
      ...palette,
    };
    if (pronoteId) subjectByPronoteId.set(pronoteId, key);
    return key;
  };

  // Timetable → schedule (Monday to Friday of the displayed week).
  const schedule = [];
  const classes = Array.isArray(timetable?.classes) ? timetable.classes : [];
  for (const item of classes) {
    if (item?.is !== 'lesson') continue;
    if (item.canceled) continue;
    if (!(item.startDate instanceof Date) || !(item.endDate instanceof Date)) continue;
    if (Number.isNaN(item.startDate.getTime()) || Number.isNaN(item.endDate.getTime())) continue;

    const startParts = parisParts(item.startDate);
    const endParts = parisParts(item.endDate);
    const startUtc = Date.UTC(startParts.year, startParts.month - 1, startParts.day);
    const endUtc = Date.UTC(endParts.year, endParts.month - 1, endParts.day);
    const dayDiff = Math.round((startUtc - mondayUtcMs) / DAY_MS);
    if (dayDiff < 0 || dayDiff > 4) continue;

    const subjectKey = ensureSubject(item.subject, 'Cours');
    const subject = subjects[subjectKey];
    const rooms = (item.classrooms ?? []).filter(Boolean);
    const teachers = (item.teacherNames ?? []).filter(Boolean);
    const groups = (item.groupNames ?? []).filter(Boolean);
    const start = `${pad2(startParts.hour)}:${pad2(startParts.minute)}`;
    const end = `${pad2(endParts.hour)}:${pad2(endParts.minute)}`;

    let lesson = item.lessonResourceID ? lessonContent.get(item.lessonResourceID) : '';
    if (!lesson) lesson = subject.name;

    schedule.push({
      id: String(item.id || `c-${schedule.length}`),
      day: dayDiff,
      start,
      end,
      subject: subjectKey,
      title: item.test ? `${subject.name} · Évaluation` : subject.name,
      kind: item.test ? 'DS' : undefined,
      teacher: teachers.join(', ') || 'Professeur',
      room: rooms.join(', ') || groups.join(', ') || 'Salle à confirmer',
      lesson,
      bring: genericBring(subject.name, subject.short),
    });
  }
  schedule.sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));

  // Homework → tasks.
  const tasks = [];
  for (const item of assignments) {
    if (!item) continue;
    const subjectKey = ensureSubject(item.subject, 'Devoir');
    const subject = subjects[subjectKey];
    const description = stripHtml(item.description || '');
    const themes = (item.themes ?? []).map((theme) => theme?.name).filter(Boolean);
    const kind = detectKind(`${description} ${themes.join(' ')}`);
    const rawDeadline = item.deadline instanceof Date ? item.deadline : new Date(item.deadline);
    const deadline = Number.isNaN(rawDeadline.getTime()) ? new Date(now.getTime() + 7 * DAY_MS) : rawDeadline;
    const deadlineParts = parisParts(deadline);
    const dueDate = deadlineParts.hour < 8
      ? parisZonedToUtc(deadlineParts.year, deadlineParts.month, deadlineParts.day, 8, 0)
      : deadline;
    const minutes = Number(item.length) > 0 ? Math.min(Math.round(Number(item.length)), 180) : KIND_MINUTES[kind];

    tasks.push({
      id: `hw-${item.id ?? tasks.length}`,
      subject: subjectKey,
      title: `${kind} · ${subject.name}`,
      chapter: themes.join(' · ') || shortChapter(description, subject.name),
      detail: description || `Travail à faire en ${subject.name}.`,
      due: dueDate.toISOString(),
      minutes,
      kind,
      done: Boolean(item.done),
      advice: KIND_ADVICE[kind],
    });
  }

  // Messagerie + actualités → triaged messages.
  const messages = [];
  const seenDiscussions = new Set();
  const discussionList = [];
  if (discussionsData) {
    const pushDiscussion = (item) => {
      if (!item || typeof item !== 'object') return;
      const key = item.participantsMessageID || `${item.subject}|${item.date}`;
      if (seenDiscussions.has(key)) return;
      seenDiscussions.add(key);
      discussionList.push(item);
    };
    for (const item of discussionsData.items ?? []) pushDiscussion(item);
    for (const folder of discussionsData.folders ?? []) {
      for (const item of folder?.items ?? []) pushDiscussion(item);
    }
  }
  discussionList.sort((a, b) => new Date(b.date) - new Date(a.date));

  const discussionMessagesResults = await Promise.all(
    discussionList.slice(0, 12).map(async (item) => {
      try {
        const data = await withTimeout(discussionMessages(session, item), 12_000, () => new Error('timeout'));
        return { item, data };
      } catch {
        return null;
      }
    }),
  );

  for (const entry of discussionMessagesResults) {
    if (!entry) continue;
    const { item, data } = entry;
    const rawMessages = [...(data?.sents ?? [])].sort(
      (a, b) => new Date(a.creationDate) - new Date(b.creationDate),
    );
    const parsed = rawMessages
      .map((message) => ({
        author: message.author,
        content: stripHtml(message.content || ''),
        date: message.creationDate instanceof Date ? message.creationDate : new Date(message.creationDate),
      }))
      .filter((message) => message.content);
    if (!parsed.length) continue;

    const body = parsed.map((message) => message.content).join('\n\n').slice(0, 6000);
    const last = parsed[parsed.length - 1];
    const lastOtherAuthor = [...parsed].reverse().find((message) => message.author)?.author;
    const sender = lastOtherAuthor?.name || item.creator || item.recipientName || 'Messagerie';
    const byMe = !last.author;
    const unread = Number(item.numberOfMessagesUnread) > 0;
    const timestamp = last.date instanceof Date && !Number.isNaN(last.date.getTime()) ? last.date : new Date(item.date);
    const subjectText = String(item.subject || '').trim() || 'Message sans objet';
    const triage = triageMessage({ subject: subjectText, body, unread, byMe });
    const tone = AVATAR_TONES[hashString(sender) % AVATAR_TONES.length];
    const firstLine = body.split('\n').find((line) => line.trim()) || body;

    messages.push({
      id: `disc-${hashString(item.participantsMessageID || `${subjectText}|${item.date}`)}`,
      sender,
      role: roleFromKind(lastOtherAuthor?.kind),
      initials: initialsFromName(sender),
      avatarBg: tone.bg,
      avatarFg: tone.fg,
      subject: subjectText,
      preview: firstLine.length > 120 ? `${firstLine.slice(0, 117)}…` : firstLine,
      body,
      time: formatMessageTime(timestamp, nowParts),
      timestamp: timestamp.toISOString(),
      ...triage,
      unread,
      handled: false,
      opened: !unread,
    });
  }

  if (newsData?.items) {
    newsData.items.slice(0, 8).forEach((item, index) => {
      try {
        const subjectText = String(item.title || '').trim() || (item.is === 'survey' ? 'Sondage' : 'Information');
        let body = '';
        if (item.is === 'information') {
          body = stripHtml(item.content || item.question?.title || item.question?.content || '');
        } else if (item.is === 'survey') {
          body = stripHtml((item.questions ?? []).map((question) => question?.title || question?.fullTitle || question?.content || '').filter(Boolean).join('\n'));
          if (body) body += '\n\n(Sondage à remplir dans Pronote.)';
        }
        if (!body) return;
        const sender = String(item.author || '').trim() || 'Établissement';
        const timestamp = item.creationDate instanceof Date ? item.creationDate : new Date(item.creationDate || item.startDate || now);
        const unread = !item.read;
        const triage = triageMessage({ subject: subjectText, body, unread, byMe: false });
        const tone = AVATAR_TONES[hashString(sender) % AVATAR_TONES.length];
        const firstLine = body.split('\n').find((line) => line.trim()) || body;
        messages.push({
          id: `news-${item.id ?? index}`,
          sender,
          role: item.is === 'survey' ? 'Sondage' : 'Information',
          initials: initialsFromName(sender),
          avatarBg: tone.bg,
          avatarFg: tone.fg,
          subject: subjectText,
          preview: firstLine.length > 120 ? `${firstLine.slice(0, 117)}…` : firstLine,
          body,
          time: formatMessageTime(timestamp, nowParts),
          timestamp: timestamp.toISOString(),
          ...triage,
          unread,
          handled: false,
          opened: !unread,
        });
      } catch {
        // Some institutions disable or restrict news: skip silently.
      }
    });
  }

  // Calendar and greeting data.
  const days = DAY_KEYS.map((key, index) => {
    const date = new Date(mondayUtcMs + index * DAY_MS);
    return {
      index,
      key,
      short: DAY_NAMES[index].slice(0, 3),
      name: DAY_NAMES[index],
      date: `${date.getUTCDate() === 1 ? '1er' : date.getUTCDate()} ${MONTHS_SHORT[date.getUTCMonth()]}`,
      isToday: weekdayIndex === index,
    };
  });
  const dayOffsets = DAY_KEYS.map((_, index) => Math.round((mondayUtcMs + index * DAY_MS - todayUtcMs) / DAY_MS));

  const mondayDate = new Date(mondayUtcMs);
  const todayWeekday = DAY_NAMES[(jsDay + 6) % 7];
  const shortDateLabel = capitalize(`${todayWeekday} ${nowParts.day} ${MONTHS[nowParts.month - 1]}`);

  const profile = {
    ...parseProfile(session.user),
    academie: String(academie || '').trim() || 'Académie de Lille',
  };

  const nowData = {
    iso: now.toISOString(),
    dayIndex: weekdayIndex,
    minutes: nowParts.hour * 60 + nowParts.minute,
    timeLabel: `${pad2(nowParts.hour)}:${pad2(nowParts.minute)}`,
    dateLabel: `${shortDateLabel} ${nowParts.year}`,
    shortDateLabel,
    weekLabel: `Semaine du ${mondayDate.getUTCDate()} ${MONTHS[mondayDate.getUTCMonth()]}`,
  };

  return {
    profile,
    now: nowData,
    days,
    dayOffsets,
    todayIndex: weekdayIndex,
    subjects,
    schedule,
    tasks,
    messages: sortMessagesForDisplay(messages),
    meta: {
      academie: profile.academie,
      url,
      weekNumber,
    },
  };
}
