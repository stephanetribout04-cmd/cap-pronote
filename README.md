# Cap.

Organiseur Pronote (React + Express) : emploi du temps, devoirs, notes, messages et assistant.

## Lancer

```bash
npm install
npm run build
npm start
```

Le serveur écoute sur le port `PORT` (3000 par défaut) : http://localhost:3000

## Tests

```bash
npm test
```

## Structure

- `src/` : interface React (Vite)
- `server/` : API Express (session, client Pronote, sécurité)
- `server/tests/` : tests

## Hébergement

Le serveur Express doit tourner sur un hôte Node.js (GitHub Pages ne peut pas l'exécuter). Aucun identifiant Pronote n'est stocké dans le dépôt : la connexion se fait dans l'application.

### Render (gratuit, sans carte bancaire)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/stephanetribout04-cmd/cap-pronote)

1. Clique sur le bouton, connecte-toi avec GitHub et valide le Blueprint (`render.yaml`).
2. Render construit et démarre l'application : tu obtiens une adresse `https://cap-pronote-xxxx.onrender.com`, ouvrable sur téléphone.
3. Le service gratuit s'endort après 15 minutes sans visite. La première page peut prendre environ une minute à revenir, et il faut se reconnecter à Pronote.

L'application fonctionne sur téléphone : la page s'adapte à l'écran et la connexion reste active 30 minutes.
