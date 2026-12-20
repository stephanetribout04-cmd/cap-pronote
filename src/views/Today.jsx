import {
  AlarmClock,
  ArrowRight,
  Backpack,
  Bell,
  Bike,
  Bus,
  CalendarDays,
  Car,
  Check,
  ChevronRight,
  Clock,
  Coffee,
  Footprints,
  MapPin,
  Moon,
  Sparkles,
} from 'lucide-react';
import {
  DAYS,
  DEMO_NOW,
  MESSAGE_CATEGORIES,
  PROFILE,
  SUBJECTS,
  TODAY_INDEX,
  TRAVEL_MODES,
} from '../data.js';
import {
  buildEveningPlan,
  formatCountdown,
  formatDue,
  formatDuration,
  formatTimeFr,
  getBagProgress,
  getDayBag,
  getDayCourses,
  getDeparture,
  getMessageStats,
  getPendingTasks,
  scoreTask,
  sortMessages,
  toMinutes,
  URGENCY,
} from '../logic.js';

const FALLBACK_SUBJECT = { name: 'Matière', short: 'Matière', color: '#FF8A5B', soft: '#FFF0E8', ink: '#9A3F16' };

const RING_RADIUS = 34;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const TRAVEL_ICONS = { bike: Bike, walk: Footprints, bus: Bus, car: Car };

export default function Today({
  settings,
  tasks,
  messages,
  bagChecked,
  onToggleBag,
  onToggleTask,
  onNavigate,
  onOpenRoute,
  onOpenCourse,
  onOpenMessage,
}) {
  const isToday = TODAY_INDEX >= 0;
  const focusIndex = isToday ? TODAY_INDEX : (DAYS[0]?.index ?? -1);
  const dayWord = isToday ? 'Aujourd’hui' : 'Prochain jour de cours';
  const focusDate = focusIndex >= 0 ? DAYS.find((day) => day.index === focusIndex)?.date : null;
  const departure = focusIndex >= 0 ? getDeparture(focusIndex, settings) : null;
  const courses = focusIndex >= 0 ? getDayCourses(focusIndex) : [];
  const bagGroups = focusIndex >= 0 ? getDayBag(focusIndex) : [];
  let lunchGap = null;
  for (let index = 0; index < courses.length - 1; index += 1) {
    const gapStart = toMinutes(courses[index].end);
    const gapEnd = toMinutes(courses[index + 1].start);
    if (gapEnd - gapStart >= 45 && gapStart >= 11 * 60 && gapEnd <= 15 * 60) {
      lunchGap = { start: courses[index].end, end: courses[index + 1].start };
      break;
    }
  }
  const bagProgress = getBagProgress(bagGroups, bagChecked);
  const pending = getPendingTasks(tasks);
  const topTasks = pending.slice(0, 4);
  const plan = buildEveningPlan(tasks);
  const planWork = plan.reduce((total, slot) => total + slot.duration, 0);
  const messageStats = getMessageStats(messages);
  const sortedMessages = sortMessages(messages);
  const alertMessage = messages.find((message) => message.category === 'important' && !message.handled) ?? null;
  const previewMessages = sortedMessages.filter((message) => message.category === 'important').slice(0, 2);
  const travel = TRAVEL_MODES[settings.mode];
  const TravelIcon = TRAVEL_ICONS[settings.mode] ?? Bike;
  const ringProgress = departure ? Math.min(Math.max(departure.countdown, 0) / 60, 1) : 0;
  const ringOffset = RING_CIRCUMFERENCE * (1 - ringProgress);
  const countdownShort = !departure
    ? '—'
    : departure.countdown <= 0
      ? '0 min'
      : departure.countdown >= 90
        ? formatDuration(departure.countdown)
        : `${departure.countdown} min`;
  const bagPercent = bagProgress.total ? Math.round((bagProgress.checked / bagProgress.total) * 100) : 0;
  const top = topTasks[0];

  return (
    <div className="today-page">
      <div className="page-head today-head">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-dot" />
            {DEMO_NOW.shortDateLabel} · {DEMO_NOW.weekLabel}
          </p>
          <h1>
            Bonjour <em>{PROFILE.firstName}.</em>
          </h1>
          <p className="page-sub">
            {isToday
              ? 'J’ai trié ta journée. Voici l’essentiel, sans ouvrir Pronote.'
              : `Pas de cours aujourd’hui. Voici ta prochaine journée${focusDate ? `, le ${focusDate}` : ''}.`}
          </p>
        </div>
        <div className="head-summary">
          <span className="summary-chip">
            <span className="chip-dot coral" />
            {pending.length} devoir{pending.length > 1 ? 's' : ''} à faire
          </span>
          <span className="summary-chip">
            <span className={`chip-dot ${messageStats.openImportant > 0 ? 'coral' : 'green'}`} />
            {messageStats.openImportant > 0
              ? `${messageStats.openImportant} message${messageStats.openImportant > 1 ? 's' : ''} à traiter`
              : 'Messages à jour'}
          </span>
        </div>
      </div>

      {alertMessage && (
        <div className="alert-strip">
          <span className="alert-icon">
            <Bell size={16} />
          </span>
          <p>
            <strong>À retenir</strong>
            <span>
              {alertMessage.sender} — {alertMessage.subject}
            </span>
          </p>
          <button type="button" className="btn btn-small btn-dark" onClick={() => onNavigate('messages')}>
            Voir le message <ArrowRight size={14} />
          </button>
        </div>
      )}

      <div className="home-top">
        <section className="departure-card" aria-labelledby="departure-title">
          {departure ? (
            <>
          <div className="departure-top">
            <div>
              <div className="card-kicker light">
                <AlarmClock size={15} /> Ton départ · {dayWord}
              </div>
              <div className="departure-time" id="departure-title">
                {departure.departureLabel}
              </div>
              <p className="departure-for">
                pour être en cours à <strong>{formatTimeFr(departure.firstStart)}</strong>
              </p>
            </div>

            <div
              className="countdown-ring"
              aria-label={
                departure.countdown > 0
                  ? `Départ dans ${Math.round(departure.countdown / 60)} heures`
                  : 'Il est l’heure de partir'
              }
            >
              <svg viewBox="0 0 92 92" aria-hidden="true">
                <circle className="ring-track" cx="46" cy="46" r={RING_RADIUS} />
                <circle
                  className="ring-value"
                  cx="46"
                  cy="46"
                  r={RING_RADIUS}
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <span className="countdown-copy">
                <small>{departure.countdown > 0 ? 'DANS' : 'DÉPART'}</small>
                <strong>{countdownShort}</strong>
              </span>
            </div>
          </div>

          <div className="departure-grid">
            <div className="dep-meta">
              <span className="dep-meta-icon">
                <MapPin size={16} />
              </span>
              <div>
                <span>Premier cours</span>
                <strong>
                  {departure.first.title} · {departure.first.room}
                </strong>
              </div>
            </div>
            <div className="dep-meta">
              <span className="dep-meta-icon">
                <TravelIcon size={16} />
              </span>
              <div>
                <span>Trajet {travel.label.toLowerCase()}</span>
                <strong>
                  {departure.travelMinutes} min + {departure.bufferMinutes} min de marge
                </strong>
              </div>
            </div>
          </div>

          <div className="departure-footer">
            <span className="leave-now">
              <span className="pulse-dot" /> {formatCountdown(departure)}
            </span>
            <button type="button" className="btn btn-lime" onClick={onOpenRoute}>
              Voir le trajet <ArrowRight size={15} />
            </button>
          </div>
            </>
          ) : (
            <div className="departure-empty">
              <div className="card-kicker light">
                <AlarmClock size={15} /> Ton départ
              </div>
              <h2 id="departure-title">Pas de cours prévus.</h2>
              <p>Aucun cours n’est inscrit dans Pronote sur cette semaine. Profites-en pour avancer sur tes devoirs.</p>
              <button type="button" className="btn btn-lime" onClick={() => onNavigate('homework')}>
                Voir mes devoirs <ArrowRight size={15} />
              </button>
            </div>
          )}
        </section>

        <section className="card bag-card" aria-labelledby="bag-title">
          <div className="section-head bag-head">
            <div>
              <div className="card-kicker">
                <Backpack size={15} /> Ton sac · {dayWord}
              </div>
              <h2 className="card-title" id="bag-title">
                {bagGroups.length} matière{bagGroups.length > 1 ? 's' : ''}, {bagProgress.total} affaire{bagProgress.total > 1 ? 's' : ''}
              </h2>
            </div>
            <span className={`bag-score ${bagProgress.remaining === 0 ? 'is-complete' : ''}`}>
              {bagProgress.checked} / {bagProgress.total}
            </span>
          </div>

          <div className="progress-track" aria-hidden="true">
            <span style={{ width: `${bagPercent}%` }} />
          </div>

          {bagGroups.length === 0 && (
            <div className="empty-inline">
              <span>
                <Backpack size={20} />
              </span>
              <div>
                <strong>Pas de sac à préparer.</strong>
                <p>Aucun cours n’est prévu sur cette journée.</p>
              </div>
            </div>
          )}

          <div className="bag-groups">
            {bagGroups.map((group) => (
              <div className="bag-group" key={group.subject}>
                <div className="bag-subject" style={{ color: group.ink }}>
                  <span className="legend-dot" style={{ background: group.color }} />
                  {group.short}
                </div>
                <div className="bag-items">
                  {group.items.map((item) => {
                    const checked = Boolean(bagChecked[item.id]);
                    return (
                      <button
                        type="button"
                        key={item.id}
                        className={`bag-item ${checked ? 'is-checked' : ''}`}
                        aria-pressed={checked}
                        onClick={() => onToggleBag(item.id)}
                      >
                        <span className="check-dot">{checked && <Check size={10} strokeWidth={3} />}</span>
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <p className={`bag-foot ${bagProgress.remaining === 0 ? 'is-complete' : ''}`}>
            {bagProgress.remaining === 0
              ? 'Ton sac est prêt. Tu peux souffler.'
              : `Coche au fur et à mesure. Encore ${bagProgress.remaining} affaire${bagProgress.remaining > 1 ? 's' : ''} à mettre.`}
          </p>
        </section>
      </div>

      <div className="home-row">
        <section className="card day-card" aria-labelledby="day-title">
          <div className="section-head">
            <div>
              <div className="card-kicker">
                <Clock size={15} /> {dayWord === 'Aujourd’hui' ? 'Ta journée' : 'Ta prochaine journée'}
              </div>
              <h2 className="card-title" id="day-title">
                {courses.length > 0 && departure
                  ? `${courses.length} cours, de ${formatTimeFr(toMinutes(courses[0].start))} à ${departure.endLabel}`
                  : 'Aucun cours prévu'}
              </h2>
            </div>
            <button type="button" className="link-btn" onClick={() => onNavigate('week')}>
              Voir la semaine <ArrowRight size={14} />
            </button>
          </div>

          {courses.length === 0 && (
            <div className="empty-inline">
              <span>
                <Coffee size={20} />
              </span>
              <div>
                <strong>Journée libre.</strong>
                <p>Pronote n’affiche aucun cours pour cette journée.</p>
              </div>
            </div>
          )}

          <div className="course-list">
            {courses.map((course, index) => {
              const subject = SUBJECTS[course.subject] ?? FALLBACK_SUBJECT;
              return (
                <button
                  type="button"
                  className="course-row"
                  key={course.id}
                  onClick={() => onOpenCourse(course)}
                  aria-label={`${course.title}, ${course.room}, ${formatTimeFr(toMinutes(course.start))} à ${formatTimeFr(toMinutes(course.end))}`}
                >
                  <span className="course-time">
                    <strong>{formatTimeFr(toMinutes(course.start))}</strong>
                    <span>{formatTimeFr(toMinutes(course.end))}</span>
                  </span>
                  <span className="course-rail" aria-hidden="true">
                    <span className="course-dot" style={{ background: subject.color }} />
                  </span>
                  <span className="course-main">
                    <strong>{course.title}</strong>
                    <span>
                      {course.teacher} · {course.room}
                    </span>
                  </span>
                  <span className="course-side">
                    {index === 0 && <span className="next-pill">Prochain</span>}
                    <ChevronRight size={16} />
                  </span>
                </button>
              );
            })}
          </div>

          {lunchGap && (
            <div className="day-break">
              <span className="day-break-icon">
                <Coffee size={15} />
              </span>
              <p>
                <strong>
                  Pause entre deux cours · {formatTimeFr(toMinutes(lunchGap.start))} – {formatTimeFr(toMinutes(lunchGap.end))}
                </strong>
                <span>Pas de cours sur ce créneau. C’est le bon moment pour déjeuner.</span>
              </p>
            </div>
          )}
        </section>

        <section className="card priority-card" aria-labelledby="priority-title">
          <div className="section-head">
            <div>
              <div className="card-kicker">
                <Sparkles size={15} /> À réviser
              </div>
              <h2 className="card-title" id="priority-title">
                Dans l’ordre, sans stress.
              </h2>
            </div>
            <button type="button" className="link-btn" onClick={() => onNavigate('homework')}>
              Tout voir <ArrowRight size={14} />
            </button>
          </div>

          {topTasks.length > 0 ? (
            <div className="priority-list">
              {topTasks.map((task, index) => {
                const urgency = URGENCY[scoreTask(task).urgency];
                return (
                  <div className="priority-item" key={task.id}>
                    <span className={`priority-rank ${index === 0 ? 'is-first' : ''}`}>{index + 1}</span>
                    <div className="priority-main">
                      <div className="priority-title-row">
                        <h3>{task.title}</h3>
                        <span className={`mini-urgency ${urgency.tone}`}>{urgency.label}</span>
                      </div>
                      <p className="priority-chapter">{task.chapter}</p>
                      <div className="priority-meta">
                        <span className="meta-pill">
                          <CalendarDays size={12} /> {formatDue(task.due)}
                        </span>
                        <span className="meta-pill">
                          <Clock size={12} /> {task.minutes} min
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="task-check"
                      onClick={() => onToggleTask(task.id)}
                      aria-label={`Marquer « ${task.title} » comme terminé`}
                      title="Marquer comme fait"
                    >
                      <Check size={15} strokeWidth={2.6} />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-inline">
              <span>
                <Check size={20} />
              </span>
              <div>
                <strong>Tout est fait.</strong>
                <p>Tu peux fermer les cahiers. Rien ne presse pour ce soir.</p>
              </div>
            </div>
          )}

          {top && (
            <div className="ai-note">
              <Sparkles size={15} />
              <p>
                <strong>Le conseil de Cap :</strong> commence par {top.title} ({top.minutes} min). C’est ce qui
                compte le plus pour la suite.
              </p>
            </div>
          )}
        </section>
      </div>

      <div className="home-row">
        <section className="card messages-preview-card" aria-labelledby="messages-preview-title">
          <div className="section-head">
            <div>
              <div className="card-kicker">
                <Bell size={15} /> Messages triés
              </div>
              <h2 className="card-title" id="messages-preview-title">
                L’important d’abord, le reste attend.
              </h2>
            </div>
            <span className="count-pill">
              {messageStats.total} message{messageStats.total > 1 ? 's' : ''}
            </span>
          </div>

          {previewMessages.length === 0 && (
            <div className="empty-inline">
              <span>
                <Check size={20} />
              </span>
              <div>
                <strong>Aucun message important.</strong>
                <p>
                  {messageStats.total === 0
                    ? 'Ta messagerie Pronote est vide pour le moment.'
                    : 'Le reste est rangé dans « Messages ».'}
                </p>
              </div>
            </div>
          )}

          <div className="mini-msg-list">
            {previewMessages.map((message) => (
              <button
                type="button"
                key={message.id}
                className={`mini-msg ${message.handled ? 'is-handled' : ''}`}
                onClick={() => onOpenMessage(message.id)}
              >
                <span className={`mini-tag tone-${message.category}`}>
                  {message.handled ? 'Traité' : MESSAGE_CATEGORIES[message.category].label}
                </span>
                <span className="mini-msg-copy">
                  <strong>{message.subject}</strong>
                  <span>
                    {message.sender} · {message.time}
                  </span>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>

          <div className="triage-foot">
            <span>
              {messageStats.total === 0
                ? 'Aucun message pour le moment.'
                : `${messageStats.read} à lire · ${messageStats.low} sans importance, rangés à part.`}
            </span>
            <button type="button" className="link-btn" onClick={() => onNavigate('messages')}>
              Ouvrir le tri <ArrowRight size={14} />
            </button>
          </div>
        </section>

        <section className="card plan-card" aria-labelledby="plan-title">
          <div className="section-head">
            <div>
              <div className="card-kicker">
                <Moon size={15} /> Ton soir
              </div>
              <h2 className="card-title" id="plan-title">
                Ton plan de révision
              </h2>
              <p className="plan-meta">
                {plan.length > 0
                  ? `${plan.length} bloc${plan.length > 1 ? 's' : ''} · ${planWork} min de travail · fini à ${plan[plan.length - 1].endLabel}`
                  : 'Rien de prévu ce soir'}
              </p>
            </div>
          </div>

          {plan.length > 0 ? (
            <>
              <div className="plan-list">
                {plan.map((slot) => (
                  <div className="plan-slot" key={slot.task.id}>
                    <div className="plan-time">
                      <strong>{slot.startLabel}</strong>
                      <span>{slot.endLabel}</span>
                    </div>
                    <div className="plan-rail" aria-hidden="true">
                      <span style={{ background: (SUBJECTS[slot.task.subject] ?? FALLBACK_SUBJECT).color }} />
                    </div>
                    <div className="plan-body">
                      <strong>{slot.task.title}</strong>
                      <span>
                        {slot.task.chapter} · {slot.duration} min
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="plan-end">
                <Check size={15} /> Après ça, tu peux fermer les cahiers.
              </div>
            </>
          ) : (
            <div className="empty-inline">
              <span>
                <Check size={20} />
              </span>
              <div>
                <strong>Soirée libre.</strong>
                <p>Ton plan est vide parce que tout est à jour.</p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
