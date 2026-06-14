const STORAGE_KEY = "sortie-studio-project";

const state = {
  step: 1,
  audioName: "",
  coverName: "",
  coverDataUrl: "",
  tiktokEndpoint: "",
};

const form = document.querySelector("#releaseForm");
const steps = [...document.querySelectorAll(".step")];
const panels = [...document.querySelectorAll(".panel")];
const previousButton = document.querySelector("#previousStep");
const nextButton = document.querySelector("#nextStep");
const toast = document.querySelector("#toast");

const fieldIds = [
  "title",
  "artist",
  "language",
  "genre",
  "commercialRights",
  "releaseDate",
  "label",
  "songwriter",
  "explicit",
  "lyrics",
  "hook",
  "caption",
  "hashtags",
];

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(showToast.timeout);
  showToast.timeout = window.setTimeout(() => toast.classList.remove("show"), 2600);
}

function setStep(step) {
  state.step = Math.max(1, Math.min(4, step));
  steps.forEach((item) => {
    item.classList.toggle("active", Number(item.dataset.step) === state.step);
  });
  panels.forEach((panel) => {
    panel.classList.toggle("active", Number(panel.dataset.panel) === state.step);
  });
  previousButton.disabled = state.step === 1;
  nextButton.hidden = state.step === 4;
  if (state.step === 4) updateSummary();
  document.querySelector(".steps").scrollIntoView({ behavior: "smooth", block: "start" });
}

function getFieldValue(id) {
  const field = document.querySelector(`#${id}`);
  return field.type === "checkbox" ? field.checked : field.value.trim();
}

function collectProject() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    audioName: state.audioName,
    coverName: state.coverName,
    coverDataUrl: state.coverDataUrl,
    tiktokEndpoint: state.tiktokEndpoint,
    fields: Object.fromEntries(fieldIds.map((id) => [id, getFieldValue(id)])),
  };
}

function saveProject(showMessage = true) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(collectProject()));
  if (showMessage) showToast("Projet sauvegardé sur cet appareil.");
}

function applyProject(project) {
  if (!project) return;
  state.audioName = project.audioName || "";
  state.coverName = project.coverName || "";
  state.coverDataUrl = project.coverDataUrl || "";
  state.tiktokEndpoint = project.tiktokEndpoint || "";

  Object.entries(project.fields || {}).forEach(([id, value]) => {
    const field = document.querySelector(`#${id}`);
    if (!field) return;
    if (field.type === "checkbox") field.checked = Boolean(value);
    else field.value = value;
  });

  if (state.audioName) document.querySelector("#audioLabel").textContent = state.audioName;
  if (state.coverDataUrl) setCoverPreview(state.coverDataUrl);
  document.querySelector("#apiEndpoint").value = state.tiktokEndpoint;
  updateLivePreview();
}

function setCoverPreview(dataUrl) {
  const coverDrop = document.querySelector("#coverDrop");
  coverDrop.style.backgroundImage = `url("${dataUrl}")`;
  coverDrop.classList.add("has-cover");
  document.querySelector("#coverLabel").textContent = state.coverName || "Pochette ajoutée";
  const phoneCover = document.querySelector("#phoneCover");
  phoneCover.src = dataUrl;
  phoneCover.hidden = false;
}

function updateLivePreview() {
  const title = document.querySelector("#title").value.trim();
  const artist = document.querySelector("#artist").value.trim();
  document.querySelector("#previewTitle").textContent = title || "Titre du morceau";
  document.querySelector("#previewArtist").textContent = artist
    ? `@${artist.replace(/\s+/g, "").toLowerCase()}`
    : "@artiste";
}

function apiEndpoint() {
  return state.tiktokEndpoint.replace(/\/+$/, "");
}

async function loadTikTokCreator() {
  if (!state.tiktokEndpoint) return;
  const connectButton = document.querySelector("#connectTikTok");
  try {
    const statusResponse = await fetch(`${apiEndpoint()}/auth/status`);
    const status = await statusResponse.json();
    if (!status.connected) {
      connectButton.textContent = "Connecter";
      return;
    }

    const creatorResponse = await fetch(`${apiEndpoint()}/tiktok/creator`);
    const creator = await creatorResponse.json();
    if (!creatorResponse.ok) throw new Error(creator.error);

    const privacy = document.querySelector("#privacyLevel");
    privacy.innerHTML = "";
    const labels = {
      PUBLIC_TO_EVERYONE: "Public",
      MUTUAL_FOLLOW_FRIENDS: "Amis mutuels",
      FOLLOWER_OF_CREATOR: "Abonnés",
      SELF_ONLY: "Moi uniquement",
    };
    creator.privacy_level_options.forEach((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = labels[value] || value;
      privacy.append(option);
    });
    privacy.disabled = false;
    document.querySelector("#disableComments").disabled = creator.comment_disabled;
    document.querySelector("#disableDuet").disabled = creator.duet_disabled;
    document.querySelector("#disableStitch").disabled = creator.stitch_disabled;
    connectButton.textContent = `@${creator.creator_username || "connecté"}`;
    showToast("Compte TikTok connecté.");
  } catch {
    connectButton.textContent = "Reconnecter";
  }
}

function setCheck(id, passed) {
  const element = document.querySelector(`#${id}`);
  element.textContent = passed ? "✓" : "–";
  element.classList.toggle("ok", passed);
}

function updateSummary() {
  const project = collectProject();
  const fields = project.fields;
  const trackReady = Boolean(project.audioName && fields.title && fields.artist);
  const rightsReady = fields.commercialRights;
  const distroReady = Boolean(fields.releaseDate && fields.songwriter && state.coverName);
  const tiktokReady = Boolean(fields.caption && fields.hashtags);

  document.querySelector("#summaryTrack").textContent = trackReady
    ? `${fields.title} — ${fields.artist}`
    : "Ajoute l’audio, le titre et l’artiste";
  document.querySelector("#summaryRights").textContent = rightsReady
    ? "Droits Pro / Premier confirmés"
    : "Confirmation nécessaire";
  document.querySelector("#summaryDistro").textContent = distroReady
    ? "Métadonnées principales complètes"
    : "Date, auteur et pochette nécessaires";
  document.querySelector("#summaryTikTok").textContent = tiktokReady
    ? state.tiktokEndpoint
      ? "Contenu prêt, serveur configuré"
      : "Contenu prêt, connexion à configurer"
    : "Description et hashtags nécessaires";

  setCheck("trackCheck", trackReady);
  setCheck("rightsCheck", rightsReady);
  setCheck("distroCheck", distroReady);
  setCheck("tiktokCheck", tiktokReady);
}

function validateCurrentStep() {
  if (state.step !== 1) return true;
  const title = document.querySelector("#title");
  const artist = document.querySelector("#artist");
  if (!title.value.trim() || !artist.value.trim()) {
    showToast("Ajoute au moins le titre et le nom d’artiste.");
    (!title.value.trim() ? title : artist).focus();
    return false;
  }
  return true;
}

function exportPackage() {
  const project = collectProject();
  const title = project.fields.title || "nouvelle-sortie";
  const safeName = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .toLowerCase();

  const packageData = {
    release: {
      title: project.fields.title,
      artist: project.fields.artist,
      language: project.fields.language,
      genre: project.fields.genre,
      releaseDate: project.fields.releaseDate,
      label: project.fields.label || "Indépendant",
      songwriter: project.fields.songwriter,
      explicit: project.fields.explicit,
      lyrics: project.fields.lyrics,
      audioFile: project.audioName,
      coverFile: project.coverName,
      commercialRightsConfirmed: project.fields.commercialRights,
    },
    tiktok: {
      hook: project.fields.hook,
      caption: project.fields.caption,
      hashtags: project.fields.hashtags,
      automationServerConfigured: Boolean(project.tiktokEndpoint),
    },
    checklist: [
      "Vérifier une dernière fois les droits et les paroles",
      "Téléverser l’audio et la pochette sur DistroKid",
      "Recopier les métadonnées de cette fiche",
      "Sélectionner TikTok parmi les plateformes de distribution",
      "Publier le contenu vertical après validation de la sortie",
    ],
    exportedAt: new Date().toISOString(),
  };

  const blob = new Blob([JSON.stringify(packageData, null, 2)], {
    type: "application/json",
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${safeName || "sortie"}-dossier.json`;
  link.click();
  URL.revokeObjectURL(link.href);
  document.querySelector("#exportNote").textContent =
    "Le fichier contient les métadonnées et la checklist de publication.";
  saveProject(false);
  showToast("Dossier de sortie exporté.");
}

steps.forEach((step) => {
  step.addEventListener("click", () => setStep(Number(step.dataset.step)));
});

previousButton.addEventListener("click", () => setStep(state.step - 1));
nextButton.addEventListener("click", () => {
  if (validateCurrentStep()) setStep(state.step + 1);
});

document.querySelector("#audioInput").addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (!file) return;
  state.audioName = file.name;
  document.querySelector("#audioLabel").textContent = file.name;
  const player = document.querySelector("#audioPlayer");
  player.src = URL.createObjectURL(file);
  player.hidden = false;
  showToast("Audio ajouté.");
});

document.querySelector("#coverInput").addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (!file) return;
  state.coverName = file.name;
  const reader = new FileReader();
  reader.onload = () => {
    state.coverDataUrl = reader.result;
    setCoverPreview(reader.result);
    showToast("Pochette ajoutée.");
  };
  reader.readAsDataURL(file);
});

["title", "artist"].forEach((id) => {
  document.querySelector(`#${id}`).addEventListener("input", updateLivePreview);
});

form.addEventListener("input", () => {
  window.clearTimeout(form.saveTimeout);
  form.saveTimeout = window.setTimeout(() => saveProject(false), 450);
});

document.querySelector("#saveProject").addEventListener("click", () => saveProject());
document.querySelector("#exportPackage").addEventListener("click", exportPackage);

const setupDialog = document.querySelector("#setupDialog");
document.querySelector("#connectTikTok").addEventListener("click", () => {
  if (state.tiktokEndpoint) {
    const endpoint = state.tiktokEndpoint.replace(/\/+$/, "");
    window.open(`${endpoint}/auth/tiktok`, "_blank", "noopener,noreferrer");
    return;
  }
  setupDialog.showModal();
});
document.querySelector("#closeDialog").addEventListener("click", () => setupDialog.close());
document.querySelector("#saveEndpoint").addEventListener("click", () => {
  state.tiktokEndpoint = document.querySelector("#apiEndpoint").value.trim();
  saveProject(false);
  setupDialog.close();
  loadTikTokCreator();
  showToast(
    state.tiktokEndpoint
      ? "Serveur TikTok enregistré."
      : "Configuration laissée en attente.",
  );
});

document.querySelector("#publishTikTok").addEventListener("click", async () => {
  const status = document.querySelector("#publishStatus");
  const video = document.querySelector("#tiktokVideo").files[0];
  const consent = document.querySelector("#publishConsent").checked;
  const privacyLevel = document.querySelector("#privacyLevel").value;

  if (!state.tiktokEndpoint) return showToast("Configure d’abord ton serveur Render.");
  if (!video) return showToast("Ajoute la vidéo verticale à publier.");
  if (!privacyLevel) return showToast("Connecte TikTok et choisis la visibilité.");
  if (!consent) return showToast("Confirme la publication avant l’envoi.");

  const caption = [
    document.querySelector("#caption").value.trim(),
    document.querySelector("#hashtags").value.trim(),
  ].filter(Boolean).join("\n\n");
  const data = new FormData();
  data.append("video", video);
  data.append("caption", caption);
  data.append("privacyLevel", privacyLevel);
  data.append("disableComment", document.querySelector("#disableComments").checked);
  data.append("disableDuet", document.querySelector("#disableDuet").checked);
  data.append("disableStitch", document.querySelector("#disableStitch").checked);
  data.append("consent", "true");

  status.textContent = "Envoi de la vidéo à TikTok…";
  try {
    const response = await fetch(`${apiEndpoint()}/tiktok/publish`, {
      method: "POST",
      body: data,
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    status.textContent = `Vidéo envoyée. Référence : ${result.publishId}`;
    showToast("TikTok traite maintenant la vidéo.");
  } catch (error) {
    status.textContent = `Publication impossible : ${error.message}`;
  }
});

try {
  applyProject(JSON.parse(localStorage.getItem(STORAGE_KEY)));
} catch {
  localStorage.removeItem(STORAGE_KEY);
}

const today = new Date();
today.setDate(today.getDate() + 21);
if (!document.querySelector("#releaseDate").value) {
  document.querySelector("#releaseDate").value = today.toISOString().slice(0, 10);
}

updateLivePreview();
loadTikTokCreator();
