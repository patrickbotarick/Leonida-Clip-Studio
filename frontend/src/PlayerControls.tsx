import React, { useEffect, useState } from "react";
import {
  Play,
  Pause,
  VolumeX,
  Volume2,
  RotateCcw,
  RotateCw,
  Maximize,
} from "lucide-react";
import { stamp, clamp } from "./domain";
export function PlayerControls({
  media,
  at,
  start,
  end,
  seek,
  monitor,
  setMonitor,
}: {
  media: React.RefObject<HTMLVideoElement | null>;
  at: number;
  start: number;
  end: number;
  seek: (n: number) => void;
  monitor: number;
  setMonitor: (n: number) => void;
}) {
  const [playing, setPlaying] = useState(false),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  useEffect(() => {
    const v = media.current;
    if (!v) return;
    const play = () => setPlaying(true),
      pause = () => setPlaying(false),
      wait = () => setLoading(true),
      ready = () => {
        setLoading(false);
        setError("");
      },
      fail = () => setError("Não foi possível carregar esta mídia.");
    v.addEventListener("play", play);
    v.addEventListener("pause", pause);
    v.addEventListener("waiting", wait);
    v.addEventListener("canplay", ready);
    v.addEventListener("seeked", ready);
    v.addEventListener("error", fail);
    return () => {
      v.removeEventListener("play", play);
      v.removeEventListener("pause", pause);
      v.removeEventListener("waiting", wait);
      v.removeEventListener("canplay", ready);
      v.removeEventListener("seeked", ready);
      v.removeEventListener("error", fail);
      v.pause();
    };
  }, [media]);
  async function toggle() {
    const v = media.current;
    if (!v) return;
    if (!v.paused) {
      v.pause();
      return;
    }
    if (at >= end - 0.03) seek(start);
    try {
      await v.play();
      setError("");
    } catch (e) {
      setError("Reprodução recusada: " + (e as Error).message);
    }
  }
  return (
    <div className="shared-player" onKeyDown={(e) => e.stopPropagation()}>
      <div className="inline-actions">
        <button
          aria-label={playing ? "Pausar" : "Reproduzir"}
          onClick={() => void toggle()}
        >
          {playing ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <button
          aria-label="Voltar 5 segundos"
          onClick={() => seek(clamp(at - 5, start, end))}
        >
          <RotateCcw size={18} />5 s
        </button>
        <button
          aria-label="Avançar 5 segundos"
          onClick={() => seek(clamp(at + 5, start, end))}
        >
          <RotateCw size={18} />5 s
        </button>
        <span>
          {stamp(Math.max(0, at - start))} / {stamp(Math.max(0, end - start))}
          {at >= end - 0.03 ? " · Concluído" : ""}
        </span>
      </div>
      <input
        aria-label="Posição de reprodução"
        type="range"
        min={0}
        max={Math.max(0.01, end - start)}
        step={0.02}
        value={clamp(at - start, 0, Math.max(0.01, end - start))}
        onChange={(e) => seek(start + +e.target.value)}
      />
      <div className="inline-actions">
        <button
          aria-label={monitor ? "Silenciar monitoração" : "Ativar monitoração"}
          onClick={() => setMonitor(monitor ? 0 : 1)}
        >
          {monitor ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>
        <label>
          Escuta
          <input
            aria-label="Volume de escuta"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={monitor}
            onChange={(e) => setMonitor(+e.target.value)}
          />
        </label>
        <label>
          Velocidade
          <select
            defaultValue="1"
            onChange={(e) => {
              if (media.current) media.current.playbackRate = +e.target.value;
            }}
          >
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        {document.fullscreenEnabled && (
          <button
            aria-label="Tela cheia"
            onClick={() =>
              void media.current?.parentElement
                ?.requestFullscreen()
                .catch((e) => setError(e.message))
            }
          >
            <Maximize size={18} />
          </button>
        )}
      </div>
      {loading && <small>Carregando mídia…</small>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
