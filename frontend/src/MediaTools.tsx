import React, { useEffect, useRef, useState } from "react";
import { api, Edit, MediaAsset, Project } from "./domain";

export async function upload(
  project: Project,
  kind: string,
  file: File,
): Promise<MediaAsset> {
  const response = await fetch(
    `/api/projects/${project.id}/media-assets?kind=${kind}&filename=${encodeURIComponent(file.name)}`,
    { method: "POST", body: file },
  );
  if (!response.ok)
    throw new Error((await response.json()).detail || "Falha na importação");
  return response.json();
}
export function ImportFile({
  label,
  accept,
  onFile,
}: {
  label: string;
  accept: string;
  onFile: (f: File) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <label>
      {label}
      <input
        type="file"
        accept={accept}
        disabled={busy}
        onChange={async (ev) => {
          const f = ev.target.files?.[0];
          if (!f) return;
          setBusy(true);
          setError("");
          try {
            await onFile(f);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
            ev.target.value = "";
          }
        }}
      />
      {busy && <span role="status">Importando e validando arquivo…</span>}
      {error && <span role="alert">{error}</span>}
    </label>
  );
}
export function MediaTools({
  project,
  edit,
  change,
  refresh,
  kind,
  duration,
  onAudition,
  sourceOnly = false,
  onMusic,
}: {
  project: Project;
  edit: Edit;
  change: (v: Partial<Edit>) => void;
  refresh: () => void;
  kind: "audio" | "video";
  duration: number;
  onAudition: () => void;
  sourceOnly?: boolean;
  onMusic?: () => void;
}) {
  const [imported, setImported] = useState<MediaAsset[]>([]);
  const layer = kind === "audio" ? edit.music : edit.extra_video;
  const asset = [...(project.assets ?? []), ...imported].find(
    (a) => a.id === layer?.asset_id,
  );
  const defaultVolume = kind === "audio" ? 0.2 : 1;
  const patch = (v: Record<string, unknown>) =>
    change(
      kind === "audio"
        ? { music: { ...edit.music!, ...v } }
        : { extra_video: { ...edit.extra_video!, ...v } },
    );
  const timing = (
    label: string,
    key: "source_start" | "clip_start" | "duration",
    max: number,
  ) => (
    <label>
      {label}
      <input
        type="number"
        step=".01"
        min={key === "duration" ? 0.01 : 0}
        max={max}
        value={layer![key]}
        onChange={(ev) => {
          const value = Math.max(
            key === "duration" ? 0.01 : 0,
            Math.min(max, +ev.target.value),
          );
          const next = { ...layer!, [key]: value };
          next.duration = Math.min(
            next.duration,
            duration - next.clip_start,
            kind === "audio" && edit.music?.loop
              ? Infinity
              : (asset?.meta.duration ?? duration) - next.source_start,
          );
          patch({ ...next, duration: Math.max(0.01, next.duration) });
        }}
      />
    </label>
  );
  const volume = (value: number, set: (n: number) => void, label: string) => (
    <label>
      {label}: {Math.round(value * 100)}%
      <div className="volume-control">
        <input
          aria-label={label}
          type="range"
          min="0"
          max="200"
          step="1"
          value={Math.round(value * 100)}
          onChange={(ev) => set(+ev.target.value / 100)}
        />
        <input
          aria-label={`${label} (%)`}
          type="number"
          min="0"
          max="200"
          step="1"
          value={Math.round(value * 100)}
          onChange={(ev) =>
            set(Math.min(200, Math.max(0, +ev.target.value)) / 100)
          }
        />
        <span>%</span>
      </div>
    </label>
  );
  if (sourceOnly)
    return (
      <>
        <h3>Áudio original</h3>
        {volume(
          edit.source_audio.volume,
          (n) => change({ source_audio: { ...edit.source_audio, volume: n } }),
          "Volume original",
        )}
        <label className="check">
          <input
            type="checkbox"
            checked={edit.source_audio.muted}
            onChange={(ev) =>
              change({
                source_audio: {
                  ...edit.source_audio,
                  muted: ev.target.checked,
                },
              })
            }
          />
          Silenciar original
        </label>
        <button
          onClick={() => change({ source_audio: { volume: 1, muted: false } })}
        >
          Restaurar 100%
        </button>
        <button onClick={onMusic}>Música de fundo →</button>
        <p className="small muted">
          Uma única contribuição do original. A transcrição permanece igual.
        </p>
      </>
    );
  return (
    <>
      <h3>{kind === "audio" ? "Música de fundo" : "Vídeo adicional"}</h3>
      <ImportFile
        label={
          kind === "audio"
            ? "Importar ou substituir música"
            : "Importar ou substituir vídeo adicional"
        }
        accept={kind === "audio" ? ".mp3,.wav,.m4a" : ".mp4,.mkv,.mov,.webm"}
        onFile={async (file) => {
          const a = await upload(
            project,
            kind === "audio" ? "music" : "video",
            file,
          );
          setImported((prev) => [...prev, a]);
          const base = {
            asset_id: a.id,
            source_start: 0,
            clip_start: 0,
            duration: Math.min(duration, a.meta.duration),
            volume: defaultVolume,
          };
          change(
            kind === "audio"
              ? { music: { ...base, fade_in: 0, fade_out: 0, loop: false } }
              : {
                  extra_video: {
                    ...base,
                    x: 0.55,
                    y: 0.55,
                    w: 0.4,
                    h: 0.3,
                    fit: "contain",
                    audio_enabled: false,
                  },
                },
          );
          refresh();
        }}
      />
      {kind === "audio" && (
        <label>
          Música já importada
          <select
            value={edit.music?.asset_id ?? ""}
            onChange={(ev) => {
              const a = project.assets?.find((a) => a.id === ev.target.value);
              if (a)
                change({
                  music: {
                    asset_id: a.id,
                    source_start: 0,
                    clip_start: 0,
                    duration: Math.min(duration, a.meta.duration),
                    volume: 0.2,
                    fade_in: 0,
                    fade_out: 0,
                    loop: false,
                  },
                });
              else change({ music: null });
            }}
          >
            <option value="">Escolher da biblioteca local</option>
            {project.assets
              ?.filter((a) => a.kind === "music")
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
        </label>
      )}
      {!layer ? (
        <p className="muted">
          Importe um arquivo local para posicioná-lo na timeline.
        </p>
      ) : (
        <>
          <p className="asset-name">
            {asset?.name ?? "Arquivo salvo no projeto"}
          </p>
          {kind === "audio" ? (
            <audio
              controls
              onPlay={onAudition}
              src={`/api/projects/${project.id}/media-assets/${layer.asset_id}`}
            />
          ) : (
            <video
              controls
              muted
              onPlay={onAudition}
              src={`/api/projects/${project.id}/media-assets/${layer.asset_id}`}
              style={{ width: "100%", maxHeight: 140 }}
            />
          )}
          {volume(
            layer.volume,
            (n) => patch({ volume: n }),
            kind === "audio" ? "Volume da música" : "Volume do vídeo adicional",
          )}
          <label className="check">
            <input
              type="checkbox"
              checked={layer.volume === 0}
              onChange={(ev) =>
                patch({ volume: ev.target.checked ? 0 : defaultVolume })
              }
            />
            Silenciar {kind === "audio" ? "música" : "áudio adicional"}
          </label>
          <button onClick={() => patch({ volume: defaultVolume })}>
            Restaurar {defaultVolume * 100}%
          </button>
          {kind === "video" && (
            <>
              <label className="check">
                <input
                  type="checkbox"
                  checked={edit.extra_video!.audio_enabled}
                  disabled={!asset?.meta.audio.length}
                  onChange={(ev) => patch({ audio_enabled: ev.target.checked })}
                />
                Ativar áudio adicional
              </label>
              <label>
                Encaixe
                <select
                  value={edit.extra_video!.fit}
                  onChange={(ev) => patch({ fit: ev.target.value })}
                >
                  <option value="contain">Ajustar</option>
                  <option value="cover">Preencher</option>
                </select>
              </label>
              <button onClick={() => patch({ x: 0, y: 0, w: 1, h: 1 })}>
                Ocupar todo o canvas
              </button>
              <details>
                <summary>Posição e tamanho precisos</summary>
                {(["x", "y", "w", "h"] as const).map((key) => (
                  <label key={key}>
                    {
                      {
                        x: "Posição X",
                        y: "Posição Y",
                        w: "Largura",
                        h: "Altura",
                      }[key]
                    }
                    <input
                      type="number"
                      min={key === "w" || key === "h" ? 0.02 : 0}
                      max={
                        key === "x"
                          ? 1 - edit.extra_video!.w
                          : key === "y"
                            ? 1 - edit.extra_video!.h
                            : key === "w"
                              ? 1 - edit.extra_video!.x
                              : 1 - edit.extra_video!.y
                      }
                      step=".01"
                      value={edit.extra_video![key]}
                      onChange={(ev) => {
                        const max =
                          key === "x"
                            ? 1 - edit.extra_video!.w
                            : key === "y"
                              ? 1 - edit.extra_video!.h
                              : key === "w"
                                ? 1 - edit.extra_video!.x
                                : 1 - edit.extra_video!.y;
                        patch({
                          [key]: Math.max(
                            key === "w" || key === "h" ? 0.02 : 0,
                            Math.min(max, +ev.target.value),
                          ),
                        });
                      }}
                    />
                  </label>
                ))}
              </details>
            </>
          )}
          <details>
            <summary>
              Trecho {kind === "audio" ? "e fades" : ""} · ajuste preciso
            </summary>
            <p className="small muted">
              Entrada na fonte: {layer.source_start.toFixed(2)} s · entrada no
              clipe: {layer.clip_start.toFixed(2)} s.
            </p>
            {timing(
              "Entrada no arquivo (s)",
              "source_start",
              Math.max(0, (asset?.meta.duration ?? duration) - 0.01),
            )}
            {timing(
              "Entrada no clipe (s)",
              "clip_start",
              Math.max(0, duration - 0.01),
            )}
            {timing(
              "Duração (s)",
              "duration",
              Math.min(
                duration - layer.clip_start,
                kind === "audio" && edit.music?.loop
                  ? Infinity
                  : (asset?.meta.duration ?? duration) - layer.source_start,
              ),
            )}
            {kind === "audio" && (
              <>
                {(["fade_in", "fade_out"] as const).map((key) => (
                  <label key={key}>
                    {key === "fade_in" ? "Fade-in (s)" : "Fade-out (s)"}
                    <input
                      type="number"
                      min="0"
                      max={Math.min(60, layer.duration)}
                      step=".05"
                      value={edit.music![key]}
                      onChange={(ev) =>
                        patch({
                          [key]: Math.max(
                            0,
                            Math.min(layer.duration, 60, +ev.target.value),
                          ),
                        })
                      }
                    />
                  </label>
                ))}
              </>
            )}
          </details>
          {kind === "audio" && (
            <label className="check">
              <input
                type="checkbox"
                checked={edit.music!.loop}
                onChange={(ev) =>
                  patch({
                    loop: ev.target.checked,
                    duration: Math.min(
                      layer.duration,
                      ev.target.checked
                        ? Infinity
                        : (asset?.meta.duration ?? duration) -
                            layer.source_start,
                    ),
                  })
                }
              />
              Repetir música (desligado por padrão)
            </label>
          )}
          <button
            onClick={() =>
              change(kind === "audio" ? { music: null } : { extra_video: null })
            }
          >
            Remover {kind === "audio" ? "música" : "vídeo adicional"}
          </button>
        </>
      )}
    </>
  );
}

type FontEntry = {
  id: string;
  family: string;
  label?: string;
  imported: boolean;
};
export function useProjectFont(
  project: Project,
  family: string,
  bold = false,
  italic = false,
) {
  const [state, setState] = useState("");
  useEffect(() => {
    let gone = false;
    api<FontEntry[]>(`/projects/${project.id}/fonts`)
      .then(async (fonts) => {
        const f = fonts.find((f) => f.family === family);
        if (!f)
          throw new Error(
            `Fonte ausente: ${family}. Escolha outra fonte ou importe novamente.`,
          );
        const face = new FontFace(
          family,
          `url(/api/projects/${project.id}/font-face?family=${encodeURIComponent(family)}&bold=${bold}&italic=${italic})`,
          { weight: bold ? "700" : "400", style: italic ? "italic" : "normal" },
        );
        await face.load();
        document.fonts.add(face);
        if (!gone) setState("");
      })
      .catch((e) => {
        if (!gone) setState(e.message);
      });
    return () => {
      gone = true;
    };
  }, [project.id, family, project.assets?.length, bold, italic]);
  return state;
}
export function FontPicker({
  project,
  value,
  onChange,
  refresh,
}: {
  project: Project;
  value: string;
  onChange: (font: string) => void;
  refresh: () => void;
}) {
  const [favorites, setFavorites] = useState<string[]>(() =>
    JSON.parse(localStorage.getItem("leonida-font-favorites") ?? "[]"),
  );
  const [recent, setRecent] = useState<string[]>(() =>
    JSON.parse(localStorage.getItem("leonida-font-recent") ?? "[]"),
  );
  const pick = (family: string) => {
    onChange(family);
    const next = [family, ...recent.filter((f) => f !== family)].slice(0, 5);
    setRecent(next);
    localStorage.setItem("leonida-font-recent", JSON.stringify(next));
  };
  const [fonts, setFonts] = useState<FontEntry[]>([]),
    [search, setSearch] = useState(""),
    [revision, setRevision] = useState(0),
    [error, setError] = useState("");
  useEffect(() => {
    api<FontEntry[]>(`/projects/${project.id}/fonts`)
      .then(setFonts)
      .catch((e) => setError(e.message));
  }, [project.id, revision]);
  return (
    <>
      <div className="inline-actions">
        <button
          aria-pressed={favorites.includes(value)}
          onClick={() => {
            const next = favorites.includes(value)
              ? favorites.filter((f) => f !== value)
              : [...favorites, value];
            setFavorites(next);
            localStorage.setItem(
              "leonida-font-favorites",
              JSON.stringify(next),
            );
          }}
        >
          {favorites.includes(value) ? "★ Fonte favorita" : "☆ Favoritar fonte"}
        </button>
      </div>
      <details>
        <summary>Fontes favoritas e recentes</summary>
        {[...new Set([...favorites, ...recent])].map((f) => (
          <button key={f} onClick={() => pick(f)}>
            {favorites.includes(f) ? "★ " : ""}
            {f}
          </button>
        ))}
      </details>
      <label>
        Pesquisar fontes
        <input value={search} onChange={(ev) => setSearch(ev.target.value)} />
      </label>
      <label>
        Fonte verificada
        <select value={value} onChange={(ev) => pick(ev.target.value)}>
          {!fonts.some((f) => f.family === value) && (
            <option value={value}>{value} · verificando/disponibilidade</option>
          )}
          {fonts
            .filter(
              (f) =>
                `${f.label ?? ""} ${f.family}`
                  .toLowerCase()
                  .includes(search.toLowerCase()) || f.family === value,
            )
            .map((f) => (
              <option key={f.id} value={f.family}>
                {f.label ?? f.family}
                {f.imported ? " · projeto" : ""}
              </option>
            ))}
        </select>
      </label>
      <p style={{ fontFamily: value, fontSize: 22 }}>
        Leonida · Ação, emoção e vitória 123
      </p>
      {error && <p role="alert">{error}</p>}
      <ImportFile
        label="Importar fonte TTF/OTF para o projeto"
        accept=".ttf,.otf"
        onFile={async (file) => {
          const f = await upload(project, "font", file);
          setRevision((v) => v + 1);
          onChange(f.family!);
          refresh();
        }}
      />
    </>
  );
}

export function PreviewMixer({
  project,
  edit,
  cutStart,
  at,
  playing,
  source,
  extraRef,
  elementMedia,
  monitor = 1,
}: {
  monitor?: number;
  project: Project;
  edit: Edit;
  cutStart: number;
  at: number;
  playing: boolean;
  source: HTMLVideoElement | null;
  extraRef: React.RefObject<HTMLVideoElement | null>;
  elementMedia?: React.RefObject<
    Record<string, HTMLVideoElement | HTMLImageElement>
  >;
}) {
  const music = useRef<HTMLAudioElement>(null);
  const engine = useRef<{
    context: AudioContext;
    limiter: DynamicsCompressorNode;
    nodes: Map<HTMLMediaElement, GainNode>;
  } | null>(null);
  useEffect(() => {
    if (!source) return;
    if (!engine.current) {
      const context = new AudioContext();
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -0.45;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.connect(context.destination);
      engine.current = { context, limiter, nodes: new Map() };
    }
    const { context, limiter, nodes } = engine.current;
    const gain = (el: HTMLMediaElement | null, value: number) => {
      if (!el) return;
      let node = nodes.get(el);
      if (!node) {
        node = context.createGain();
        const input = context.createMediaElementSource(el);
        input.connect(node);
        node.connect(limiter);
        nodes.set(el, node);
      }
      node.gain.value = value * monitor;
      el.playbackRate = source.playbackRate;
    };
    gain(source, edit.source_audio.muted ? 0 : edit.source_audio.volume);
    const relative = at - cutStart;
    for (const [el, layer, isMusic] of [
      [music.current, edit.music, true],
      [extraRef.current, edit.extra_video, false],
    ] as const) {
      if (!el || !layer) continue;
      const asset = project.assets?.find((a) => a.id === layer.asset_id);
      const local = relative - layer.clip_start;
      const available =
        (asset?.meta.duration ?? el.duration) - layer.source_start;
      const loop = isMusic && edit.music?.loop;
      const active =
        local >= 0 && local < layer.duration && (loop || local < available);
      const target = layer.source_start + (loop ? local % available : local);
      let volume = layer.volume;
      if (isMusic) {
        volume *= edit.music!.fade_in
          ? Math.min(1, Math.max(0, local / edit.music!.fade_in))
          : 1;
        volume *= edit.music!.fade_out
          ? Math.min(
              1,
              Math.max(0, (layer.duration - local) / edit.music!.fade_out),
            )
          : 1;
      } else if (!edit.extra_video?.audio_enabled) volume = 0;
      gain(el, active ? volume : 0);
      if (active) {
        if (Number.isFinite(target) && Math.abs(el.currentTime - target) > 0.2)
          el.currentTime = Math.max(0, target);
        if (playing && el.paused) void el.play().catch(() => {});
        else if (!playing && !el.paused) el.pause();
      } else el.pause();
    }
    for (const layer of edit.elements ?? []) {
      const el = elementMedia?.current[layer.id];
      if (!(el instanceof HTMLVideoElement)) continue;
      const local = relative - layer.clip_start,
        track = edit.tracks.find((t) => t.id === layer.track_id);
      const active =
        layer.visible && track?.visible && local >= 0 && local < layer.duration;
      const target = layer.source_start + local;
      gain(el, active && layer.audio_enabled ? layer.volume : 0);
      if (active) {
        if (Number.isFinite(target) && Math.abs(el.currentTime - target) > 0.2)
          el.currentTime = Math.max(0, target);
        if (playing && el.paused) void el.play().catch(() => {});
        else if (!playing) el.pause();
      } else el.pause();
    }
    if (playing) void context.resume();
  }, [source, at, playing, edit, project.assets, cutStart, monitor]);
  useEffect(
    () => () => {
      source?.pause();
      music.current?.pause();
      extraRef.current?.pause();
      void engine.current?.context.close();
    },
    [],
  );
  return (
    <>
      {elementMedia &&
        (edit.elements ?? [])
          .filter((layer) => !layer.kind || layer.kind === "media")
          .map((layer) => {
            const asset = project.assets?.find((a) => a.id === layer.asset_id);
            const src = `/api/projects/${project.id}/media-assets/${layer.asset_id}`;
            return asset?.kind === "image" ? (
              <img
                key={layer.id}
                ref={(el) => {
                  if (el) elementMedia.current[layer.id] = el;
                  else delete elementMedia.current[layer.id];
                }}
                hidden
                src={src}
                alt=""
              />
            ) : (
              <video
                key={layer.id}
                ref={(el) => {
                  if (el) elementMedia.current[layer.id] = el;
                  else {
                    const old = elementMedia.current[layer.id];
                    if (old instanceof HTMLVideoElement) old.pause();
                    delete elementMedia.current[layer.id];
                  }
                }}
                hidden
                playsInline
                preload="auto"
                src={src}
              />
            );
          })}
      <audio
        ref={music}
        hidden
        src={
          edit.music
            ? `/api/projects/${project.id}/media-assets/${edit.music.asset_id}`
            : undefined
        }
      />
      <video
        ref={extraRef}
        hidden
        playsInline
        preload="auto"
        src={
          edit.extra_video
            ? `/api/projects/${project.id}/media-assets/${edit.extra_video.asset_id}`
            : undefined
        }
      />
    </>
  );
}
