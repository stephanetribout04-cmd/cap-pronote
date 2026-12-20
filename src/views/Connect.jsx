import { useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlarmClock,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Backpack,
  Check,
  Eye,
  EyeOff,
  Inbox,
  Info,
  KeyRound,
  LoaderCircle,
  QrCode,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

const DEFAULT_ACADEMY = 'Académie de Lille';

async function postJson(path, body) {
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok || !payload?.ok) {
    const error = new Error(payload?.message || 'Une erreur est survenue. Réessaie.');
    error.code = payload?.code || 'unknown';
    throw error;
  }
  return payload;
}

const POINTS = [
  {
    icon: AlarmClock,
    title: 'Heure de départ',
    text: 'Calculée avec ton trajet et ta marge de sécurité.',
  },
  {
    icon: Backpack,
    title: 'Sac prêt',
    text: 'Les cahiers et affaires utiles pour chaque cours.',
  },
  {
    icon: Sparkles,
    title: 'Devoirs triés',
    text: 'Ce qui compte d’abord, ce qui peut attendre.',
  },
  {
    icon: Inbox,
    title: 'Messages importants',
    text: 'Un tri clair dans ta messagerie Pronote.',
  },
];

export default function Connect({ onConnected }) {
  const [academie, setAcademie] = useState(DEFAULT_ACADEMY);
  const [url, setUrl] = useState('');
  const [report, setReport] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');

  const [method, setMethod] = useState('password');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [qrPayload, setQrPayload] = useState(null);
  const [qrError, setQrError] = useState('');
  const [pin, setPin] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState('');
  const fileInputRef = useRef(null);

  const verify = async (event) => {
    event.preventDefault();
    if (verifying) return;
    setVerifyError('');
    setConnectError('');
    if (!url.trim()) {
      setVerifyError('Entre l’adresse de ton Pronote.');
      return;
    }
    setVerifying(true);
    try {
      const result = await postJson('/api/verify', { academie, url });
      setReport(result);
      setUrl(result.url || url);
      setMethod(result.ent ? 'qr' : 'password');
    } catch (error) {
      setReport(null);
      setVerifyError(error.message);
    } finally {
      setVerifying(false);
    }
  };

  const changeSchool = () => {
    setReport(null);
    setVerifyError('');
    setConnectError('');
    setQrPayload(null);
    setQrError('');
    setPin('');
    setPassword('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleQrFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setQrError('');
    setConnectError('');
    setQrPayload(null);
    if (file.size > 8 * 1024 * 1024) {
      setQrError('Image trop lourde (8 Mo maximum).');
      return;
    }
    if (!/^image\/(png|jpeg|webp|gif|bmp)$/.test(file.type)) {
      setQrError('Choisis une image PNG, JPG ou WebP.');
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(bitmap, 0, 0, width, height);
      bitmap.close?.();
      const imageData = context.getImageData(0, 0, width, height);
      const decoded = jsQR(imageData.data, width, height, { inversionAttempts: 'attemptBoth' });
      let parsed = null;
      try {
        parsed = decoded?.data ? JSON.parse(decoded.data) : null;
      } catch {
        parsed = null;
      }
      if (!parsed || typeof parsed.url !== 'string' || typeof parsed.jeton !== 'string' || typeof parsed.login !== 'string') {
        setQrError('QR code Pronote introuvable sur cette image. Prends une capture nette du QR code affiché par Pronote.');
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
      setQrPayload({ url: parsed.url, jeton: parsed.jeton, login: parsed.login });
    } catch {
      setQrError('Impossible de lire cette image. Réessaie avec une capture du QR code Pronote.');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const connectPassword = async (event) => {
    event.preventDefault();
    if (connecting || !report) return;
    setConnectError('');
    if (!username.trim() || !password) {
      setConnectError('Renseigne ton identifiant et ton mot de passe Pronote.');
      return;
    }
    setConnecting(true);
    try {
      const result = await postJson('/api/login', { academie, url: report.url, username, password });
      setPassword('');
      onConnected(result);
    } catch (error) {
      setConnectError(error.message);
    } finally {
      setConnecting(false);
    }
  };

  const connectQr = async (event) => {
    event.preventDefault();
    if (connecting || !report) return;
    setConnectError('');
    if (!qrPayload) {
      setConnectError('Ajoute d’abord la capture de ton QR code Pronote.');
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setConnectError('Entre le code de vérification à 4 chiffres.');
      return;
    }
    setConnecting(true);
    try {
      const result = await postJson('/api/login/qr', { academie, url: report.url, qr: qrPayload, pin });
      setPin('');
      onConnected(result);
    } catch (error) {
      setConnectError(error.message);
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div className="connect-shell">
      <div className="connect-grid">
        <section className="connect-hero">
          <div className="connect-brand">
            <span className="brand-mark">
              <Sparkles size={20} strokeWidth={2.4} />
            </span>
            <span className="connect-brand-name">
              cap<span>.</span>
            </span>
          </div>

          <p className="connect-kicker">Ton Pronote, en clair.</p>
          <h1>
            Ton vrai Pronote, <em>enfin lisible.</em>
          </h1>
          <p className="connect-lead">
            Connecte ton compte Pronote. Cap lit ton emploi du temps, tes devoirs et tes messages. Ensuite, il te dit
            quoi réviser, quand partir et quoi mettre dans ton sac.
          </p>

          <ul className="connect-points">
            {POINTS.map((point) => {
              const Icon = point.icon;
              return (
                <li key={point.title}>
                  <span>
                    <Icon size={17} />
                  </span>
                  <div>
                    <strong>{point.title}</strong>
                    <p>{point.text}</p>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="connect-security">
            <ShieldCheck size={17} />
            <p>
              Tes identifiants ne sont jamais enregistrés dans le navigateur. La session se ferme après 30 minutes
              sans activité.
            </p>
          </div>
        </section>

        <section className="connect-card">
          {!report ? (
            <form className="connect-step" onSubmit={verify} noValidate>
              <p className="connect-step-label">Étape 1 · Ton établissement</p>
              <h2>On vérifie d’abord ton Pronote.</h2>
              <p className="connect-step-sub">
                Indique ton académie et l’adresse Pronote de ton lycée ou de ton collège.
              </p>

              <label className="form-field">
                <span>Académie</span>
                <input
                  type="text"
                  value={academie}
                  onChange={(event) => setAcademie(event.target.value)}
                  placeholder="Académie de Lille"
                  autoComplete="off"
                  maxLength={80}
                />
              </label>

              <label className="form-field">
                <span>Adresse Pronote</span>
                <input
                  type="url"
                  inputMode="url"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  placeholder="https://0123456a.index-education.net/pronote/"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={500}
                />
              </label>

              <p className="connect-hint">
                L’adresse se termine souvent par <code>index-education.net/pronote/</code>. Ton établissement te l’a
                communiquée avec tes identifiants.
              </p>

              {verifyError && (
                <div className="connect-alert" role="alert">
                  <AlertCircle size={16} />
                  <p>{verifyError}</p>
                </div>
              )}

              <button type="submit" className="btn btn-dark connect-submit" disabled={verifying}>
                {verifying ? (
                  <>
                    <LoaderCircle size={16} className="spin" /> Vérification…
                  </>
                ) : (
                  <>
                    Vérifier mon établissement <ArrowRight size={15} />
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="connect-step">
              <p className="connect-step-label">Étape 2 · Connexion</p>

              <div className="connect-school">
                <div>
                  <strong>{report.school || 'Pronote'}</strong>
                  <span>{report.version ? `Pronote · version ${report.version}` : 'Pronote'}</span>
                </div>
                <button type="button" className="link-btn" onClick={changeSchool}>
                  <ArrowLeft size={14} /> Changer
                </button>
              </div>

              <ul className="connect-checks">
                {report.checks.map((check) => (
                  <li key={check.id} className={`connect-check is-${check.status}`}>
                    <span className="connect-check-icon">{check.status === 'ok' ? <Check size={13} /> : <Info size={13} />}</span>
                    <div>
                      <strong>{check.label}</strong>
                      <p>{check.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="connect-tabs" role="tablist" aria-label="Méthode de connexion">
                <button
                  type="button"
                  role="tab"
                  aria-selected={method === 'password'}
                  className={`connect-tab ${method === 'password' ? 'is-active' : ''}`}
                  onClick={() => {
                    setMethod('password');
                    setConnectError('');
                  }}
                >
                  <KeyRound size={15} /> Identifiants Pronote
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={method === 'qr'}
                  className={`connect-tab ${method === 'qr' ? 'is-active' : ''}`}
                  onClick={() => {
                    setMethod('qr');
                    setConnectError('');
                  }}
                >
                  <QrCode size={15} /> QR code ENT
                </button>
              </div>

              {method === 'password' ? (
                <form className="connect-form" onSubmit={connectPassword} noValidate>
                  <label className="form-field">
                    <span>Identifiant Pronote</span>
                    <input
                      type="text"
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      autoComplete="username"
                      placeholder="Ton identifiant Pronote"
                      spellCheck={false}
                      maxLength={120}
                    />
                  </label>

                  <label className="form-field">
                    <span>Mot de passe Pronote</span>
                    <span className="connect-password">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        autoComplete="current-password"
                        placeholder="Ton mot de passe Pronote"
                        maxLength={256}
                      />
                      <button
                        type="button"
                        className="connect-eye"
                        onClick={() => setShowPassword((value) => !value)}
                        aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </span>
                  </label>

                  <p className="connect-hint">
                    Utilise tes identifiants <strong>Pronote</strong> (ou ceux remis par ton établissement), pas ton mot
                    de passe ENT. Si ton établissement passe par l’ENT, choisis « QR code ENT ».
                  </p>

                  {connectError && (
                    <div className="connect-alert" role="alert">
                      <AlertCircle size={16} />
                      <p>{connectError}</p>
                    </div>
                  )}

                  <button type="submit" className="btn btn-dark connect-submit" disabled={connecting}>
                    {connecting ? (
                      <>
                        <LoaderCircle size={16} className="spin" /> Connexion…
                      </>
                    ) : (
                      <>
                        Se connecter à Pronote <ArrowRight size={15} />
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <form className="connect-form" onSubmit={connectQr} noValidate>
                  <div className="connect-qr-steps">
                    <p>
                      <strong>Ton établissement passe par l’ENT ?</strong> Cap ne te demande jamais ton mot de passe
                      ENT. La méthode propre et fiable est la liaison par QR code, comme l’application mobile Pronote.
                    </p>
                    <ol>
                      <li>Connecte-toi à ton ENT (EduConnect) dans un autre onglet, puis ouvre Pronote.</li>
                      <li>Dans Pronote, clique sur l’icône QR code en haut de la page.</li>
                      <li>Choisis un code à 4 chiffres, puis clique sur « Générer le QR code ».</li>
                      <li>Prends une capture du QR code et ajoute-la ici.</li>
                    </ol>
                  </div>

                  <label className="form-field">
                    <span>Capture du QR code Pronote</span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
                      onChange={handleQrFile}
                      className="connect-file"
                    />
                  </label>

                  {qrPayload && (
                    <div className="connect-qr-ok" role="status">
                      <Check size={14} /> QR code lu. Entre maintenant le code à 4 chiffres.
                    </div>
                  )}

                  {qrError && (
                    <div className="connect-alert" role="alert">
                      <AlertCircle size={16} />
                      <p>{qrError}</p>
                    </div>
                  )}

                  <label className="form-field">
                    <span>Code de vérification (4 chiffres)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={4}
                      value={pin}
                      onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="1234"
                      autoComplete="one-time-code"
                    />
                  </label>

                  {connectError && (
                    <div className="connect-alert" role="alert">
                      <AlertCircle size={16} />
                      <p>{connectError}</p>
                    </div>
                  )}

                  <button type="submit" className="btn btn-dark connect-submit" disabled={connecting}>
                    {connecting ? (
                      <>
                        <LoaderCircle size={16} className="spin" /> Liaison…
                      </>
                    ) : (
                      <>
                        Lier mon compte Pronote <ArrowRight size={15} />
                      </>
                    )}
                  </button>
                </form>
              )}

              <p className="connect-note">
                <ShieldCheck size={13} /> Cap lit tes données en lecture seule. Il ne modifie rien dans Pronote.
              </p>
            </div>
          )}
        </section>
      </div>

      <footer className="connect-foot">
        Cap · Ton Pronote, en clair. · Connexion via l’interface interne de Pronote, non officielle.
      </footer>
    </div>
  );
}
