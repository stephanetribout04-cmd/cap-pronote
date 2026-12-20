import { useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Check,
  Clock,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { SUBJECTS } from '../data.js';
import {
  buildEveningPlan,
  formatDue,
  getDoneTasks,
  getPendingTasks,
  scoreTask,
  sortTasks,
  URGENCY,
} from '../logic.js';

const FALLBACK_SUBJECT = { name: 'Matière', short: 'Matière', color: '#FF8A5B', soft: '#FFF0E8', ink: '#9A3F16' };

const FILTERS = [
  { id: 'pending', label: 'À faire' },
  { id: 'done', label: 'Terminés' },
  { id: 'all', label: 'Tous' },
];

export default function Homework({ tasks, onToggleTask, onOpenAdd }) {
  const [filter, setFilter] = useState('pending');
  const pending = getPendingTasks(tasks);
  const done = getDoneTasks(tasks);
  const plan = buildEveningPlan(tasks);
  const workMinutes = plan.reduce((total, slot) => total + slot.duration, 0);
  const next = pending[0];
  const counts = { pending: pending.length, done: done.length, all: tasks.length };
  const shown = filter === 'pending' ? pending : filter === 'done' ? done : sortTasks(tasks);

  return (
    <div className="homework-page">
      <div className="page-head">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-dot" />
            Travail à faire · {pending.length} en cours
          </p>
          <h1>
            Tes devoirs, <em>bien rangés.</em>
          </h1>
          <p className="page-sub">Cap regarde la date, le type d’évaluation et le temps nécessaire. Toi, tu coches.</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-dark" onClick={onOpenAdd}>
            <Plus size={16} /> Ajouter un devoir
          </button>
        </div>
      </div>

      <div className="stat-row">
        <div className="stat-card">
          <span className="stat-icon coral">
            <BookOpen size={18} />
          </span>
          <div className="stat-copy">
            <span>À faire</span>
            <strong>
              {pending.length} devoir{pending.length > 1 ? 's' : ''} en attente
            </strong>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon lime">
            <Clock size={18} />
          </span>
          <div className="stat-copy">
            <span>Ce soir</span>
            <strong>
              {plan.length > 0 ? `${workMinutes} min de travail, ${plan.length} bloc${plan.length > 1 ? 's' : ''}` : 'Soirée libre'}
            </strong>
          </div>
        </div>
        <div className="stat-card">
          <span className="stat-icon blue">
            <CalendarDays size={18} />
          </span>
          <div className="stat-copy">
            <span>Prochaine échéance</span>
            <strong>{next ? `${next.title} · ${formatDue(next.due).toLowerCase()}` : 'Rien d’urgent'}</strong>
          </div>
        </div>
      </div>

      <div className="filter-row">
        <div className="tabs" role="tablist" aria-label="Filtrer les devoirs">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={filter === item.id}
              className={`tab ${filter === item.id ? 'is-active' : ''}`}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
              <span className="tab-count">{counts[item.id]}</span>
            </button>
          ))}
        </div>
        <span className="sort-note">
          <Sparkles size={13} /> Trié par urgence, pas par ordre d’arrivée.
        </span>
      </div>

      {shown.length > 0 ? (
        <div className="tasks-grid">
          {shown.map((task) => {
            const subject = SUBJECTS[task.subject] ?? Object.values(SUBJECTS)[0] ?? FALLBACK_SUBJECT;
            const urgency = URGENCY[scoreTask(task).urgency];
            const dueLabel = task.done ? 'Terminé' : formatDue(task.due);
            return (
              <article
                key={task.id}
                className={`task-card ${task.done ? 'is-done' : ''}`}
                style={{
                  '--subj-color': subject.color,
                  '--subj-soft': subject.soft,
                  '--subj-ink': subject.ink,
                }}
              >
                <div className="task-top">
                  <span className="subject-chip">
                    <span className="subject-dot" />
                    {subject.short}
                  </span>
                  <span className={`urgency ${task.done ? 'done' : urgency.tone}`}>
                    <span className="urgency-dot" />
                    {task.done ? 'Terminé' : urgency.label}
                  </span>
                </div>

                <div>
                  <h3>{task.title}</h3>
                  {task.chapter !== task.detail && <p className="task-chapter">{task.chapter}</p>}
                </div>

                <p className="task-detail">{task.detail}</p>

                {!task.done && (
                  <div className="task-tip">
                    <Sparkles size={14} />
                    <p>
                      <strong>Comment réviser :</strong> {task.advice}
                    </p>
                  </div>
                )}

                <div className="task-footer">
                  <div className="task-meta">
                    <span className={`meta-pill ${!task.done && urgency.tone === 'urgent' ? 'is-urgent' : ''}`}>
                      <CalendarDays size={12} /> {dueLabel}
                    </span>
                    <span className="meta-pill">
                      <Clock size={12} /> {task.minutes} min
                    </span>
                    {task.custom && <span className="meta-pill">Ajouté par toi</span>}
                  </div>
                  <button
                    type="button"
                    className={`task-complete-btn ${task.done ? 'is-done' : ''}`}
                    onClick={() => onToggleTask(task.id)}
                  >
                    {task.done ? (
                      <>
                        <RotateCcw size={13} /> Rouvrir
                      </>
                    ) : (
                      <>
                        <Check size={14} /> C’est fait
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-card">
          <span className="empty-icon">
            <Check size={24} />
          </span>
          <h3>{filter === 'done' ? 'Aucun devoir terminé pour l’instant.' : 'Tout est fait. Bravo.'}</h3>
          <p>
            {filter === 'done'
              ? 'Coche un devoir dans « À faire » quand il est fini. Il viendra se ranger ici.'
              : 'Tu peux fermer les cahiers. Ajoute un devoir si tu as oublié quelque chose.'}
          </p>
        </div>
      )}
    </div>
  );
}
