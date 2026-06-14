# Sortie Studio API

Serveur OAuth minimal pour connecter un compte TikTok à Sortie Studio.

## Déploiement Render

Créer un dépôt GitHub contenant ce dossier, puis créer un **Web Service** Render :

- Runtime : `Node`
- Build Command : `npm install`
- Start Command : `npm start`
- Root Directory : `api` si le dépôt contient toute l’application

Ajouter les variables d’environnement suivantes dans Render :

- `TIKTOK_CLIENT_KEY`
- `TIKTOK_CLIENT_SECRET`
- `TIKTOK_REDIRECT_URI`
- `APP_URL`

L’adresse de redirection doit être exactement :

```text
https://NOM-DU-SERVICE.onrender.com/auth/tiktok/callback
```

La même adresse doit être enregistrée dans l’application TikTok Developer.

## Vérification

Après le déploiement, ouvrir :

```text
https://NOM-DU-SERVICE.onrender.com/health
```

Le serveur doit répondre avec `{"ok":true}`.

## Sécurité

Ne jamais placer le `TIKTOK_CLIENT_SECRET` dans l’application web, GitHub ou une conversation. Il doit être enregistré uniquement dans les variables secrètes Render.
