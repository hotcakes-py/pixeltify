// PIXELTIFY — Rich Presence de Discord (proceso principal).
// Se conecta por IPC al cliente de Discord y publica la canción actual.
const path = require("path");
const fs = require("fs");
const { EventEmitter } = require("events");
const net = require("net");

const ASSET = "pixeltify"; // asset subido en el portal de Discord (canciones sin carátula pública)
const CLIENT_ID = "1576739135551709264"; // aplicación de PIXELTIFY (se puede cambiar desde la app)
const RETRY_MS = 15000;
const MIN_GAP_MS = 3500;
const ART_TTL = 6 * 3600 * 1000;
const ART_CACHE = new Map();
const ART_PENDING = new Map();

let electronApp = null;
let client = null;
let config = { clientId: CLIENT_ID, enabled: true };
let state = "off";
let message = "";
let connecting = false;
let retryTimer = null;
let gapTimer = null;
let pending = null;
let lastKey = "";
let lastSent = 0;
let stopped = false;

const events = new EventEmitter();
events.setMaxListeners(0);

function configFile() {
  return path.join(electronApp?.getPath("userData") || process.cwd(), "discord-rpc.json");
}

function loadConfig() {
  let raw = null;
  try {
    raw = JSON.parse(fs.readFileSync(configFile(), "utf8"));
  } catch (_) {}
  // sin configuración guardada se usa la app de PIXELTIFY ya registrada
  config = {
    clientId: raw && typeof raw === "object" && raw.clientId !== undefined ? cleanId(raw.clientId) : CLIENT_ID,
    enabled: !raw || raw.enabled !== false,
  };
}

function saveConfig() {
  try {
    fs.mkdirSync(path.dirname(configFile()), { recursive: true });
    fs.writeFileSync(configFile(), JSON.stringify(config, null, 1));
  } catch (_) {}
}

function cleanId(id) {
  const s = String(id || "").replace(/\D/g, "").trim();
  return /^\d{15,25}$/.test(s) ? s : "";
}

// ---------- carátula real del álbum (iTunes -> Deezer -> portada provista) ----------
function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/\b(official|video|audio|lyrics?|letra|hd|hq|mv|full|remastered|remaster)\b/gi, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanAlbum(value) {
  const album = String(value || "").trim();
  return album && !/^(youtube|yt|mi pc|desconocido|unknown)$/i.test(album) ? album : "";
}

function matchScore(item, title, artist) {
  const track = normalizeText(item.title);
  const by = normalizeText(item.artist);
  const wantTitle = normalizeText(title);
  const wantArtist = normalizeText(artist);
  let score = 0;
  if (wantTitle && track) score += track === wantTitle ? 6 : track.includes(wantTitle) || wantTitle.includes(track) ? 3 : 0;
  if (wantArtist && by) score += by === wantArtist ? 4 : by.includes(wantArtist) || wantArtist.includes(by) ? 2 : 0;
  return score;
}

async function getJson(url, ms = 6000) {
  if (typeof fetch !== "function") return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { "User-Agent": "PIXELTIFY/1.0" } });
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function bestArtwork(items, title, artist, pick) {
  let best = null;
  let bestScore = -1;
  for (const item of items) {
    const url = String(pick.url(item) || "");
    if (!/^https:\/\//i.test(url)) continue;
    const score = matchScore({ title: pick.title(item), artist: pick.artist(item) }, title, artist);
    if (score > bestScore) {
      best = { url, album: cleanAlbum(pick.album(item)) };
      bestScore = score;
    }
  }
  // con título/artista conocidos no mostramos una carátula que no coincida
  return bestScore > 0 || (!normalizeText(title) && !normalizeText(artist)) ? best : null;
}

async function lookupArtwork(p) {
  const title = String(p.title || "").trim();
  const artist = String(p.artist || "").trim();
  const key = `${normalizeText(artist)}|${normalizeText(title)}`;
  const cached = ART_CACHE.get(key);
  if (cached && Date.now() - cached.at < cached.ttl) return cached.value;
  if (ART_PENDING.has(key)) return ART_PENDING.get(key);

  const job = (async () => {
    let art = null;
    const term = `${artist} ${title}`.trim().slice(0, 120);
    if (term) {
      const itunes = await getJson(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=5`
      );
      art = bestArtwork(Array.isArray(itunes?.results) ? itunes.results : [], title, artist, {
        title: (x) => x.trackName,
        artist: (x) => x.artistName,
        album: (x) => x.collectionName,
        url: (x) => String(x.artworkUrl100 || "").replace(/\d+x\d+bb/, "600x600bb"),
      });
      if (!art) {
        const deezer = await getJson(`https://api.deezer.com/search?q=${encodeURIComponent(term)}&limit=5`);
        art = bestArtwork(Array.isArray(deezer?.data) ? deezer.data : [], title, artist, {
          title: (x) => x.title,
          artist: (x) => x.artist?.name,
          album: (x) => x.album?.title,
          url: (x) => x.album?.cover_xl || x.album?.cover_big || x.album?.cover_medium || "",
        });
      }
    }
    const provided = typeof p.coverUrl === "string" && p.coverUrl.length <= 400 && /^https:\/\//i.test(p.coverUrl)
      ? p.coverUrl
      : "";
    const value = { url: art?.url || provided, album: cleanAlbum(art?.album || p.album) };
    ART_CACHE.set(key, { value, at: Date.now(), ttl: value.url ? ART_TTL : 2 * 60 * 1000 });
    return value;
  })().finally(() => ART_PENDING.delete(key));

  ART_PENDING.set(key, job);
  return job;
}

function status() {
  return { state, message, clientId: config.clientId, enabled: config.enabled, asset: ASSET };
}

function publish() {
  events.emit("status", status());
}

function setState(next, msg) {
  if (state === next && message === msg) return;
  state = next;
  message = msg;
  publish();
}

function clearTimers() {
  if (retryTimer) clearTimeout(retryTimer);
  if (gapTimer) clearTimeout(gapTimer);
  retryTimer = null;
  gapTimer = null;
}

function scheduleRetry() {
  if (stopped || retryTimer || !config.enabled || !config.clientId) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    connect();
  }, RETRY_MS);
  retryTimer.unref?.();
}

function disconnect(next = "off", msg = "") {
  clearTimers();
  const old = client;
  client = null;
  connecting = false;
  pending = null;
  lastKey = "";
  lastSent = 0;
  try {
    old?.destroy();
  } catch (_) {}
  setState(next, msg);
}

// el cliente de Discord puede no contestar en pipes inexistentes (Windows):
// mientras se conecta, cerramos los sockets que se queden colgados
function watchSockets() {
  const original = net.createConnection;
  const seen = new Set();
  net.createConnection = function (...args) {
    const socket = original.apply(this, args);
    seen.add(socket);
    socket.setTimeout?.(5000, () => {
      if (socket.connecting) socket.destroy();
    });
    socket.once("connect", () => socket.setTimeout?.(0));
    socket.once("close", () => seen.delete(socket));
    return socket;
  };
  return () => {
    net.createConnection = original;
    for (const s of seen) if (s.connecting) s.destroy();
    seen.clear();
  };
}

function connect() {
  if (stopped || client || connecting) return;
  if (!config.clientId) return setState("off", "Pega el ID de tu aplicación de Discord");
  if (!config.enabled) return setState("off", "Rich Presence desactivado");

  let Client;
  try {
    ({ Client } = require("@xhayper/discord-rpc"));
  } catch (_) {
    return setState("error", "No se pudo cargar el módulo de Discord");
  }

  connecting = true;
  setState("connecting", "Conectando con Discord...");

  let c;
  try {
    c = new Client({ clientId: config.clientId });
    client = c;

    c.on("ready", () => {
      if (client !== c) return;
      connecting = false;
      setState("ready", "Conectado");
      if (pending) {
        const p = pending;
        pending = null;
        send(p);
      }
    });

    c.on("disconnected", () => {
      if (client !== c) return;
      client = null;
      connecting = false;
      pending = null;
      lastKey = "";
      lastSent = 0;
      setState("error", "Discord se desconectó");
      scheduleRetry();
    });

    try {
      c.on("error", (err) => {
        if (client !== c) return;
        setState("error", describe(err));
      });
    } catch (_) {}

    const stopWatch = watchSockets();
    Promise.resolve(c.login())
      .catch((err) => {
        if (client !== c) return;
        connecting = false;
        client = null;
        try { c.destroy(); } catch (_) {}
        setState("error", describe(err, "Abre Discord y autoriza la aplicación"));
        scheduleRetry();
      })
      .finally(stopWatch);
  } catch (err) {
    connecting = false;
    client = null;
    setState("error", describe(err));
    scheduleRetry();
  }
}

function describe(err, fallback = "No se pudo conectar") {
  const m = String(err?.message || err || "");
  if (/ENOENT|ECONNREFUSED|could not connect|no se pudo conectar|timed out|ipc/i.test(m)) {
    return "Discord no está abierto (se reintentará solo)";
  }
  return m.slice(0, 140) || fallback;
}

function buildActivity(p, art = {}) {
  const now = Date.now();
  const pos = Math.max(0, Math.min(Number(p.position) || 0, 7 * 24 * 3600));
  const dur = Math.max(0, Number(p.duration) || 0);
  const url = typeof art.url === "string" && art.url.length <= 600 && /^https:\/\//i.test(art.url) ? art.url : "";

  // Discord acepta una URL pública directamente en large_image (media proxy).
  // large_url es solo el enlace al hacer clic, no la imagen.
  return {
    type: 2, // "Escuchando"
    details: String(p.title || "Canción").slice(0, 120),
    ...(p.artist ? { state: String(p.artist).slice(0, 110) } : {}),
    startTimestamp: now - pos * 1000,
    endTimestamp: dur > pos + 1 ? now + (dur - pos) * 1000 : undefined,
    largeImageKey: url || ASSET,
    instance: false,
  };
}

async function send(p) {
  if (!client?.user || !config.enabled) return;
  const user = client.user;
  lastKey = JSON.stringify(p);
  lastSent = Date.now();
  try {
    const art = await lookupArtwork(p);
    if (!client?.user || client.user !== user || !config.enabled) return;
    await Promise.resolve(user.setActivity(buildActivity(p, art)));
  } catch (err) {
    if (client && client.user === user) setState("error", describe(err, "Discord rechazó la actividad"));
  }
}

function setPresence(p) {
  if (!config.enabled || !config.clientId || !p?.title) return;
  if (!client?.user) {
    if (!client) connect();
    pending = p;
    return;
  }
  const key = JSON.stringify(p);
  if (key === lastKey && Date.now() - lastSent < 30000) return; // Discord limita los cambios
  const wait = Math.max(0, MIN_GAP_MS - (Date.now() - lastSent));
  if (wait > 0) {
    pending = p;
    if (!gapTimer) {
      gapTimer = setTimeout(() => {
        gapTimer = null;
        if (pending) {
          const next = pending;
          pending = null;
          send(next);
        }
      }, wait);
      gapTimer.unref?.();
    }
    return;
  }
  send(p);
}

function clearPresence() {
  pending = null;
  if (gapTimer) clearTimeout(gapTimer);
  gapTimer = null;
  lastKey = "";
  if (!client?.user) return;
  try {
    Promise.resolve(client.user.clearActivity()).catch(() => {});
  } catch (_) {}
}

function init(app) {
  electronApp = app;
  stopped = false;
  loadConfig();
  if (config.enabled && config.clientId) connect();
  else setState("off", config.clientId ? "Rich Presence desactivado" : "Sin ID de aplicación");
}

function onStatus(cb) {
  events.on("status", cb);
  return () => events.removeListener("status", cb);
}

function configure({ clientId, enabled } = {}) {
  const nextId = clientId === undefined ? config.clientId : cleanId(clientId);
  const nextEnabled = enabled === undefined ? config.enabled : !!enabled;
  const same = nextId === config.clientId && nextEnabled === config.enabled;
  config = { clientId: nextId, enabled: nextEnabled };
  saveConfig();
  if (same && (client || connecting)) return status();

  disconnect();
  if (!nextId) setState("off", "Pega el ID de tu aplicación de Discord");
  else if (!nextEnabled) setState("off", "Rich Presence desactivado");
  else connect();
  return status();
}

function reconnect() {
  disconnect();
  if (config.enabled && config.clientId) connect();
  return status();
}

function shutdown() {
  stopped = true;
  disconnect();
  events.removeAllListeners();
}

module.exports = {
  init, status, onStatus, configure, reconnect,
  setPresence, clearPresence, shutdown,
};
