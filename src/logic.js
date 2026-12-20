import {
  BRING,
  DAYS,
  DAY_OFFSETS,
  DEMO_NOW,
  MESSAGES,
  MESSAGE_CATEGORIES,
  PROFILE,
  SCHEDULE,
  SUBJECTS,
  TASKS,
  TODAY_INDEX,
  TRAVEL_MODES,
} from './data';

const pad2 = (value) => String(value).padStart(2, '0');

export function toMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function formatTime(minutes) {
  const safe = ((minutes % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(safe / 60))}:${pad2(safe % 60)}`;
}

export function formatTimeFr(minutes) {
  return formatTime(minutes).replace(':', 'h');
}

export function formatDuration(minutes) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${pad2(rest)}` : `${hours} h`;
}

export function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function slugify(value) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function getDayCourses(dayIndex, schedule = SCHEDULE) {
  return schedule
    .filter((course) => course.day === dayIndex)
    .sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
}

export function getFirstCourse(dayIndex, schedule = SCHEDULE) {
  return getDayCourses(dayIndex, schedule)[0] ?? null;
}

export function getTravelMinutes(settings) {
  return TRAVEL_MODES[settings.mode]?.minutes ?? TRAVEL_MODES.bike.minutes;
}

export function getDeparture(dayIndex, settings, schedule = SCHEDULE) {
  const courses = getDayCourses(dayIndex, schedule);
  if (!courses.length) return null;

  const first = courses[0];
  const travelMinutes = getTravelMinutes(settings);
  const bufferMinutes = Number(settings.bufferMinutes) || 0;
  const firstStart = toMinutes(first.start);
  const departureMinutes = firstStart - travelMinutes - bufferMinutes;

  return {
    dayIndex,
    first,
    firstStart,
    departureMinutes,
    departureLabel: formatTimeFr(departureMinutes),
    arrivalLabel: formatTimeFr(departureMinutes + travelMinutes),
    travelMinutes,
    bufferMinutes,
    countdown: departureMinutes + (DAY_OFFSETS[dayIndex] ?? 0) * 1440 - DEMO_NOW.minutes,
    endLabel: formatTimeFr(toMinutes(courses[courses.length - 1].end)),
  };
}

export function formatCountdown(info) {
  if (!info) return '';
  if (info.countdown > 0) return `Il te reste ${formatDuration(info.countdown)} avant de partir.`;
  if (info.countdown === 0) return 'C’est le moment de partir.';
  return `Tu as ${formatDuration(Math.abs(info.countdown))} de retard.`;
}

export function getWeekStats(schedule = SCHEDULE, settings) {
  const totalMinutes = schedule.reduce(
    (total, course) => total + (toMinutes(course.end) - toMinutes(course.start)),
    0,
  );
  const departures = DAYS.map((day) => getDeparture(day.index, settings, schedule)).filter(Boolean);
  const earliest = departures.length
    ? departures.reduce((best, current) => (current.departureMinutes < best.departureMinutes ? current : best))
    : null;

  return {
    totalHours: Math.round(totalMinutes / 60),
    courseCount: schedule.length,
    dayCount: departures.length,
    departures,
    earliest,
  };
}

export function getDayBag(dayIndex, schedule = SCHEDULE) {
  const seen = new Set();
  const groups = [];

  for (const course of getDayCourses(dayIndex, schedule)) {
    const subject = SUBJECTS[course.subject];
    const rawItems = course.bring ?? BRING[course.subject] ?? [];
    const items = [];

    for (const raw of rawItems) {
      const key = slugify(raw);
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ id: key, label: capitalize(raw), raw });
    }

    if (items.length) {
      groups.push({
        subject: course.subject,
        name: subject.name,
        short: subject.short,
        color: subject.color,
        soft: subject.soft,
        ink: subject.ink,
        items,
      });
    }
  }

  return groups;
}

export function getBagProgress(groups, bagChecked) {
  const items = groups.flatMap((group) => group.items);
  const checked = items.filter((item) => bagChecked[item.id]).length;
  return { total: items.length, checked, remaining: items.length - checked };
}

export function getCourseBring(course) {
  return (course.bring ?? BRING[course.subject] ?? []).map((item) => ({
    id: slugify(item),
    label: capitalize(item),
  }));
}

const KIND_BOOST = { DS: 12, DM: 7, Interro: 9, Exercices: 4, Fiche: 2 };

export function scoreTask(task) {
  const now = new Date(DEMO_NOW.iso);
  const due = new Date(task.due);
  const hoursLeft = Math.max(0, (due.getTime() - now.getTime()) / 3_600_000);
  const boost = KIND_BOOST[task.kind] ?? 3;
  const score = 100 - Math.min(hoursLeft, 180) * 0.45 + boost + Math.min(task.minutes ?? 25, 60) * 0.08;
  const urgency = hoursLeft <= 36 ? 'urgent' : hoursLeft <= 84 ? 'soon' : 'calm';
  return { hoursLeft, score, urgency };
}

export const URGENCY = {
  urgent: { label: 'Urgent', tone: 'urgent' },
  soon: { label: 'Bientôt', tone: 'soon' },
  calm: { label: 'Tranquille', tone: 'calm' },
};

export function sortTasks(tasks) {
  return [...tasks].sort((a, b) => {
    if (a.done !== b.done) return Number(a.done) - Number(b.done);
    return scoreTask(b).score - scoreTask(a).score;
  });
}

export function getPendingTasks(tasks) {
  return sortTasks(tasks).filter((task) => !task.done);
}

export function getDoneTasks(tasks) {
  return sortTasks(tasks).filter((task) => task.done);
}

const PARIS_TZ = 'Europe/Paris';

function parisDateParts(date) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: PARIS_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const parts = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = part.value;
  }
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

/** Build an ISO date from a Paris wall-clock date and time (school timezone). */
export function parisWallTimeToIso(dateStr, timeStr) {
  const [year, month, day] = String(dateStr).split('-').map(Number);
  const [hour, minute] = String(timeStr).split(':').map(Number);
  if (!year || !month || !day || Number.isNaN(hour) || Number.isNaN(minute)) return new Date().toISOString();
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const parts = parisDateParts(new Date(guess));
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  const offset = asUtc - guess;
  return new Date(guess - offset).toISOString();
}

export function formatDue(iso) {
  const due = new Date(iso);
  if (Number.isNaN(due.getTime())) return 'Sans date';
  const now = new Date(DEMO_NOW.iso);
  const target = parisDateParts(due);
  const today = parisDateParts(now);
  const dayDiff = Math.round(
    (Date.UTC(target.year, target.month - 1, target.day) - Date.UTC(today.year, today.month - 1, today.day)) / 86_400_000,
  );
  const time = formatTimeFr(target.hour * 60 + target.minute);
  const weekdays = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

  if (dayDiff < 0) return 'Échéance passée';
  if (dayDiff === 0) return `Aujourd’hui · ${time}`;
  if (dayDiff === 1) return `Demain · ${time}`;
  if (dayDiff === 2) return `Après-demain · ${time}`;
  if (dayDiff <= 6) {
    const weekday = weekdays[new Date(Date.UTC(target.year, target.month - 1, target.day)).getUTCDay()];
    return `${weekday} · ${time}`;
  }

  const shortDate = new Intl.DateTimeFormat('fr-FR', {
    timeZone: PARIS_TZ,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
    .format(due)
    .replace(/\./g, '');
  return `${capitalize(shortDate)} · ${time}`;
}

export function buildEveningPlan(tasks) {
  const pending = getPendingTasks(tasks).slice(0, 3);
  let cursor = 17 * 60 + 30;

  return pending.map((task) => {
    const duration = Math.min(Math.max(task.minutes ?? 25, 10), 40);
    const start = cursor;
    const end = start + duration;
    cursor = end + 10;
    return {
      task,
      duration,
      start,
      end,
      startLabel: formatTimeFr(start),
      endLabel: formatTimeFr(end),
    };
  });
}

export function getTaskMatchesCalendar(tasks) {
  const pending = getPendingTasks(tasks);
  return {
    top: pending[0] ?? null,
    totalMinutes: Math.min(pending.reduce((total, task) => total + (task.minutes ?? 25), 0), 75),
  };
}

export function getMessageStats(messages = MESSAGES) {
  const counts = { important: 0, read: 0, low: 0 };
  let openImportant = 0;

  for (const message of messages) {
    counts[message.category] += 1;
    if (message.category === 'important' && !message.handled) openImportant += 1;
  }

  return {
    total: messages.length,
    ...counts,
    openImportant,
    label: `${counts.important} important${counts.important > 1 ? 's' : ''}, ${counts.read} à lire, ${counts.low} sans importance`,
  };
}

export function sortMessages(messages = MESSAGES) {
  const order = { important: 0, read: 1, low: 2 };
  return [...messages].sort((a, b) => {
    if (order[a.category] !== order[b.category]) return order[a.category] - order[b.category];
    return new Date(b.timestamp) - new Date(a.timestamp);
  });
}

/* -------------------------------------------------------------------------- */
/*                              Assistant « Cap »                             */
/* -------------------------------------------------------------------------- */

const normalize = (value) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const SUBJECT_ALIASES = {
  mathematiques: ['maths', 'math', 'maths expertes', 'specialite maths'],
  francais: ['francais'],
  'histoire-geo': ['histoire', 'geo', 'hg', 'histoire-geo'],
  'physique-chimie': ['physique', 'chimie', 'pc'],
  philosophie: ['philo'],
  ses: ['ses', 'economie', 'eco', 'sciences economiques'],
  eps: ['eps', 'sport'],
  svt: ['svt', 'biologie'],
  anglais: ['anglais', 'english'],
  espagnol: ['espagnol'],
  allemand: ['allemand'],
  italien: ['italien'],
};

function findDayIndexByName(question) {
  for (let index = 0; index < DAYS.length; index += 1) {
    const word = normalize(DAYS[index].name);
    if (word && new RegExp(`\\b${word}\\b`).test(question)) return index;
  }
  return null;
}

/**
 * Resolve the school day a question is about.
 * Returns { index, label }; index is -1 when there is no course that day.
 */
function resolveDay(question) {
  const explicit = findDayIndexByName(question);
  if (explicit !== null) return { index: explicit, label: DAYS[explicit].name };

  let targetOffset = null;
  if (/\bapres-demain\b/.test(question)) targetOffset = 2;
  else if (/\bdemain\b/.test(question)) targetOffset = 1;

  if (targetOffset !== null) {
    const index = DAY_OFFSETS.findIndex((offset) => offset === targetOffset);
    if (index !== -1) return { index, label: targetOffset === 1 ? 'Demain' : 'Après-demain' };
    return { index: -1, label: targetOffset === 1 ? 'Demain' : 'Après-demain' };
  }

  if (TODAY_INDEX >= 0) return { index: TODAY_INDEX, label: 'Aujourd’hui' };
  return { index: -1, label: 'Aujourd’hui' };
}

function findSubject(question) {
  for (const [key, subject] of Object.entries(SUBJECTS)) {
    const names = [subject.name, subject.short, ...(SUBJECT_ALIASES[key] ?? [])];
    for (const name of names) {
      const normalized = normalize(String(name || '')).trim();
      if (normalized.length < 3) continue;
      const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}`).test(question)) return key;
    }
  }
  return null;
}

function departureReply(question, { settings }) {
  const wantsWeek = /semaine|chaque jour|tous les jours/.test(question);

  if (wantsWeek) {
    const lines = DAYS.map((day) => {
      const info = getDeparture(day.index, settings);
      if (!info) return null;
      const firstTime = formatTimeFr(toMinutes(info.first.start));
      return `• ${day.name} : ${info.departureLabel} pour ${info.first.title} à ${firstTime}.`;
    }).filter(Boolean);
    if (!lines.length) return 'Tu n’as pas cours cette semaine.';
    const travel = TRAVEL_MODES[settings.mode];
    return `Voici tes départs de la semaine :\n\n${lines.join('\n')}\n\nTrajet ${travel.label.toLowerCase()} (${travel.minutes} min) + ${settings.bufferMinutes} min de marge.`;
  }

  const day = resolveDay(question);
  if (day.index < 0) return `${day.label}, tu n’as pas cours.`;
  const info = getDeparture(day.index, settings);
  if (!info) return `${day.label}, tu n’as pas cours.`;

  const travel = TRAVEL_MODES[settings.mode];
  const firstTime = formatTimeFr(toMinutes(info.first.start));
  const extra = DAY_OFFSETS[day.index] === 0 ? '' : `\n\n${formatCountdown(info)}`;

  return `${day.label}, pars à ${info.departureLabel}.\n\n• Premier cours : ${info.first.title} à ${firstTime}, ${info.first.room}.\n• Trajet ${travel.label.toLowerCase()} : ${travel.minutes} min.\n• Marge de sécurité : ${settings.bufferMinutes} min.\n• Arrivée estimée : ${info.arrivalLabel}.${extra}`;
}

function softenItem(label) {
  return label.replace(/^([A-ZÉÈ])(?=[a-zà-ÿ])/, (letter) => letter.toLowerCase());
}

function bagReply(question, { schedule }) {
  const day = resolveDay(question);
  if (day.index < 0) return `${day.label}, tu n’as pas cours. Pas besoin de sac.`;
  const groups = getDayBag(day.index, schedule);
  if (!groups.length) return `${day.label}, tu n’as pas cours. Pas besoin de sac.`;
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  const dayLabel = day.label === 'Aujourd’hui' ? 'aujourd’hui' : day.label.toLowerCase();
  const lines = groups.map(
    (group) => `• ${group.short} : ${group.items.map((item) => softenItem(item.label)).join(', ')}.`,
  );
  return `Pour ${dayLabel}, voici ce qu’il faut dans ton sac :\n\n${lines.join('\n')}\n\n${total} affaires au total. Coche-les dans « Aujourd’hui » au fur et à mesure.`;
}

function messagesReply({ messages }) {
  const stats = getMessageStats(messages);
  const openImportant = messages.filter((message) => message.category === 'important' && !message.handled);
  const lowCount = messages.filter((message) => message.category === 'low').length;
  const readCount = messages.filter((message) => message.category === 'read').length;

  if (!openImportant.length) {
    return `Aucun message important en attente.\n\nIl reste ${readCount} message${readCount > 1 ? 's' : ''} à lire et ${lowCount} message${lowCount > 1 ? 's' : ''} sans importance. Tu peux souffler.`;
  }

  const lines = openImportant.map((message, index) => {
    const category = MESSAGE_CATEGORIES[message.category];
    return `${index + 1}. ${message.sender} — ${message.subject} (${category.label.toLowerCase()}).\n${message.reason}`;
  });

  return `${openImportant.length} message${openImportant.length > 1 ? 's demandent' : ' demande'} une action :\n\n${lines.join('\n\n')}\n\nÀ lire plus tard : ${readCount} message${readCount > 1 ? 's' : ''} sans urgence. J’ai aussi rangé ${lowCount} message${lowCount > 1 ? 's' : ''} dans « Peu important ».`;
}

function eveningPlanReply({ tasks }) {
  const plan = buildEveningPlan(tasks);
  if (!plan.length) return 'Tout est fait pour cette semaine. Tu peux fermer les cahiers ce soir.';

  const total = plan.reduce((sum, slot) => sum + slot.duration, 0);
  const lines = plan.map(
    (slot, index) =>
      `• ${slot.startLabel}–${slot.endLabel} · ${slot.task.title} — ${slot.task.chapter} (${slot.duration} min, priorité ${index + 1}).`,
  );
  const last = plan[plan.length - 1];
  return `Ce soir, voici ton plan : ${total} min de travail en ${plan.length} bloc${plan.length > 1 ? 's' : ''}.\n\n${lines.join('\n')}\n\nCommence par le plus urgent et coupe ton téléphone pendant chaque bloc. Dernier bloc terminé à ${last.endLabel}.`;
}

function revisionReply(question, { tasks }) {
  const subject = findSubject(question);
  const pending = getPendingTasks(tasks);

  if (!pending.length) return 'Tout est fait pour cette semaine. Rien à réviser ce soir.';
  if (/ce soir|ce midi|aujourd|maintenant|plan/.test(question) && !subject) {
    return eveningPlanReply({ tasks });
  }

  if (subject) {
    const matching = pending.filter((task) => task.subject === subject);
    if (!matching.length) return `Rien de prévu en ${SUBJECTS[subject].name} pour le moment. Tout est à jour de ce côté-là.`;
    const task = matching[0];
    const rank = pending.findIndex((item) => item.id === task.id) + 1;
    const heading = task.chapter && task.chapter !== task.detail ? `${task.title} — ${task.chapter}.` : `${task.title}.`;
    return `${heading}\n\n• À faire : ${task.detail}\n• Échéance : ${formatDue(task.due)}\n• Durée conseillée : ${task.minutes} min\n• Priorité n°${rank} de ta liste\n\nMon conseil : ${task.advice}`;
  }

  const top = pending.slice(0, 3);
  const lines = top.map((task, index) => {
    const label = task.chapter && task.chapter !== task.detail ? `${task.title} — ${task.chapter}` : task.title;
    return `${index + 1}. ${label} (${formatDue(task.due)}, ${task.minutes} min).`;
  });
  return `Voici ce qu’il faut réviser, dans l’ordre :\n\n${lines.join('\n')}\n\n${pending[0].advice}`;
}

function planningReply(question, { schedule, settings }) {
  const day = resolveDay(question);
  if (day.index < 0) return `${day.label}, tu n’as pas cours.`;
  const courses = getDayCourses(day.index, schedule);
  if (!courses.length) return `${day.label}, tu n’as pas cours.`;
  const info = getDeparture(day.index, settings);
  const lines = courses.map(
    (course) => `• ${formatTimeFr(toMinutes(course.start))}–${formatTimeFr(toMinutes(course.end))} · ${course.title} — ${course.room}`,
  );
  const ds = courses.find((course) => course.kind === 'DS');
  return `${day.label}, tu as ${courses.length} cours :\n\n${lines.join('\n')}\n\nFin des cours à ${info.endLabel}. Pars à ${info.departureLabel} pour le premier cours.${ds ? `\n\nPoint de vigilance : ${ds.title} à ${formatTimeFr(toMinutes(ds.start))}.` : ''}`;
}

export function getAssistantReply(question, context) {
  const { settings, tasks, messages, schedule } = context;
  const q = normalize(question);

  if (/heure est-il|quelle heure il est|il est quelle heure/.test(q)) {
    const todayInfo = TODAY_INDEX >= 0 ? getDeparture(TODAY_INDEX, settings, schedule) : null;
    return `Il est ${DEMO_NOW.timeLabel.replace(':', 'h')}.${todayInfo ? `\n\nTu pars à ${todayInfo.departureLabel}.` : '\n\nTu n’as pas cours aujourd’hui.'}`;
  }

  if (/merci|cool|parfait|super/.test(q) && q.length < 40) {
    return 'Avec plaisir. Je garde un œil sur ton planning.';
  }

  if (/message|mail|notification|important/.test(q)) {
    return messagesReply({ messages });
  }

  if (/sac|cahier|affaire|prendre|materiel|blouse|trousse|checklist/.test(q)) {
    return bagReply(q, { schedule });
  }

  if (/partir|depart|trajet|bus|velo|voiture|a pied|route/.test(q)) {
    return departureReply(q, { settings });
  }

  if (/revis|devoir|dm|ds|interro|controle|priorite|planning de revision|plan de revision|ce soir|par ou commencer/.test(q) || findSubject(q)) {
    return revisionReply(q, { tasks });
  }

  if (/journee|cours|emploi du temps|planning|programme|aujourd|demain/.test(q)) {
    return planningReply(q, { settings, schedule });
  }

  if (/bonjour|salut|coucou|hello|bonsoir/.test(q)) {
    const pending = getPendingTasks(tasks);
    const openImportant = getMessageStats(messages).openImportant;
    return `Bonjour ${PROFILE.firstName} ! Aujourd’hui, tu as ${pending.length} devoirs à faire et ${openImportant} message${openImportant > 1 ? 's' : ''} important${openImportant > 1 ? 's' : ''}.\n\nJe peux t’aider à préparer ton sac, calculer ton heure de départ ou organiser ta soirée.`;
  }

  const pending = getPendingTasks(tasks);
  const top = pending[0];
  const todayInfo = TODAY_INDEX >= 0 ? getDeparture(TODAY_INDEX, settings, schedule) : null;
  if (todayInfo) {
    return `Je peux t’aider à organiser ta journée. En résumé : tu pars à ${todayInfo.departureLabel}${top ? `, et ta priorité est ${top.title} (${top.minutes} min)` : ''}.\n\nDemande-moi par exemple : « Qu’est-ce que je révise ce soir ? », « À quelle heure je pars demain ? » ou « Quels messages sont importants ? »`;
  }
  return `Je peux t’aider à organiser ta journée. Tu n’as pas cours aujourd’hui.${top ? ` Ta priorité est ${top.title} (${top.minutes} min).` : ''}\n\nDemande-moi par exemple : « Qu’est-ce que je révise ce soir ? », « À quelle heure je pars demain ? » ou « Quels messages sont importants ? »`;
}

export function makeAddedTask({ title, subject, chapter, detail, dueDate, dueTime, minutes, kind }) {
  return {
    id: `custom-${Date.now()}`,
    subject,
    title: title.trim(),
    chapter: chapter.trim() || SUBJECTS[subject].name,
    detail: detail.trim() || 'Devoir ajouté à la main.',
    due: parisWallTimeToIso(dueDate, dueTime),
    minutes: Number(minutes) || 25,
    kind,
    done: false,
    custom: true,
    advice: `Commence par un bloc de ${Number(minutes) || 25} min. Fais un exercice, puis vérifie sans regarder le corrigé.`,
  };
}

export { TASKS, MESSAGES };
