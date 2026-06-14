const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const cors = require("cors");
const multer = require("multer");

const app = express();
const port = Number(process.env.PORT || 3000);
const clientKey = process.env.TIKTOK_CLIENT_KEY || "";
const clientSecret = process.env.TIKTOK_CLIENT_SECRET || "";
const redirectUri = process.env.TIKTOK_REDIRECT_URI || "";
const appUrl = process.env.APP_URL || "*";
const dataDirectory = process.env.DATA_DIR || path.join(__dirname, "data");
const connectionFile = path.join(dataDirectory, "tiktok-connection.json");
const pendingStates = new Map();

fs.mkdirSync(dataDirectory, { recursive: true });

app.use(cors({ origin: appUrl === "*" ? true : appUrl }));
app.use(express.json({ limit: "1mb" }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 500 * 1024 * 1024 },
  fileFilter: (_request, file, callback) => {
    const allowed = ["video/mp4", "video/quicktime", "video/webm"];
    callback(
      allowed.includes(file.mimetype) ? null : new Error("Format vidéo non accepté"),
      allowed.includes(file.mimetype),
    );
  },
});

function configurationReady() {
  return Boolean(clientKey && clientSecret && redirectUri);
}

function readConnection() {
  try {
    return JSON.parse(fs.readFileSync(connectionFile, "utf8"));
  } catch {
    return null;
  }
}

function saveConnection(connection) {
  fs.writeFileSync(connectionFile, JSON.stringify(connection, null, 2), {
    mode: 0o600,
  });
}

function sendPage(response, status, title, message) {
  response.status(status).send(`<!doctype html>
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

async function tokenRequest(parameters) {
  const response = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(parameters),
  });
  const data = await response.json();
  if (!response.ok || data.error) {
    throw new Error(data.error_description || data.error || "Demande TikTok refusée");
  }
  return data;
}

async function activeConnection() {
  let connection = readConnection();
  if (!connection) throw new Error("Compte TikTok non connecté");

  if (connection.expiresAt > Date.now() + 5 * 60 * 1000) return connection;

  const tokens = await tokenRequest({
    client_key: clientKey,
    client_secret: clientSecret,
    grant_type: "refresh_token",
    refresh_token: connection.refreshToken,
  });

  connection = {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    openId: tokens.open_id,
    scope: tokens.scope,
    expiresAt: Date.now() + Number(tokens.expires_in || 0) * 1000,
    refreshExpiresAt: Date.now() + Number(tokens.refresh_expires_in || 0) * 1000,
  };
  saveConnection(connection);
  return connection;
}

async function tiktokRequest(endpoint, connection, body) {
  const response = await fetch(`https://open.tiktokapis.com${endpoint}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${connection.accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify(body || {}),
  });
  const data = await response.json();
  if (!response.ok || (data.error && data.error.code !== "ok")) {
    throw new Error(data.error?.message || data.error?.code || "TikTok a refusé la demande");
  }
  return data.data;
}

app.get("/", (_request, response) => {
  response.json({
    service: "Sortie Studio API",
    status: "online",
    configured: configurationReady(),
    tiktokConnected: Boolean(readConnection()),
  });
});

app.get("/health", (_request, response) => {
  response.json({ ok: true });
});

app.get("/auth/tiktok", (_request, response) => {
  if (!configurationReady()) {
    return sendPage(
      response,
      503,
      "Configuration incomplète",
      "Ajoute les variables TikTok dans Render avant de connecter ton compte.",
    );
  }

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
  response.redirect(authorizationUrl.toString());
});

app.get("/auth/tiktok/callback", async (request, response) => {
  const { code, state, error } = request.query;
  const createdAt = pendingStates.get(state);
  pendingStates.delete(state);

  if (error) {
    return sendPage(response, 400, "Connexion refusée", "TikTok n’a pas autorisé la connexion.");
  }
  if (!code || !state || !createdAt || createdAt < Date.now() - 10 * 60 * 1000) {
    return sendPage(response, 400, "Lien invalide", "La demande a expiré ou ne correspond pas.");
  }

  try {
    const tokens = await tokenRequest({
      client_key: clientKey,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
    });
    saveConnection({
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      openId: tokens.open_id,
      scope: tokens.scope,
      expiresAt: Date.now() + Number(tokens.expires_in || 0) * 1000,
      refreshExpiresAt: Date.now() + Number(tokens.refresh_expires_in || 0) * 1000,
    });
    return sendPage(
      response,
      200,
      "TikTok est connecté",
      "L’autorisation a réussi. Les clés restent sur le serveur.",
    );
  } catch (errorDuringExchange) {
    console.error(errorDuringExchange);
    return sendPage(
      response,
      502,
      "Connexion impossible",
      "TikTok a refusé l’échange. Vérifie les adresses et les clés dans Render.",
    );
  }
});

app.get("/auth/status", async (_request, response) => {
  try {
    const connection = await activeConnection();
    response.json({
      configured: configurationReady(),
      connected: true,
      openId: connection.openId,
    });
  } catch {
    response.json({
      configured: configurationReady(),
      connected: false,
      openId: null,
    });
  }
});

app.get("/tiktok/creator", async (_request, response) => {
  try {
    const connection = await activeConnection();
    const creator = await tiktokRequest(
      "/v2/post/publish/creator_info/query/",
      connection,
      {},
    );
    response.json(creator);
  } catch (error) {
    response.status(400).json({ error: error.message });
  }
});

app.post("/tiktok/publish", upload.single("video"), async (request, response) => {
  try {
    if (!request.file) throw new Error("Ajoute une vidéo");
    if (request.body.consent !== "true") {
      throw new Error("La validation explicite est obligatoire avant publication");
    }

    const connection = await activeConnection();
    const creator = await tiktokRequest(
      "/v2/post/publish/creator_info/query/",
      connection,
      {},
    );
    const privacyLevel = request.body.privacyLevel;

    if (!creator.privacy_level_options.includes(privacyLevel)) {
      throw new Error("Ce niveau de confidentialité n’est pas disponible sur ce compte");
    }

    const fileSize = request.file.size;
    const initData = await tiktokRequest(
      "/v2/post/publish/video/init/",
      connection,
      {
        post_info: {
          title: String(request.body.caption || "").slice(0, 2200),
          privacy_level: privacyLevel,
          disable_duet: request.body.disableDuet === "true",
          disable_comment: request.body.disableComment === "true",
          disable_stitch: request.body.disableStitch === "true",
          brand_content_toggle: false,
          brand_organic_toggle: false,
          is_aigc: true,
        },
        source_info: {
          source: "FILE_UPLOAD",
          video_size: fileSize,
          chunk_size: fileSize,
          total_chunk_count: 1,
        },
      },
    );

    const uploadResponse = await fetch(initData.upload_url, {
      method: "PUT",
      headers: {
        "Content-Type": request.file.mimetype,
        "Content-Length": String(fileSize),
        "Content-Range": `bytes 0-${fileSize - 1}/${fileSize}`,
      },
      body: request.file.buffer,
    });

    if (!uploadResponse.ok) {
      throw new Error(`L’envoi de la vidéo a échoué (${uploadResponse.status})`);
    }

    response.json({
      ok: true,
      publishId: initData.publish_id,
      message: "Vidéo envoyée à TikTok pour traitement",
    });
  } catch (error) {
    response.status(400).json({ error: error.message });
  }
});

app.get("/tiktok/status/:publishId", async (request, response) => {
  try {
    const connection = await activeConnection();
    const status = await tiktokRequest(
      "/v2/post/publish/status/fetch/",
      connection,
      { publish_id: request.params.publishId },
    );
    response.json(status);
  } catch (error) {
    response.status(400).json({ error: error.message });
  }
});

app.use((error, _request, response, _next) => {
  response.status(400).json({ error: error.message || "Demande impossible" });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`Sortie Studio API active sur le port ${port}`);
});
