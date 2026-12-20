/**
 * Live dataset for Cap.
 * Nothing here is fictional: `applyDataset` replaces these bindings with the
 * data read from the connected Pronote account.
 */

export let DEMO_NOW = {
  iso: new Date().toISOString(),
  dayIndex: -1,
  minutes: 0,
  timeLabel: '00:00',
  dateLabel: '',
  shortDateLabel: '',
  weekLabel: '',
};

export let DAYS = [];
export let DAY_OFFSETS = [0, 1, 2, 3, 4];
export let TODAY_INDEX = -1;

export let PROFILE = {
  firstName: '',
  fullName: '',
  initials: '',
  classe: '',
  lycee: '',
  academie: 'Académie de Lille',
};

export let SUBJECTS = {};
export let SCHEDULE = [];
export let TASKS = [];
export let MESSAGES = [];
export let BRING = {};

export function applyDataset(dataset) {
  const data = dataset ?? {};
  DEMO_NOW = data.now ?? DEMO_NOW;
  DAYS = Array.isArray(data.days) ? data.days : [];
  DAY_OFFSETS = Array.isArray(data.dayOffsets) ? data.dayOffsets : [0, 1, 2, 3, 4];
  TODAY_INDEX = typeof data.todayIndex === 'number' ? data.todayIndex : -1;
  PROFILE = data.profile ?? PROFILE;
  SUBJECTS = data.subjects && typeof data.subjects === 'object' ? data.subjects : {};
  SCHEDULE = Array.isArray(data.schedule) ? data.schedule : [];
  TASKS = Array.isArray(data.tasks) ? data.tasks : [];
  MESSAGES = Array.isArray(data.messages) ? data.messages : [];
  BRING = {};
}

export const MESSAGE_CATEGORIES = {
  important: {
    label: 'Important',
    title: 'À traiter maintenant',
    description: 'Ces messages changent ton planning ou demandent une action.',
    color: '#FF7A59',
  },
  read: {
    label: 'À lire',
    title: 'À lire tranquillement',
    description: 'Utile, mais rien d’urgent.',
    color: '#3696E8',
  },
  low: {
    label: 'Peu important',
    title: 'Sans importance',
    description: 'Cap les a rangés ici pour que tu puisses les ignorer.',
    color: '#A6ADA8',
  },
};

export const DEFAULT_SETTINGS = {
  mode: 'bike',
  bufferMinutes: 8,
  alertImportant: true,
  bagReminder: true,
};

export const TRAVEL_MODES = {
  bike: {
    label: 'À vélo',
    minutes: 14,
    description: 'Le plus rapide. Pense au casque.',
    steps: [
      'Prends ton vélo et mets ton casque.',
      'Roule par la piste cyclable.',
      'Attache ton vélo au rack et entre dans ton établissement.',
    ],
  },
  walk: {
    label: 'À pied',
    minutes: 28,
    description: 'Bon pour la tête, moins pour le réveil.',
    steps: [
      'Sors avec ton sac.',
      'Marche jusqu’à ton établissement.',
      'Entre par l’entrée principale.',
    ],
  },
  bus: {
    label: 'En bus',
    minutes: 22,
    description: 'Un bus toutes les 12 min en moyenne.',
    steps: [
      'Marche jusqu’à ton arrêt de bus.',
      'Prends ton bus habituel.',
      'Descends à l’arrêt le plus proche de ton établissement.',
    ],
  },
  car: {
    label: 'En voiture',
    minutes: 16,
    description: 'Dépose-minute devant l’établissement.',
    steps: [
      'Installe ton sac sur la banquette arrière.',
      'Roule jusqu’à ton établissement.',
      'Descends au dépose-minute, entrée principale.',
    ],
  },
};

export const QUICK_PROMPTS = [
  'Que réviser ce soir ?',
  'Heure de départ demain ?',
  'Que mettre dans mon sac ?',
  'Messages importants ?',
];
