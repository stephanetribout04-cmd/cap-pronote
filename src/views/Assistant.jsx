import { useEffect, useRef, useState } from 'react';
import {
  AlarmClock,
  ArrowRight,
  Backpack,
  BookOpen,
  Inbox,
  Send,
  Sparkles,
} from 'lucide-react';
import { PROFILE, QUICK_PROMPTS, SCHEDULE } from '../data.js';
import { getAssistantReply } from '../logic.js';

const ABILITIES = [
  {
    icon: AlarmClock,
    tone: 'coral',
    title: 'Calculer ton départ',
    text: 'Premier cours, trajet et marge de sécurité : tu sais quand sortir.',
  },
  {
    icon: Backpack,
    tone: 'lime',
    title: 'Préparer ton sac',
    text: 'Chaque matière, chaque cahier, sans rien oublier.',
  },
  {
    icon: BookOpen,
    tone: 'blue',
    title: 'Trier tes priorités',
    text: 'DS, DM, interros : ce qui compte d’abord, ce qui peut attendre.',
  },
  {
    icon: Inbox,
    tone: 'violet',
    title: 'Lire tes messages',
    text: 'Ce qui demande une action, ce qui peut rester de côté.',
  },
];

function buildWelcome() {
  return {
    id: 'welcome',
    role: 'assistant',
    text: `Bonjour ${PROFILE.firstName} ! Je suis Cap, ton copilote.\n\nJ’ai lu ton emploi du temps, tes devoirs et tes messages.\n\nDemande-moi ton heure de départ, ton sac, tes priorités ou les messages qui comptent vraiment.`,
  };
}

export default function Assistant({ settings, tasks, messages, onNavigate }) {
  const [chat, setChat] = useState(() => [buildWelcome()]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const chatBodyRef = useRef(null);
  const timerRef = useRef(null);

  useEffect(() => {
    if (chatBodyRef.current) {
      chatBodyRef.current.scrollTop = chatBodyRef.current.scrollHeight;
    }
  }, [chat, typing]);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const send = (raw) => {
    const text = raw.trim();
    if (!text || typing) return;

    setChat((previous) => [...previous, { id: `u-${Date.now()}`, role: 'user', text }]);
    setInput('');
    setTyping(true);

    timerRef.current = window.setTimeout(() => {
      const reply = getAssistantReply(text, { settings, tasks, messages, schedule: SCHEDULE });
      setChat((previous) => [...previous, { id: `a-${Date.now()}`, role: 'assistant', text: reply }]);
      setTyping(false);
    }, 650);
  };

  const submit = (event) => {
    event.preventDefault();
    send(input);
  };

  return (
    <div className="assistant-page">
      <div className="page-head">
        <div>
          <p className="eyebrow">
                        <span className="eyebrow-dot" /> Assistant Cap · tes données Pronote
          </p>
          <h1>
            Ton assistant <em>de poche.</em>
          </h1>
          <p className="page-sub">Pose une question simple. Cap croise ton emploi du temps, tes devoirs et tes messages.</p>
        </div>
      </div>

      <div className="assistant-layout">
        <section className="chat-card" aria-label="Conversation avec Cap">
          <div className="chat-head">
            <span className="chat-head-avatar">
              <Sparkles size={18} />
            </span>
            <div>
              <strong>Cap</strong>
              <span>
                <i className="online-dot" /> Ton copilote · données en direct
              </span>
            </div>
          </div>

          <div className="chat-body" ref={chatBodyRef} aria-live="polite">
            {chat.map((message) => (
              <div key={message.id} className={`chat-row ${message.role}`}>
                <span className={`chat-avatar ${message.role === 'user' ? 'user' : ''}`}>
                  {message.role === 'assistant' ? <Sparkles size={14} /> : PROFILE.initials}
                </span>
                <div className="bubble">{renderBubble(message.text)}</div>
              </div>
            ))}

            {typing && (
              <div className="chat-row assistant">
                <span className="chat-avatar">
                  <Sparkles size={14} />
                </span>
                <div className="bubble typing" aria-label="Cap écrit">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            )}
          </div>

          <div className="chat-quick" aria-label="Questions rapides">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="quick-chip"
                onClick={() => send(prompt)}
                disabled={typing}
              >
                {prompt}
              </button>
            ))}
          </div>

          <form className="chat-form" onSubmit={submit}>
            <input
              type="text"
              className="chat-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Demande à Cap…"
              aria-label="Écrire un message à Cap"
              autoComplete="off"
            />
            <button
              type="submit"
              className="chat-send"
              aria-label="Envoyer"
              disabled={!input.trim() || typing}
            >
              <Send size={17} />
            </button>
          </form>
        </section>

        <aside className="assistant-aside">
          <section className="card aside-card">
            <div className="card-kicker">
              <Sparkles size={15} /> Ton copilote
            </div>
            <h2 className="card-title">Ce que Cap sait faire</h2>

            <div className="ability-list">
              {ABILITIES.map((ability) => {
                const Icon = ability.icon;
                return (
                  <div className="ability-item" key={ability.title}>
                    <span className={`ability-icon ${ability.tone}`}>
                      <Icon size={16} />
                    </span>
                    <div>
                      <strong>{ability.title}</strong>
                      <p>{ability.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="aside-tip">
            <span className="aside-tip-icon">
              <Sparkles size={15} />
            </span>
            <div>
              <strong>Un exemple concret</strong>
              <p>
                Dis « À quelle heure je pars demain ? ». Cap tient compte de ton premier cours, de ton trajet et
                de ta marge de sécurité.
              </p>
            </div>
          </section>

          <button type="button" className="btn btn-ghost aside-button" onClick={() => onNavigate('settings')}>
            Modifier mon trajet <ArrowRight size={15} />
          </button>
        </aside>
      </div>
    </div>
  );
}

function renderBubble(text) {
  return text.split('\n').map((line, index) => {
    if (!line.trim()) return <span key={index} className="bubble-gap" aria-hidden="true" />;
    if (line.startsWith('• ')) {
      return (
        <span key={index} className="bubble-line bullet">
          {line.slice(2)}
        </span>
      );
    }
    return (
      <span key={index} className="bubble-line">
        {line}
      </span>
    );
  });
}
