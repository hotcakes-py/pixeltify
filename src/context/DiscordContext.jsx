import { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import { usePlayer } from "./PlayerContext.jsx";

const DiscordContext = createContext(null);
const api = () => window.electronAPI;

const OFFLINE = { state: "unavailable", message: "Solo disponible en la app de escritorio", clientId: "", enabled: false, asset: "pixeltify" };

function coverUrlFor(song) {
  if (typeof song?.cover === "string" && /^https:\/\//i.test(song.cover)) return song.cover;
  const id = song?.ytId || (String(song?.url || "").match(/[?&]v=([\w-]{11})/)?.[1]);
  return id && /^[\w-]{11}$/.test(id) ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : "";
}

function seconds(s) {
  const m = /^(\d+):(\d{1,2})$/.exec(String(s || "").trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
}

export function DiscordProvider({ children }) {
  const { currentSong, isPlaying, progress, duration } = usePlayer();
  const [status, setStatus] = useState(OFFLINE);
  const [ready, setReady] = useState(false);
  const progressRef = useRef(0);
  const songRef = useRef(null);
  const durationRef = useRef(0);

  progressRef.current = progress;
  songRef.current = currentSong;
  durationRef.current = duration;

  useEffect(() => {
    if (!api()?.getDiscordRpcStatus) return;
    let alive = true;
    const apply = (s) => {
      if (!alive || !s) return;
      setStatus(s);
      setReady(true);
    };
    api().getDiscordRpcStatus().then(apply).catch(() => {});
    const off = api().onDiscordRpcStatus?.(apply);
    return () => {
      alive = false;
      off?.();
    };
  }, []);

  const send = useCallback(() => {
    const song = songRef.current;
    if (!song || !api()?.setDiscordPresence) return;
    api().setDiscordPresence({
      title: song.title || song.fileName || "Canción",
      artist: song.artist || "",
      album: song.album || "",
      position: Math.max(0, Math.floor(progressRef.current || 0)),
      duration: Math.floor(durationRef.current || seconds(song.duration) || 0),
      coverUrl: coverUrlFor(song),
    }).catch?.(() => {});
  }, []);

  const clear = useCallback(() => {
    api()?.clearDiscordPresence?.()?.catch?.(() => {});
  }, []);

  // la canción o el estado de play cambia: actualizar presence
  useEffect(() => {
    if (!ready || !status.enabled) {
      clear();
      return;
    }
    if (!currentSong || !isPlaying) {
      clear();
      return;
    }
    send();
  }, [ready, status.enabled, currentSong?.id, currentSong?.title, currentSong?.artist, currentSong?.album, isPlaying, duration]);

  // corregir el contador cada minuto sin saturar Discord con IPC
  useEffect(() => {
    if (!ready || !status.enabled || !isPlaying || !currentSong) return;
    const id = setInterval(send, 60000);
    return () => clearInterval(id);
  }, [ready, status.enabled, isPlaying, currentSong?.id, send]);

  // al cerrar la app también se quita el estado
  useEffect(() => () => clear(), [clear]);

  const setClientId = useCallback(async (id) => {
    if (!api()?.setDiscordRpcClientId) return OFFLINE;
    const s = await api().setDiscordRpcClientId(String(id || ""));
    setStatus(s);
    return s;
  }, []);

  const setEnabled = useCallback(async (enabled) => {
    if (!api()?.setDiscordRpcEnabled) return OFFLINE;
    const s = await api().setDiscordRpcEnabled(!!enabled);
    setStatus(s);
    return s;
  }, []);

  const reconnect = useCallback(async () => {
    if (!api()?.reconnectDiscordRpc) return OFFLINE;
    const s = await api().reconnectDiscordRpc();
    setStatus(s);
    return s;
  }, []);

  const openPortal = useCallback(() => api()?.openDiscordDevelopers?.(), []);

  return (
    <DiscordContext.Provider value={{ status, setClientId, setEnabled, reconnect, openPortal }}>
      {children}
    </DiscordContext.Provider>
  );
}

export const useDiscord = () => useContext(DiscordContext);
