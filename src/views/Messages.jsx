import { useState } from 'react';
import { ArrowRight, Check, Inbox, Sparkles } from 'lucide-react';
import { MESSAGE_CATEGORIES } from '../data.js';
import { getMessageStats, sortMessages } from '../logic.js';

const FILTERS = [
  { id: 'all', label: 'Tous' },
  { id: 'important', label: 'Important' },
  { id: 'read', label: 'À lire' },
  { id: 'low', label: 'Peu important' },
];

export default function Messages({ messages, expandedMessageId, onToggleOpen, onAction }) {
  const [filter, setFilter] = useState('all');
  const stats = getMessageStats(messages);
  const sorted = sortMessages(messages);
  const categories = filter === 'all' ? ['important', 'read', 'low'] : [filter];
  const countForFilter = (id) => (id === 'all' ? stats.total : stats[id]);

  return (
    <div className="messages-page">
      <div className="page-head">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-dot" />
            Messagerie · {stats.total} message{stats.total > 1 ? 's' : ''}
          </p>
          <h1>
            Tes messages, <em>triés.</em>
          </h1>
          <p className="page-sub">Cap sépare ce qui change ta semaine de ce que tu peux ignorer sans culpabiliser.</p>
        </div>
        <div className="head-summary">
          <span className="summary-chip">
            <Sparkles size={13} /> Tri automatique
          </span>
        </div>
      </div>

      <section className="ai-banner" aria-labelledby="triage-title">
        <div className="ai-banner-main">
          <span className="ai-banner-icon">
            <Sparkles size={22} />
          </span>
          <div>
            <h2 id="triage-title">
              {stats.openImportant > 0 ? (
                <>
                  {stats.openImportant} message{stats.openImportant > 1 ? 's' : ''}{' '}
                  {stats.openImportant > 1 ? 'comptent' : 'compte'} <em>vraiment.</em>
                </>
              ) : (
                <>
                  Tous tes messages sont <em>à jour.</em>
                </>
              )}
            </h2>
            <p>
              {stats.total === 0
                ? 'Ta messagerie Pronote est vide pour le moment. Les nouveaux messages seront triés ici automatiquement.'
                : `Cap a lu les ${stats.total} messages et les a rangés en trois piles. Les actions à faire restent visibles, le reste attend son tour.`}
            </p>
          </div>
        </div>
        <div className="triage-piles">
          <div className="pile important">
            <strong>{stats.important}</strong>
            <span>Important</span>
          </div>
          <div className="pile read">
            <strong>{stats.read}</strong>
            <span>À lire</span>
          </div>
          <div className="pile low">
            <strong>{stats.low}</strong>
            <span>Peu important</span>
          </div>
        </div>
      </section>

      <div className="filter-row">
        <div className="tabs" role="tablist" aria-label="Filtrer les messages">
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
              <span className="tab-count">{countForFilter(item.id)}</span>
            </button>
          ))}
        </div>
        <span className="sort-note">
          <Sparkles size={13} /> Chaque message a une raison de tri.
        </span>
      </div>

      {stats.total === 0 && (
        <div className="empty-card">
          <span className="empty-icon">
            <Inbox size={24} />
          </span>
          <h3>Aucun message dans Pronote.</h3>
          <p>Ta messagerie est vide pour le moment. Les nouveaux messages seront triés automatiquement ici.</p>
        </div>
      )}

      <div className="message-groups">
        {categories.map((category) => {
          const meta = MESSAGE_CATEGORIES[category];
          const group = sorted.filter((message) => message.category === category);
          if (!group.length) return null;

          return (
            <section key={category} className="message-group" aria-labelledby={`group-${category}`}>
              <div className="message-group-head">
                <span className="group-dot" style={{ background: meta.color }} />
                <h3 id={`group-${category}`}>{meta.title}</h3>
                <p>{meta.description}</p>
                <span className="group-count">{group.length}</span>
              </div>

              {group.map((message) => (
                <MessageCard
                  key={message.id}
                  message={message}
                  isOpen={expandedMessageId === message.id}
                  onToggleOpen={onToggleOpen}
                  onAction={onAction}
                />
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function MessageCard({ message, isOpen, onToggleOpen, onAction }) {
  const meta = MESSAGE_CATEGORIES[message.category];
  const showUnread = !message.opened && !message.handled && message.category !== 'low';

  return (
    <article
      className={`message-card tone-${message.category} ${isOpen ? 'is-open' : ''} ${
        message.handled ? 'is-handled' : ''
      }`}
    >
      <div className="message-layout">
        <span
          className="msg-avatar"
          style={{ background: message.avatarBg, color: message.avatarFg }}
          aria-hidden="true"
        >
          {message.initials}
        </span>

        <div className="message-content">
          <div className="message-top">
            <span className="msg-sender">{message.sender}</span>
            <span className="msg-role">{message.role}</span>
            <span className="msg-time">{message.time}</span>
            <span className={`msg-tag ${message.handled ? 'is-done' : ''}`}>
              {message.handled ? (
                <>
                  <Check size={11} strokeWidth={3} /> Traité
                </>
              ) : (
                <>
                  <span className="tag-dot" /> {meta.label}
                </>
              )}
            </span>
          </div>

          <button
            type="button"
            className="msg-subject"
            onClick={() => onToggleOpen(message.id)}
            aria-expanded={isOpen}
          >
            {message.subject}
            {showUnread && <span className="unread-dot" aria-label="Non lu" />}
          </button>

          {isOpen ? (
            <p className="message-body">{message.body}</p>
          ) : (
            <p className="message-preview">{message.preview}</p>
          )}

          <div className="message-ai">
            <Sparkles size={13} />
            <span>
              <strong>Pourquoi ce tri :</strong> {message.reason}
            </span>
          </div>

          <div className="message-actions">
            <button type="button" className="btn btn-small btn-ghost" onClick={() => onToggleOpen(message.id)}>
              {isOpen ? 'Réduire' : <><Inbox size={13} /> Lire le message</>}
            </button>

            {message.action && (
              <button
                type="button"
                className={`btn btn-small ${message.handled ? 'btn-done' : 'btn-dark'}`}
                onClick={() => onAction(message.id)}
              >
                {message.handled ? (
                  <>
                    <Check size={13} /> C’est fait
                  </>
                ) : (
                  <>
                    {message.action} <ArrowRight size={13} />
                  </>
                )}
              </button>
            )}

            {message.category === 'low' && (
              <span className="ignored-note">
                <Check size={12} /> Rangé sans action
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
