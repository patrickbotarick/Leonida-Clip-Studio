import React, { useEffect, useRef, useState } from "react";
import { api, Edit, MediaAsset, Project } from "./domain";

async function upload(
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
function ImportFile({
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
}: {
  project: Project;
  edit: Edit;
  change: (v: Partial<Edit>) => void;
  refresh: () => void;
  kind: "audio" | "video";
  duration: number;
  onAudition: () => void;
}) {
  const [imported, setImported] = useState<MediaAsset[]>([]);
  const list = [...(project.assets ?? []), ...imported];
  const layer = kind === "audio" ? edit.music : edit.extra_video;
  const asset = list.find((a) => a.id === layer?.asset_id);
  const patch = (v: Record<string, unknown>) =>
    change(
      kind === "audio"
        ? { music: layer ? { ...edit.music!, ...v } : null }
        : { extra_video: layer ? { ...edit.extra_video!, ...v } : null },
    );
  const numeric = (
    label: string,
    field: string,
    min: number,
    max: number,
    step = 0.1,
  ) => (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number((layer as unknown as Record<string, number>)[field])}
        onChange={(ev) => {
          const value = Math.min(max, Math.max(min, Number(ev.target.value)));
          const changes: Record<string, number> = { [field]: value };
          if (
            field === "source_start" &&
            !(kind === "audio" && edit.music?.loop) &&
            asset
          )
            changes.duration = Math.max(
              0.01,
              Math.min(layer!.duration, asset.meta.duration - value),
            );
          patch(changes);
        }}
      />
    </label>
  );
  const add = (a: MediaAsset) => {
    setImported((prev) => [...prev, a]);
    const base = {
      asset_id: a.id,
      source_start: 0,
      clip_start: 0,
      duration: Math.min(duration, a.meta.duration),
      volume: kind === "audio" ? 0.2 : 1,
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
  };
  return (
    <>
      {kind === "audio" && (
        <>
          <h3>Áudio original</h3>
          <label>
            Volume original: {Math.round(edit.source_audio.volume * 100)}%
            <input
              aria-label="Volume original"
              type="range"
              min="0"
              max="2"
              step="0.01"
              value={edit.source_audio.volume}
              onChange={(ev) =>
                change({
                  source_audio: {
                    ...edit.source_audio,
                    volume: Number(ev.target.value),
                  },
                })
              }
            />
          </label>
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
            onClick={() =>
              change({ source_audio: { volume: 1, muted: false } })
            }
          >
            Restaurar volume padrão
          </button>
          <p>
            Uma única faixa original. Volume não altera transcrição nem análise.
          </p>
        </>
      )}
      <h3>
        {kind === "audio" ? "Música de fundo" : "Vídeo adicional · uma camada"}
      </h3>
      <ImportFile
        label={
          kind === "audio"
            ? "Importar ou substituir música"
            : "Importar ou substituir vídeo adicional"
        }
        accept={kind === "audio" ? ".mp3,.wav,.m4a" : ".mp4,.mkv,.mov,.webm"}
        onFile={async (f) =>
          add(await upload(project, kind === "audio" ? "music" : "video", f))
        }
      />
      {layer && (
        <>
          <p>
            {asset?.name ?? "Arquivo gerenciado salvo"} · tempos abaixo são
            relativos ao clipe.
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
              onPlay={onAudition}
              muted
              src={`/api/projects/${project.id}/media-assets/${layer.asset_id}`}
              style={{ width: "100%", maxHeight: 180 }}
            />
          )}
          {numeric(
            "Entrada no arquivo adicional (s)",
            "source_start",
            0,
            Math.max(0, (asset?.meta.duration ?? 1) - 0.01),
          )}
          {numeric(
            "Entrada no clipe (s)",
            "clip_start",
            0,
            Math.max(0, duration - 0.01),
          )}
          {numeric(
            "Duração adicional (s)",
            "duration",
            0.01,
            kind === "audio" && edit.music?.loop
              ? duration
              : Math.max(
                  0.01,
                  Math.min(
                    duration,
                    (asset?.meta.duration ?? duration) - layer.source_start,
                  ),
                ),
          )}
          {numeric("Volume adicional (0–2)", "volume", 0, 2, 0.01)}
          {kind === "audio" ? (
            <>
              {numeric(
                "Fade-in (s)",
                "fade_in",
                0,
                Math.min(60, layer.duration),
              )}
              {numeric(
                "Fade-out (s)",
                "fade_out",
                0,
                Math.min(60, layer.duration),
              )}
              <label className="check">
                <input
                  type="checkbox"
                  checked={edit.music!.loop}
                  onChange={(ev) =>
                    patch({
                      loop: ev.target.checked,
                      duration: ev.target.checked
                        ? edit.music!.duration
                        : Math.min(
                            edit.music!.duration,
                            (asset?.meta.duration ?? duration) -
                              edit.music!.source_start,
                          ),
                    })
                  }
                />
                Repetir música
              </label>
              <p>
                Sem repetição, o restante fica sem música. A duração do vídeo é
                preservada.
              </p>
            </>
          ) : (
            <>
              {(["x", "y", "w", "h"] as const).map((field) => (
                <label key={field}>
                  {
                    {
                      x: "Posição X",
                      y: "Posição Y",
                      w: "Largura",
                      h: "Altura",
                    }[field]
                  }
                  <input
                    type="range"
                    min={field === "w" || field === "h" ? 0.02 : 0}
                    max={
                      field === "x"
                        ? 1 - edit.extra_video!.w
                        : field === "y"
                          ? 1 - edit.extra_video!.h
                          : field === "w"
                            ? 1 - edit.extra_video!.x
                            : 1 - edit.extra_video!.y
                    }
                    step=".01"
                    value={edit.extra_video![field]}
                    onChange={(ev) =>
                      patch({ [field]: Number(ev.target.value) })
                    }
                  />
                </label>
              ))}
              <label>
                Encaixe adicional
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
              <label className="check">
                <input
                  type="checkbox"
                  checked={edit.extra_video!.audio_enabled}
                  disabled={!asset?.meta.audio.length}
                  onChange={(ev) => patch({ audio_enabled: ev.target.checked })}
                />
                Ativar áudio do vídeo adicional
              </label>
              <p>
                Ordem: composição principal → vídeo adicional → legendas →
                título. O original continua fora deste intervalo.
              </p>
            </>
          )}
          <button
            onClick={() =>
              change(kind === "audio" ? { music: null } : { extra_video: null })
            }
          >
            Remover {kind === "audio" ? "música" : "vídeo adicional"} deste
            corte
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
export function useProjectFont(project: Project, family: string) {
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
          `url(/api/projects/${project.id}/fonts/${f.id})`,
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
  }, [project.id, family, project.assets?.length]);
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
      <label>
        Pesquisar fontes
        <input value={search} onChange={(ev) => setSearch(ev.target.value)} />
      </label>
      <label>
        Fonte verificada
        <select value={value} onChange={(ev) => onChange(ev.target.value)}>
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
}: {
  project: Project;
  edit: Edit;
  cutStart: number;
  at: number;
  playing: boolean;
  source: HTMLVideoElement | null;
  extraRef: React.RefObject<HTMLVideoElement | null>;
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
      node.gain.value = value;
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
    if (playing) void context.resume();
  }, [source, at, playing, edit, project.assets, cutStart]);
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
