import { useEffect, useState } from "react";
import { useDiscord } from "../context/DiscordContext.jsx";

const LABELS = {
  ready: "CONECTADO",
  connecting: "CONECTANDO...",
  error: "SIN CONEXIÓN",
  off: "DESACTIVADO",
  unavailable: "SOLO ESCRITORIO",
};

export default function DiscordSettings() {
  const { status, setClientId, setEnabled, reconnect, openPortal } = useDiscord();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setInput(status.clientId || "");
  }, [status.clientId]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const s = await setClientId(input);
      if (s?.clientId) await setEnabled(true);
    } finally {
      setBusy(false);
    }
  };

  const toggle = async () => {
    setBusy(true);
    try {
      await setEnabled(!status.enabled);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button className={`discord-chip ${status.state}`} onClick={() => setOpen(true)} title="Rich Presence de Discord">
        <span className="discord-dot" /> DISCORD · {LABELS[status.state] || status.state}
      </button>

      {open && (
        <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="modal pixel-box-sm">
            <div className="modal-head">
              <span>DISCORD RICH PRESENCE</span>
              <button className="modal-x" onClick={() => setOpen(false)} title="cerrar">X</button>
            </div>

            <div className={`rpc-state ${status.state}`}>
              <span className="discord-dot" />
              {LABELS[status.state] || status.state}
              <span className="dim tiny">{status.message || ""}</span>
            </div>

            <p className="rpc-help">
              Tus amigos verán el título, el artista y el tiempo restante de lo que suenas en PIXELTIFY.
            </p>

            <ol className="rpc-steps">
              <li>Ya viene con una app de PIXELTIFY lista: abre Discord en el escritorio y suena una canción.</li>
              <li>Si quieres usar la tuya, créala en el portal y pega su <b>ID de aplicación</b> abajo.</li>
              <li>La primera vez Discord puede pedir autorización.</li>
            </ol>

            <button className="pixel-btn sm" onClick={openPortal}>ABRIR PORTAL DE DISCORD ↗</button>

            <form className="rpc-form" onSubmit={save}>
              <input
                className="pixel-input"
                placeholder="ID DE APLICACIÓN..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                inputMode="numeric"
              />
              <button type="submit" className="pixel-btn sm green" disabled={busy}>GUARDAR</button>
            </form>

            <div className="rpc-row">
              <button className={`pixel-btn sm ${status.enabled ? "green" : ""}`} onClick={toggle} disabled={busy}>
                {status.enabled ? "ACTIVADO" : "DESACTIVADO"}
              </button>
              <button className="pixel-btn sm" onClick={reconnect} disabled={busy}>RECONECTAR</button>
            </div>

            <p className="dim tiny rpc-note">
              Portada: las canciones de YouTube muestran su miniatura. Para las locales, sube en tu aplicación un asset con la clave <b>pixeltify</b>.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
