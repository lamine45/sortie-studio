const http = require("node:http");
const crypto = require("node:crypto");
const { URL, URLSearchParams } = require("node:url");

const port = Number(process.env.PORT || 3000);
const clientKey = process.env.TIKTOK_CLIENT_KEY || "";
const clientSecret = process.env.TIKTOK_CLIENT_SECRET || "";
const redirectUri = process.env.TIKTOK_REDIRECT_URI || "";
const appUrl = process.env.APP_URL || "*";

const pendingStates = new Map();
let tiktokConnection = null;

function sendJson(response, status, payload) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": appUrl,
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  });
  response.end(JSON.stringify(payload));
}

function sendHtml(response, status, title, message) {
  response.writeHead(status, { "Content-Type": "text/html; charset=utf-8" });
  response.end(`<!doctype html>
<html lang="fr">
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <body style="font-family:system-ui;max-width:640px;margin:80px auto;padding:24px">
    <h1>${title}</h1>
    <p>${message}</p>
    <p>Tu peux fermer cette fenêtre et retourner dans Sortie Studio.</p>
  </body>
</html>`);
}

function configurationReady() {
  return Boolean(clientKey && clientSecret && redirectUri);
}

function cleanExpiredStates() {
  const expiration = Date.now() - 10 * 60 * 1000;
  for (const [state, createdAt] of pendingStates) {
    if (createdAt < expiration) pendingStates.delete(state);
  }
}

async function exchangeCode(code) {
  const body = new URLSearchParams({
    client_key: clientKey,
    client_secret: clientSecret,
    code,
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
  });

  const response = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = await response.json();
  if (!response.ok || data.error) {
    throw new Error(data.error_description || data.error || "Échange TikTok refusé");
  }
  return data;
}

async function requestHandler(request, response) {
  if (request.method === "OPTIONS") {
    response.writeHead(204, {
      "Access-Control-Allow-Origin": appUrl,
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    });
    return response.end();
  }

  const url = new URL(request.url, `http://${request.headers.host}`);

  if (request.method === "GET" && url.pathname === "/") {
    return sendJson(response, 200, {
      service: "Sortie Studio API",
      status: "online",
      configured: configurationReady(),
      tiktokConnected: Boolean(tiktokConnection),
    });
  }

  if (request.method === "GET" && url.pathname === "/health") {
    return sendJson(response, 200, { ok: true });
  }

  if (request.method === "GET" && url.pathname === "/auth/tiktok") {
    if (!configurationReady()) {
      return sendHtml(
        response,
        503,
        "Configuration incomplète",
        "Ajoute les trois variables TikTok dans Render avant de connecter ton compte.",
      );
    }

    cleanExpiredStates();
    const state = crypto.randomBytes(24).toString("hex");
    pendingStates.set(state, Date.now());
    const authorizationUrl = new URL("https://www.tiktok.com/v2/auth/authorize/");
    authorizationUrl.search = new URLSearchParams({
      client_key: clientKey,
      scope: "user.info.basic,video.publish",
      response_type: "code",
      redirect_uri: redirectUri,
      state,
    }).toString();
    response.writeHead(302, { Location: authorizationUrl.toString() });
    return response.end();
  }

  if (request.method === "GET" && url.pathname === "/auth/tiktok/callback") {
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const error = url.searchParams.get("error");

    if (error) {
      return sendHtml(response, 400, "Connexion refusée", "TikTok n’a pas autorisé la connexion.");
    }
    if (!code || !state || !pendingStates.has(state)) {
      return sendHtml(response, 400, "Lien invalide", "La demande a expiré ou ne correspond pas.");
    }

    pendingStates.delete(state);
    try {
      const tokens = await exchangeCode(code);
      tiktokConnection = {
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        openId: tokens.open_id,
        expiresAt: Date.now() + Number(tokens.expires_in || 0) * 1000,
      };
      return sendHtml(
        response,
        200,
        "TikTok est connecté",
        "L’autorisation a réussi. Les clés restent sur le serveur.",
      );
    } catch (exchangeError) {
      console.error(exchangeError);
      return sendHtml(
        response,
        502,
        "Connexion impossible",
        "TikTok a refusé l’échange. Vérifie les adresses et les clés dans Render.",
      );
    }
  }

  if (request.method === "GET" && url.pathname === "/auth/status") {
    return sendJson(response, 200, {
      configured: configurationReady(),
      connected: Boolean(tiktokConnection),
      openId: tiktokConnection?.openId || null,
    });
  }

  return sendJson(response, 404, { error: "Route introuvable" });
}

http.createServer(requestHandler).listen(port, "0.0.0.0", () => {
  console.log(`Sortie Studio API active sur le port ${port}`);
});
