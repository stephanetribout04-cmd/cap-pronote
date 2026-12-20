import {
  AlarmClock,
  Bell,
  Bike,
  Bus,
  Car,
  Check,
  Footprints,
  LogOut,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { DAYS, PROFILE, TODAY_INDEX, TRAVEL_MODES } from '../data.js';
import { formatTimeFr, getDeparture } from '../logic.js';

const MODE_ICONS = { bike: Bike, walk: Footprints, bus: Bus, car: Car };

const METHOD_LABELS = {
  credentials: 'Identifiants Pronote',
  qr: 'QR code ENT',
};

function formatConnectedAt(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export default function Settings({ settings, onUpdate, onLogout, meta }) {
  const focusIndex = TODAY_INDEX >= 0 ? TODAY_INDEX : (DAYS[0]?.index ?? -1);
  const departure = focusIndex >= 0 ? getDeparture(focusIndex, settings) : null;
  const update = (patch) => onUpdate((previous) => ({ ...previous, ...patch }));
  const connectedAt = formatConnectedAt(meta?.connectedAt);

  return (
    <div className="settings-page">
      <div className="page-head">
        <div>
          <p className="eyebrow">
            <span className="eyebrow-dot" />
            Réglages · Tes préférences restent dans ton navigateur
          </p>
          <h1>
            Règle ton cap, <em>pas tes journées.</em>
          </h1>
          <p className="page-sub">Change ton trajet ou ta marge : tous les horaires de départ se recalculent.</p>
        </div>
      </div>

      <div className="settings-grid">
        <section className="card settings-card" aria-labelledby="settings-profile">
          <div className="card-kicker">
            <Sparkles size={15} /> Ton compte
          </div>
          <h2 className="card-title" id="settings-profile">
            Ton profil
          </h2>

          <div className="profile-row">
            <span className="profile-avatar-lg">{PROFILE.initials}</span>
            <div>
              <strong className="profile-name">{PROFILE.fullName}</strong>
              <span className="profile-sub">
                {PROFILE.classe} · {PROFILE.academie}
              </span>
            </div>
          </div>

          <div className="profile-tags">
            <span className="profile-tag">{PROFILE.classe}</span>
            <span className="profile-tag">{PROFILE.lycee}</span>
            <span className="profile-tag">{PROFILE.academie}</span>
            <span className="profile-tag is-live">Connecté à Pronote</span>
          </div>

          <dl className="account-meta">
            <div>
              <dt>Établissement</dt>
              <dd>{PROFILE.lycee || '—'}</dd>
            </div>
            <div>
              <dt>Académie</dt>
              <dd>{PROFILE.academie || '—'}</dd>
            </div>
            {meta?.url && (
              <div>
                <dt>Adresse Pronote</dt>
                <dd className="account-url">{meta.url}</dd>
              </div>
            )}
            <div>
              <dt>Méthode de connexion</dt>
              <dd>{METHOD_LABELS[meta?.method] ?? 'Pronote'}</dd>
            </div>
            {connectedAt && (
              <div>
                <dt>Session ouverte</dt>
                <dd>{connectedAt}</dd>
              </div>
            )}
          </dl>

          <p className="settings-desc">
            <ShieldCheck size={14} /> Cap lit ton compte Pronote en lecture seule. Il ne modifie rien et ne garde
            aucun mot de passe.
          </p>
        </section>

        <section className="card settings-card" aria-labelledby="settings-travel">
          <div className="card-kicker">
            <Bike size={15} /> Trajet
          </div>
          <h2 className="card-title" id="settings-travel">
            Comment tu vas au lycée ?
          </h2>
          <p className="settings-desc">Cap ajoute ce temps à ton heure de départ, chaque jour de cours.</p>

          <div className="mode-grid" role="group" aria-label="Mode de transport">
            {Object.entries(TRAVEL_MODES).map(([key, mode]) => {
              const Icon = MODE_ICONS[key];
              const selected = settings.mode === key;
              return (
                <button
                  key={key}
                  type="button"
                  className={`mode-option ${selected ? 'is-selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => update({ mode: key })}
                >
                  <span className="mode-icon">
                    <Icon size={17} />
                  </span>
                  <span className="mode-copy">
                    <strong>{mode.label}</strong>
                    <span>{mode.minutes} min</span>
                  </span>
                  {selected && (
                    <span className="mode-check">
                      <Check size={11} strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <p className="mode-description">{TRAVEL_MODES[settings.mode].description}</p>
        </section>

        <section className="card settings-card" aria-labelledby="settings-buffer">
          <div className="card-kicker">
            <AlarmClock size={15} /> Marge de sécurité
          </div>
          <div className="buffer-head">
            <h2 className="card-title" id="settings-buffer">
              Un peu d’avance, jamais trop.
            </h2>
            <span className="range-value">{settings.bufferMinutes} min</span>
          </div>
          <p className="settings-desc">
            Du temps gardé pour un imprévu : chercher le cahier rouge, un bus en retard, la porte du lycée qui
            ferme.
          </p>

          <input
            className="range-input"
            type="range"
            min="0"
            max="20"
            step="1"
            value={settings.bufferMinutes}
            onChange={(event) => update({ bufferMinutes: Number(event.target.value) })}
            aria-label="Marge de sécurité en minutes"
          />
          <div className="range-scale" aria-hidden="true">
            <span>0 min</span>
            <span>10 min</span>
            <span>20 min</span>
          </div>

          <div className="depart-preview">
            <AlarmClock size={17} />
            {departure ? (
              <p>
                {TODAY_INDEX >= 0 ? 'Aujourd’hui' : 'Prochain jour de cours'}, tu pars à{' '}
                <strong>{departure.departureLabel}</strong> pour un cours à{' '}
                <strong>{formatTimeFr(departure.firstStart)}</strong>.
                <span>
                  {departure.travelMinutes} min de trajet + {departure.bufferMinutes} min de marge.
                </span>
              </p>
            ) : (
              <p>
                Aucun cours prévu pour le moment.
                <span>Il n’y a pas de départ à calculer.</span>
              </p>
            )}
          </div>
        </section>

        <section className="card settings-card" aria-labelledby="settings-alerts">
          <div className="card-kicker">
            <Bell size={15} /> Préférences
          </div>
          <h2 className="card-title" id="settings-alerts">
            Tes alertes
          </h2>
          <p className="settings-desc">Choisis ce que Cap doit te signaler en priorité.</p>

          <div className="toggle-list">
            <div className="toggle-row">
              <div>
                <strong>Messages importants</strong>
                <span>Me prévenir dès qu’un message change mon planning ou demande une action.</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.alertImportant}
                aria-label="Alertes des messages importants"
                className={`switch ${settings.alertImportant ? 'is-on' : ''}`}
                onClick={() => update({ alertImportant: !settings.alertImportant })}
              />
            </div>
            <div className="toggle-row">
              <div>
                <strong>Rappel du sac</strong>
                <span>Me proposer de préparer mon sac la veille, à 20h.</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.bagReminder}
                aria-label="Rappel pour préparer le sac"
                className={`switch ${settings.bagReminder ? 'is-on' : ''}`}
                onClick={() => update({ bagReminder: !settings.bagReminder })}
              />
            </div>
          </div>
        </section>
      </div>

      <div className="settings-reset">
        <div>
          <strong>Fermer ma session</strong>
          <p>Cap efface la session et les données Pronote chargées. Tes réglages de trajet restent enregistrés.</p>
        </div>
        <button type="button" className="btn btn-ghost btn-reset" onClick={onLogout}>
          <LogOut size={15} /> Se déconnecter
        </button>
      </div>
    </div>
  );
}
