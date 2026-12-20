import { AlarmClock, BookOpen, Check, Clock, Sparkles } from 'lucide-react';
import { DAYS, DEMO_NOW, SCHEDULE, SUBJECTS, TRAVEL_MODES } from '../data.js';
import {
  formatTimeFr,
  getDayCourses,
  getDeparture,
  getWeekStats,
  toMinutes,
} from '../logic.js';

const HOUR_HEIGHT = 62;
const FALLBACK_SUBJECT = { name: 'Matière', short: 'Matière', color: '#FF8A5B', soft: '#FFF0E8', ink: '#9A3F16' };

export default function Week({ settings, messages, onOpenCourse }) {
  const stats = getWeekStats(SCHEDULE, settings);
  const travel = TRAVEL_MODES[settings.mode];
  const dsCourses = SCHEDULE.filter((course) => course.kind === 'DS');

  const startMinutes = SCHEDULE.length
    ? Math.min(...SCHEDULE.map((course) => toMinutes(course.start)))
    : 8 * 60;
  const endMinutes = SCHEDULE.length
    ? Math.max(...SCHEDULE.map((course) => toMinutes(course.end)))
    : 18 * 60;
  const startHour = Math.floor(startMinutes / 60);
  const endHour = Math.max(startHour + 1, Math.ceil(endMinutes / 60));
  const gridHeight = (endHour - startHour) * HOUR_HEIGHT;
  const hourMarks = [];
  for (let hour = startHour; hour < endHour; hour += 1) hourMarks.push(hour);

  const importantMessages = messages
    .filter((message) => message.category === 'important' && !message.handled)
    .slice(0, 2);

  const notes = [
    ...dsCourses.map((course) => {
      const subject = SUBJECTS[course.subject] ?? FALLBACK_SUBJECT;
      const day = DAYS.find((item) => item.index === course.day);
      return {
        key: course.id,
        color: subject.color,
        soft: subject.soft,
        ink: subject.ink,
        title: `${course.title} · ${day?.name ?? ''} ${formatTimeFr(toMinutes(course.start))}`,
        text: `${course.lesson} — ${course.room}.`,
      };
    }),
    ...importantMessages.map((message) => ({
      key: `msg-${message.id}`,
      color: '#4C9FE8',
      soft: '#EAF4FE',
      ink: '#1C67A6',
      title: message.subject,
      text: `${message.sender} — ${message.reason}`,
    })),
  ];

  const legendSubjects = Object.entries(SUBJECTS).filter(
    ([key]) => key !== 'eps' && SCHEDULE.some((course) => course.subject === key),
  );

  return (
    <div className="week-page">
      <div className="page-head">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-dot" />
            {DEMO_NOW.weekLabel} · {DAYS.length} jour{DAYS.length > 1 ? 's' : ''}
          </p>
          <h1>
            Ta <em>semaine</em>, d’un coup d’œil.
          </h1>
          <p className="page-sub">Cours, départs et temps forts. Tout est déjà calculé.</p>
        </div>
      </div>

      <div className="facts-row">
        <span className="fact-pill">
          <Clock size={14} /> {stats.totalHours} h de cours
        </span>
        <span className="fact-pill">
          <BookOpen size={14} /> {dsCourses.length} DS cette semaine
        </span>
        {stats.earliest && (
          <span className="fact-pill">
            <AlarmClock size={14} /> Départ le plus tôt :{' '}
            {(DAYS.find((day) => day.index === stats.earliest.dayIndex)?.name ?? 'lundi').toLowerCase()} à{' '}
            {stats.earliest.departureLabel}
          </span>
        )}
      </div>

      <section className="card week-card" aria-labelledby="week-title">
        <div className="week-toolbar">
          <div>
            <div className="card-kicker">
              <BookOpen size={15} /> Emploi du temps
            </div>
            <h2 className="card-title" id="week-title">
              {DAYS.length > 0 ? `Du ${DAYS[0].name.toLowerCase()} au ${DAYS[DAYS.length - 1].name.toLowerCase()}` : 'Aucun cours'}
            </h2>
          </div>
          <div className="week-legend" aria-label="Matières">
            {legendSubjects.map(([key, subject]) => (
              <span key={key}>
                <span className="legend-dot" style={{ background: subject.color }} />
                {subject.short}
              </span>
            ))}
            <span>
              <span className="legend-dot dark" />
              DS
            </span>
          </div>
        </div>

        <p className="week-hint">Clique sur un cours pour voir la salle, le programme et ce qu’il faut apporter.</p>

        {SCHEDULE.length === 0 ? (
          <div className="empty-card">
            <span className="empty-icon">
              <BookOpen size={24} />
            </span>
            <h3>Aucun cours cette semaine.</h3>
            <p>Pronote n’affiche pas de cours pour cette semaine. Reviens lundi ou vérifie ton emploi du temps dans Pronote.</p>
          </div>
        ) : (
          <div className="week-scroll">
            <div className="week-grid">
              <div className="week-corner" aria-hidden="true" />

              {DAYS.map((day) => {
                const departure = getDeparture(day.index, settings);
                return (
                  <div key={day.key} className={`week-day-head ${day.isToday ? 'is-today' : ''}`}>
                    <div>
                      <strong>{day.short}</strong>
                      <span>{day.date}</span>
                    </div>
                    {departure && (
                      <span className="depart-chip">
                        <AlarmClock size={12} /> {departure.departureLabel}
                      </span>
                    )}
                  </div>
                );
              })}

              <div className="week-times" aria-hidden="true" style={{ height: `${gridHeight}px` }}>
                {hourMarks.map((hour) => (
                  <span key={hour} style={{ top: `${(hour - startHour) * HOUR_HEIGHT + 8}px` }}>
                    {hour}h
                  </span>
                ))}
              </div>

              {DAYS.map((day) => (
                <div
                  key={day.key}
                  className={`week-col ${day.isToday ? 'is-today' : ''}`}
                  style={{ height: `${gridHeight}px` }}
                >
                  {getDayCourses(day.index).map((course) => {
                    const subject = SUBJECTS[course.subject] ?? FALLBACK_SUBJECT;
                    const start = toMinutes(course.start);
                    const end = toMinutes(course.end);
                    const top = ((start - startHour * 60) / 60) * HOUR_HEIGHT + 2;
                    const height = Math.max(((end - start) / 60) * HOUR_HEIGHT - 4, 30);
                    return (
                      <button
                        type="button"
                        key={course.id}
                        className={`course-block ${course.kind === 'DS' ? 'is-ds' : ''}`}
                        style={{
                          top: `${top}px`,
                          height: `${height}px`,
                          '--subj': subject.color,
                          '--subj-soft': subject.soft,
                          '--subj-ink': subject.ink,
                        }}
                        onClick={() => onOpenCourse(course)}
                        title={`${course.title} · ${course.room}`}
                      >
                        <span className="cb-time">
                          {formatTimeFr(start)}–{formatTimeFr(end)}
                        </span>
                        <strong>{course.title}</strong>
                        <span className="cb-room">{course.room}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <div className="week-notes">
        <section className="card" aria-labelledby="notes-title">
          <div className="card-kicker">
            <Sparkles size={15} /> À retenir
          </div>
          <h2 className="card-title" id="notes-title">
            Les temps forts de la semaine
          </h2>
          {notes.length > 0 ? (
            <div className="note-list">
              {notes.map((note) => (
                <div className="note-item" key={note.key}>
                  <span className="note-icon" style={{ background: note.soft, color: note.ink }}>
                    <Check size={14} />
                  </span>
                  <div>
                    <strong>{note.title}</strong>
                    <p>{note.text}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-inline">
              <span>
                <Check size={20} />
              </span>
              <div>
                <strong>Rien de particulier.</strong>
                <p>Aucun DS ni message important en attente cette semaine.</p>
              </div>
            </div>
          )}
        </section>

        <section className="card formula-card" aria-labelledby="formula-title">
          <div className="card-kicker">
            <AlarmClock size={15} /> Le calcul du départ
          </div>
          <h2 className="card-title" id="formula-title">
            Comment Cap trouve ton heure.
          </h2>
          {stats.earliest ? (
            <>
              <div className="formula">
                <span>{formatTimeFr(stats.earliest.firstStart)}</span>
                <b>−</b>
                <span>{travel.minutes} min</span>
                <b>−</b>
                <span>{settings.bufferMinutes} min</span>
                <b>=</b>
                <span className="formula-result-chip">{stats.earliest.departureLabel}</span>
              </div>
              <p className="formula-detail">
                Heure du premier cours − trajet ({travel.label.toLowerCase()}) − marge de sécurité = heure de départ.
              </p>
              <p className="formula-detail">
                Avec tes réglages actuels, le premier départ de la semaine est à{' '}
                <strong>{stats.earliest.departureLabel}</strong>. Modifie ton trajet ou ta marge dans les réglages
                pour voir tous les horaires s’adapter.
              </p>
            </>
          ) : (
            <p className="formula-detail">Aucun cours cette semaine : il n’y a pas de départ à calculer.</p>
          )}
        </section>
      </div>
    </div>
  );
}
