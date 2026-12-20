import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  House,
  Inbox,
  MapPin,
  Plus,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_SETTINGS,
  DEMO_NOW,
  PROFILE,
  SUBJECTS,
  TODAY_INDEX,
  TRAVEL_MODES,
  applyDataset,
} from './data';
import {
  formatDue,
  formatTimeFr,
  getCourseBring,
  getDeparture,
  makeAddedTask,
  sortTasks,
  toMinutes,
} from './logic';
import Modal from './components/Modal.jsx';
import Connect from './views/Connect.jsx';
import Today from './views/Today.jsx';
import Week from './views/Week.jsx';
import Homework from './views/Homework.jsx';
import Messages from './views/Messages.jsx';
import Assistant from './views/Assistant.jsx';
import Settings from './views/Settings.jsx';

const SETTINGS_KEY = 'cap-settings-v1';
const LEGACY_DEMO_KEY = 'cap-demo-v1';

function loadSettings() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const NAV_ITEMS = [
  { id: 'today', label: 'Aujourd’hui', icon: House },
  { id: 'week', label: 'Ma semaine', icon: CalendarDays },
  { id: 'homework', label: 'Devoirs', icon: BookOpen, badgeKey: 'homework' },
  { id: 'messages', label: 'Messages', icon: Inbox, badgeKey: 'messages', tone: 'alert' },
  { id: 'assistant', label: 'Assistant', icon: Sparkles, pill: 'IA' },
  { id: 'settings', label: 'Réglages', icon: SettingsIcon },
];

export default function App() {
  const [settings, setSettings] = useState(() => ({ ...DEFAULT_SETTINGS, ...(loadSettings() ?? {}) }));
  const [booting, setBooting] = useState(true);
  const [connected, setConnected] = useState(false);
  const [account, setAccount] = useState(null);
  const [page, setPage] = useState('today');
  const [tasks, setTasks] = useState([]);
  const [messages, setMessages] = useState([]);
  const [bagChecked, setBagChecked] = useState({});

  const [routeOpen, setRouteOpen] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [addTaskOpen, setAddTaskOpen] = useState(false);
  const [expandedMessageId, setExpandedMessageId] = useState(null);
  const [chatKey, setChatKey] = useState(0);
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);

  useEffect(() => {
    try {
      window.localStorage.removeItem(LEGACY_DEMO_KEY);
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // The app still works when storage is unavailable.
    }
  }, [settings]);

  useEffect(() => {
    if (connected) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [page, connected]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const notify = (text) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2800);
  };

  const hydrate = (payload) => {
    if (!payload?.data) return;
    applyDataset(payload.data);
    setTasks(payload.data.tasks);
    setMessages(payload.data.messages);
    setBagChecked({});
    setExpandedMessageId(null);
    setAccount({ profile: payload.profile, meta: payload.meta });
    setChatKey((key) => key + 1);
    setPage('today');
    setConnected(true);
    setBooting(false);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch('/api/session', { credentials: 'same-origin' });
        if (response.ok) {
          const payload = await response.json();
          if (!cancelled && payload?.ok) {
            hydrate(payload);
            return;
          }
        }
      } catch {
        // No session available.
      }
      if (!cancelled) {
        setConnected(false);
        setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const goTo = (nextPage) => setPage(nextPage);

  const pendingCount = tasks.filter((task) => !task.done).length;
  const openImportantCount = messages.filter(
    (message) => message.category === 'important' && !message.handled,
  ).length;

  const toggleTask = (id) => {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;
    const nextDone = !task.done;
    setTasks((previous) =>
      previous.map((item) => (item.id === id ? { ...item, done: nextDone } : item)),
    );
    notify(
      nextDone
        ? `« ${task.title} » est terminé.`
        : `« ${task.title} » revient dans tes priorités.`,
    );
  };

  const toggleBag = (id) => {
    setBagChecked((previous) => ({ ...previous, [id]: !previous[id] }));
  };

  const addTask = (payload) => {
    const task = makeAddedTask(payload);
    setTasks((previous) => [task, ...previous]);
    setAddTaskOpen(false);
    setPage('homework');
    notify(`« ${task.title} » est ajouté et placé dans tes priorités.`);
  };

  const toggleMessageOpen = (id) => {
    setExpandedMessageId((previous) => (previous === id ? null : id));
    setMessages((previous) =>
      previous.map((message) => (message.id === id ? { ...message, opened: true } : message)),
    );
  };

  const openMessageFromHome = (id) => {
    setExpandedMessageId(id);
    setMessages((previous) =>
      previous.map((message) => (message.id === id ? { ...message, opened: true } : message)),
    );
    setPage('messages');
  };

  const handleMessageAction = (id) => {
    const message = messages.find((item) => item.id === id);
    if (!message) return;
    const nextHandled = !message.handled;
    setMessages((previous) =>
      previous.map((item) =>
        item.id === id ? { ...item, handled: nextHandled, opened: true } : item,
      ),
    );
    setExpandedMessageId(id);
    notify(
      nextHandled
        ? 'Message marqué comme traité.'
        : 'Message remis dans les actions à faire.',
    );
  };

  const logout = async () => {
    try {
      await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // The local state is cleared even if the network fails.
    }
    applyDataset(null);
    setTasks([]);
    setMessages([]);
    setBagChecked({});
    setExpandedMessageId(null);
    setRouteOpen(false);
    setSelectedCourse(null);
    setAddTaskOpen(false);
    setAccount(null);
    setConnected(false);
    setPage('today');
    setChatKey((key) => key + 1);
    setToast('');
  };

  if (booting) {
    return (
      <div className="boot-screen">
        <div className="boot-brand">
          <span className="brand-mark">
            <Sparkles size={22} strokeWidth={2.4} />
          </span>
          <span className="brand-name">
            cap<span>.</span>
          </span>
        </div>
        <p>Chargement de ta session…</p>
      </div>
    );
  }

  if (!connected) {
    return <Connect onConnected={hydrate} />;
  }

  const currentNav = NAV_ITEMS.find((item) => item.id === page) ?? NAV_ITEMS[0];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" type="button" onClick={() => goTo('today')} aria-label="Cap. — Accueil">
          <span className="brand-mark">
            <Sparkles size={20} strokeWidth={2.4} />
          </span>
          <span className="brand-copy">
            <span className="brand-name">
              cap<span>.</span>
            </span>
            <span className="brand-tag">Ton Pronote, en clair.</span>
          </span>
        </button>

        <div className="nav-label">Ton espace</div>
        <nav className="side-nav" aria-label="Navigation principale">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const badgeValue = item.badgeKey === 'homework' ? pendingCount : item.badgeKey === 'messages' ? openImportantCount : 0;
            const isActive = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${isActive ? 'is-active' : ''}`}
                onClick={() => goTo(item.id)}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon className="nav-icon" size={18} strokeWidth={2} />
                <span className="nav-text">{item.label}</span>
                {item.pill && <span className="nav-pill">{item.pill}</span>}
                {badgeValue > 0 && (
                  <span className={`nav-badge ${item.tone === 'alert' ? 'is-alert' : ''}`}>{badgeValue}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="side-note">
          <span className="side-note-icon">
            <Sparkles size={14} />
          </span>
          <p>
            <strong>Cap lit tout.</strong> Toi, tu fais juste ce qui compte.
          </p>
        </div>

        <button type="button" className="profile-card" onClick={() => goTo('settings')}>
          <span className="profile-avatar">{PROFILE.initials}</span>
          <span className="profile-copy">
            <strong>{PROFILE.fullName}</strong>
            <span>
              {PROFILE.classe} · {PROFILE.academie}
            </span>
          </span>
          <ArrowRight size={15} className="profile-arrow" />
        </button>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="mobile-brand">
            <span className="mobile-logo">
              <Sparkles size={14} />
            </span>
            <span>
              <strong>
                cap<span>.</span>
              </strong>
              <small>{DEMO_NOW.shortDateLabel}</small>
            </span>
          </div>

          <div className="crumb">
            <span>{PROFILE.academie}</span>
            <span className="crumb-sep">/</span>
            <span>{PROFILE.lycee}</span>
            <span className="crumb-sep">/</span>
            <strong>{currentNav.label}</strong>
          </div>

          <div className="topbar-right">
            <span className="date-pill">
              <CalendarDays size={14} />
              {DEMO_NOW.shortDateLabel}
            </span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => goTo('messages')}
              aria-label="Ouvrir les messages"
            >
              <Bell size={17} />
              {openImportantCount > 0 && <span className="bell-dot" />}
            </button>
            <button
              type="button"
              className="avatar-btn"
              onClick={() => goTo('settings')}
              aria-label="Ouvrir les réglages"
            >
              {PROFILE.initials}
            </button>
          </div>
        </header>

        <main className="main-inner" key={page}>
          {page === 'today' && (
            <Today
              settings={settings}
              tasks={tasks}
              messages={messages}
              bagChecked={bagChecked}
              onToggleBag={toggleBag}
              onToggleTask={toggleTask}
              onNavigate={goTo}
              onOpenRoute={() => setRouteOpen(true)}
              onOpenCourse={setSelectedCourse}
              onOpenMessage={openMessageFromHome}
            />
          )}
          {page === 'week' && (
            <Week settings={settings} messages={messages} onOpenCourse={setSelectedCourse} />
          )}
          {page === 'homework' && (
            <Homework tasks={tasks} onToggleTask={toggleTask} onOpenAdd={() => setAddTaskOpen(true)} />
          )}
          {page === 'messages' && (
            <Messages
              messages={messages}
              expandedMessageId={expandedMessageId}
              onToggleOpen={toggleMessageOpen}
              onAction={handleMessageAction}
            />
          )}
          {page === 'assistant' && (
            <Assistant
              key={chatKey}
              settings={settings}
              tasks={tasks}
              messages={messages}
              onNavigate={goTo}
            />
          )}
          {page === 'settings' && (
            <Settings settings={settings} onUpdate={setSettings} onLogout={logout} meta={account?.meta} />
          )}
        </main>
      </div>

      {routeOpen && TODAY_INDEX >= 0 && getDeparture(TODAY_INDEX, settings) && (
        <RouteModal
          departure={getDeparture(TODAY_INDEX, settings)}
          settings={settings}
          onClose={() => setRouteOpen(false)}
        />
      )}

      {selectedCourse && (
        <CourseModal
          course={selectedCourse}
          onClose={() => setSelectedCourse(null)}
          onGoHomework={() => {
            setSelectedCourse(null);
            setPage('homework');
          }}
        />
      )}

      {addTaskOpen && <AddTaskModal onClose={() => setAddTaskOpen(false)} onSubmit={addTask} />}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span className="toast-icon">
            <Check size={14} />
          </span>
          {toast}
        </div>
      )}
    </div>
  );
}

function RouteModal({ departure, settings, onClose }) {
  const travel = TRAVEL_MODES[settings.mode];
  return (
    <Modal onClose={onClose} labelledBy="route-title">
      <p className="modal-kicker">
        <MapPin size={14} /> Ton trajet · {travel.label}
      </p>
      <h2 id="route-title">
        Ton départ, <em>en détail.</em>
      </h2>

      <div className="route-hero">
        <div>
          <span>Départ conseillé</span>
          <strong>{departure.departureLabel}</strong>
        </div>
        <div className="route-hero-side">
          <span>Arrivée estimée</span>
          <strong>{departure.arrivalLabel}</strong>
          <small>Cours à {formatTimeFr(departure.firstStart)}</small>
        </div>
      </div>

      <ol className="route-steps">
        {travel.steps.map((step, index) => (
          <li key={step}>
            <span className="route-step-num">{index + 1}</span>
            <p>{step}</p>
          </li>
        ))}
      </ol>

      <div className="modal-tip green">
        <ShieldCheck size={17} />
        <p>
          <strong>{departure.bufferMinutes} min de marge</strong> après ton arrivée. De quoi t’installer sans courir.
          Trajet : {travel.minutes} min.
        </p>
      </div>

      <div className="modal-actions">
        <button type="button" className="btn btn-dark" onClick={onClose}>
          Compris <Check size={15} />
        </button>
      </div>
    </Modal>
  );
}

function CourseModal({ course, onClose, onGoHomework }) {
  const subject = SUBJECTS[course.subject] ?? {
    name: course.title,
    short: course.title,
    color: '#FF8A5B',
    soft: '#FFF0E8',
    ink: '#9A3F16',
  };
  const bring = getCourseBring(course);
  const start = formatTimeFr(toMinutes(course.start));
  const end = formatTimeFr(toMinutes(course.end));

  return (
    <Modal onClose={onClose} labelledBy="course-title">
      <p className="modal-kicker">
        <span className="legend-dot" style={{ background: subject.color }} />
        {start}–{end}
      </p>
      <h2 id="course-title">{course.title}</h2>

      <div className="modal-meta-grid">
        <div>
          <span>Professeur</span>
          <strong>{course.teacher}</strong>
        </div>
        <div>
          <span>Salle</span>
          <strong>{course.room}</strong>
        </div>
      </div>

      <div className="lesson-box" style={{ background: subject.soft, color: subject.ink }}>
        <span className="lesson-label">Au programme</span>
        <strong>{course.lesson}</strong>
      </div>

      <div className="modal-section">
        <h3>À apporter</h3>
        <div className="chip-row">
          {bring.map((item) => (
            <span className="supply-chip" key={item.id}>
              <Check size={12} /> {item.label}
            </span>
          ))}
        </div>
      </div>

      <div className="modal-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Fermer
        </button>
        <button type="button" className="btn btn-dark" onClick={onGoHomework}>
          Voir mes devoirs <ArrowRight size={15} />
        </button>
      </div>
    </Modal>
  );
}

function AddTaskModal({ onClose, onSubmit }) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const defaultDueDate = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const [form, setForm] = useState({
    title: '',
    subject: Object.keys(SUBJECTS)[0] ?? '',
    kind: 'Exercices',
    chapter: '',
    detail: '',
    dueDate: defaultDueDate,
    dueTime: '08:00',
    minutes: 25,
  });

  const update = (field) => (event) => setForm((previous) => ({ ...previous, [field]: event.target.value }));

  const submit = (event) => {
    event.preventDefault();
    if (!form.title.trim() || !form.subject) return;
    onSubmit(form);
  };

  return (
    <Modal onClose={onClose} labelledBy="add-task-title">
      <p className="modal-kicker">
        <Plus size={14} /> Nouveau devoir
      </p>
      <h2 id="add-task-title">
        Ajoute un devoir, <em>Cap s’occupe du reste.</em>
      </h2>
      <p className="modal-lead">
        La priorité et le plan du soir se mettent à jour automatiquement.
      </p>

      <form className="task-form" onSubmit={submit}>
        <label className="form-field form-field-wide">
          <span>Intitulé</span>
          <input
            type="text"
            required
            autoFocus
            placeholder="Ex. : DM de maths n°5"
            value={form.title}
            onChange={update('title')}
          />
        </label>

        <label className="form-field">
          <span>Matière</span>
          <select value={form.subject} onChange={update('subject')}>
            {Object.entries(SUBJECTS).map(([key, subject]) => (
              <option key={key} value={key}>
                {subject.name}
              </option>
            ))}
          </select>
        </label>

        <label className="form-field">
          <span>Type</span>
          <select value={form.kind} onChange={update('kind')}>
            {['DS', 'DM', 'Interro', 'Exercices', 'Fiche'].map((kind) => (
              <option key={kind} value={kind}>
                {kind}
              </option>
            ))}
          </select>
        </label>

        <label className="form-field form-field-wide">
          <span>Chapitre ou notion</span>
          <input
            type="text"
            placeholder="Ex. : Chapitre 5 · Variables aléatoires"
            value={form.chapter}
            onChange={update('chapter')}
          />
        </label>

        <label className="form-field form-field-wide">
          <span>Ce qu’il faut faire</span>
          <input
            type="text"
            placeholder="Ex. : Exercices 2, 3 et 4 page 102"
            value={form.detail}
            onChange={update('detail')}
          />
        </label>

        <div className="form-grid-3">
          <label className="form-field">
            <span>À rendre le</span>
            <input type="date" required min={todayIso} value={form.dueDate} onChange={update('dueDate')} />
          </label>
          <label className="form-field">
            <span>Heure</span>
            <input type="time" required value={form.dueTime} onChange={update('dueTime')} />
          </label>
          <label className="form-field">
            <span>Durée (min)</span>
            <input type="number" min="10" max="120" step="5" value={form.minutes} onChange={update('minutes')} />
          </label>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="btn btn-dark">
            Ajouter à mon planning <ArrowRight size={15} />
          </button>
        </div>
      </form>
    </Modal>
  );
}
