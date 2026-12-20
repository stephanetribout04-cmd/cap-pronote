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
