import React, { useState } from "react";
import {
  Edit,
  Element,
  MediaAsset,
  Project,
  uid,
  clamp,
  stamp,
} from "./domain";
import { ImportFile, upload } from "./MediaTools";

export function Elements({
  project,
  edit,
  change,
  refresh,
  at,
  duration,
  selected,
  select,
}: {
  project: Project;
  edit: Edit;
  change: (p: Partial<Edit>) => void;
  refresh: () => void;
  at: number;
  duration: number;
  selected: string;
  select: (id: string) => void;
}) {
  const [imported, setImported] = useState<MediaAsset[]>([]),
    [error, setError] = useState("");
  const assets = [...(project.assets ?? []), ...imported].filter(
    (a, i, all) =>
      ["video", "image"].includes(a.kind) &&
      all.findIndex((b) => b.id === a.id) === i,
  );
  const tracks = edit.tracks,
    elements = edit.elements;
  const item = elements.find((e) => `element:${e.id}` === selected);
  const asset = assets.find((a) => a.id === item?.asset_id);
  const collision = (next: Element) =>
    elements.some(
      (e) =>
        e.id !== next.id &&
        e.track_id === next.track_id &&
        Math.max(e.clip_start, next.clip_start) <
          Math.min(e.clip_start + e.duration, next.clip_start + next.duration) -
            0.001,
    );
  function patch(p: Partial<Element>) {
    if (!item) return;
    const next = { ...item, ...p };
    if (next.kind === "circle" || next.kind === "square") {
      if (p.h !== undefined) next.w = (next.h * 1920) / 1080;
      else if (p.w !== undefined) next.h = (next.w * 1080) / 1920;
      if (next.x + next.w > 1 || next.y + next.h > 1) {
        setError("A forma proporcional deve caber no canvas.");
        return;
      }
    }
    if (collision(next)) {
      setError(
        "Há outro elemento nesse intervalo da faixa. Escolha outra faixa ou ajuste o início.",
      );
      return;
    }
    setError("");
    change({ elements: elements.map((e) => (e.id === item.id ? next : e)) });
  }
  function add(a: MediaAsset, copy?: Element) {
    const start = clamp(at, 0, Math.max(0, duration - 0.05)),
      len = Math.min(
        copy?.duration ?? (a.kind === "image" ? 3 : a.meta.duration),
        duration - start,
      );
    let target = tracks.find(
      (t) =>
        !elements.some(
          (e) =>
            e.track_id === t.id &&
            Math.max(e.clip_start, start) <
              Math.min(e.clip_start + e.duration, start + len),
        ),
    );
    let nextTracks = tracks;
    if (!target) {
      target = {
        id: uid(),
        name: `Adicionais ${tracks.length + 1}`,
        visible: true,
      };
      nextTracks = [...tracks, target];
    }
    const layer: Element = {
      ...(copy ?? {
        asset_id: a.id,
        source_start: 0,
        x: 0.55,
        y: 0.5,
        w: 0.4,
        h: 0.3,
        fit: "contain",
        audio_enabled: false,
        volume: 1,
        visible: true,
      }),
      id: uid(),
      track_id: target.id,
      clip_start: start,
      duration: len,
    };
    change({ tracks: nextTracks, elements: [...elements, layer] });
    select(`element:${layer.id}`);
  }
  function addShape(kind: "rectangle" | "square" | "circle", copy?: Element) {
    const id = uid(),
      track = {
        id: uid(),
        name: "Formas " + (tracks.length + 1),
        visible: true,
      };
    const clip_start = clamp(at, 0, Math.max(0, duration - 0.05));
    const w = kind === "rectangle" ? 0.9 : 0.3,
      h = kind === "rectangle" ? 0.05 : (w * 1080) / 1920;
    const shape: Element = {
      ...(copy ?? {
        asset_id: "",
        kind,
        color: "#FFFFFF",
        opacity: 1,
        border_color: "#10131A",
        border_width: 0,
        radius: 0,
        source_start: 0,
        x: 0.05,
        y: 0.3,
        w,
        h,
        fit: "contain",
        audio_enabled: false,
        volume: 0,
        visible: true,
      }),
      id,
      track_id: track.id,
      clip_start,
      duration: Math.min(copy?.duration ?? 3, duration - clip_start),
    };
    change({ tracks: [...tracks, track], elements: [...elements, shape] });
    select(`element:${id}`);
  }
  return (
    <div className="elements-panel">
      <h3>Elementos e biblioteca local</h3>
      <fieldset>
        <legend>Sólidos e formas nativas</legend>
        <div className="inline-actions">
          <button onClick={() => addShape("rectangle")}>
            Retângulo / faixa branca
          </button>
          <button onClick={() => addShape("square")}>Quadrado</button>
          <button onClick={() => addShape("circle")}>Círculo</button>
        </div>
      </fieldset>
      <p className="small muted">
        Importe uma vez e reutilize. Faixas inferiores nesta lista são
        desenhadas acima. Título e legendas permanecem no topo.
      </p>
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      <ImportFile
        label="Importar vídeo ou imagem"
        accept=".mp4,.mkv,.mov,.webm,.png,.jpg,.jpeg"
        onFile={async (file) => {
          const a = await upload(
            project,
            /\.(png|jpe?g)$/i.test(file.name) ? "image" : "video",
            file,
          );
          setImported((v) => [...v, a]);
          refresh();
          add(a);
        }}
      />
      <details open={!item}>
        <summary>Assets do projeto ({assets.length})</summary>
        <div className="asset-library">
          {assets.map((a) => (
            <article key={a.id}>
              <div>
                {a.kind === "image" ? (
                  <img
                    loading="lazy"
                    src={`/api/projects/${project.id}/media-assets/${a.id}`}
                    alt=""
                  />
                ) : a.thumbnail ? (
                  <img
                    loading="lazy"
                    src={`/api/projects/${project.id}/media-assets/${a.id}?poster=true`}
                    alt=""
                  />
                ) : (
                  <video
                    muted
                    preload="metadata"
                    src={`/api/projects/${project.id}/media-assets/${a.id}`}
                  />
                )}
                <strong>
                  {a.name}
                  {a.available === false ? " · arquivo indisponível" : ""}
                </strong>
                <small>
                  {a.meta.width} × {a.meta.height}
                  {a.kind === "video"
                    ? ` · ${stamp(a.meta.duration)}`
                    : " · imagem"}
                </small>
              </div>
              <button disabled={a.available === false} onClick={() => add(a)}>
                Adicionar no cursor
              </button>
            </article>
          ))}
        </div>
      </details>
      <h4>Faixas adicionais</h4>
      <button
        onClick={() =>
          change({
            tracks: [
              ...tracks,
              {
                id: uid(),
                name: `Adicionais ${tracks.length + 1}`,
                visible: true,
              },
            ],
          })
        }
      >
        Adicionar faixa
      </button>
      {tracks.map((t, i) => (
        <div className="element-track" key={t.id}>
          <label>
            <input
              type="checkbox"
              checked={t.visible}
              onChange={(e) =>
                change({
                  tracks: tracks.map((v) =>
                    v.id === t.id ? { ...v, visible: e.target.checked } : v,
                  ),
                })
              }
            />{" "}
            {t.name}
          </label>
          <button
            title="Mover faixa abaixo na composição"
            disabled={!i}
            onClick={() => {
              const next = [...tracks];
              [next[i - 1], next[i]] = [next[i], next[i - 1]];
              change({ tracks: next });
            }}
          >
            ↑
          </button>
          <button
            title="Mover faixa acima na composição"
            disabled={i === tracks.length - 1}
            onClick={() => {
              const next = [...tracks];
              [next[i], next[i + 1]] = [next[i + 1], next[i]];
              change({ tracks: next });
            }}
          >
            ↓
          </button>
          {elements
            .filter((e) => e.track_id === t.id)
            .map((e) => (
              <button
                key={e.id}
                className={item?.id === e.id ? "selected" : ""}
                onClick={() => select(`element:${e.id}`)}
              >
                {e.kind && e.kind !== "media"
                  ? {
                      rectangle: "Retângulo",
                      square: "Quadrado",
                      circle: "Círculo",
                    }[e.kind]
                  : (assets.find((a) => a.id === e.asset_id)?.name ??
                    "Arquivo indisponível")}{" "}
                · {stamp(e.clip_start)}
              </button>
            ))}
        </div>
      ))}
      {item && (
        <section>
          <h4>
            {item.kind && item.kind !== "media"
              ? "Forma nativa"
              : (asset?.name ?? "Asset indisponível")}
          </h4>
          {item.kind && item.kind !== "media" && (
            <>
              <label>
                Cor da forma
                <input
                  type="color"
                  value={item.color ?? "#FFFFFF"}
                  onChange={(e) => patch({ color: e.target.value })}
                />
              </label>
              <label>
                Opacidade
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".05"
                  value={item.opacity ?? 1}
                  onChange={(e) => patch({ opacity: +e.target.value })}
                />
              </label>
              <label>
                Cor da borda
                <input
                  type="color"
                  value={item.border_color ?? "#10131A"}
                  onChange={(e) => patch({ border_color: e.target.value })}
                />
              </label>
              <label>
                Espessura da borda (px)
                <input
                  type="number"
                  min="0"
                  max="30"
                  value={item.border_width ?? 0}
                  onChange={(e) =>
                    patch({ border_width: clamp(+e.target.value, 0, 30) })
                  }
                />
              </label>
              {item.kind === "rectangle" && (
                <label>
                  Cantos arredondados (px)
                  <input
                    type="number"
                    min="0"
                    max="200"
                    value={item.radius ?? 0}
                    onChange={(e) =>
                      patch({ radius: clamp(+e.target.value, 0, 200) })
                    }
                  />
                </label>
              )}
              <p className="small muted">
                Use as setas da faixa para enviar para frente/trás. Título e
                legendas ficam acima.
              </p>
            </>
          )}
          <label>
            Faixa
            <select
              value={item.track_id}
              onChange={(e) => patch({ track_id: e.target.value })}
            >
              {tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          {(
            [
              "clip_start",
              "duration",
              "source_start",
              "x",
              "y",
              "w",
              "h",
            ] as const
          )
            .filter(
              (k) =>
                k !== "source_start" ||
                ((!item.kind || item.kind === "media") &&
                  asset?.kind !== "image"),
            )
            .map((k) => (
              <label key={k}>
                {
                  {
                    clip_start: "Entrada no corte (s)",
                    duration: "Duração (s)",
                    source_start: "Entrada na mídia (s)",
                    x: "Posição X",
                    y: "Posição Y",
                    w: "Largura",
                    h: "Altura",
                  }[k]
                }
                <input
                  type="number"
                  step=".01"
                  min={["duration", "w", "h"].includes(k) ? 0.01 : 0}
                  max={
                    ["x", "y", "w", "h"].includes(k)
                      ? 1
                      : k === "source_start"
                        ? asset?.meta.duration
                        : duration
                  }
                  value={item[k]}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (!Number.isFinite(v)) return;
                    const next = { ...item, [k]: v };
                    if (
                      next.x + next.w > 1 ||
                      next.y + next.h > 1 ||
                      next.duration <= 0 ||
                      next.clip_start < 0 ||
                      next.clip_start + next.duration > duration + 0.001 ||
                      next.source_start < 0 ||
                      (asset?.kind === "video" &&
                        next.source_start + next.duration >
                          asset.meta.duration + 0.01)
                    ) {
                      setError(
                        "Limites fora do corte, da fonte ou do canvas. Ajuste duração/posição primeiro.",
                      );
                      return;
                    }
                    patch({ [k]: v });
                  }}
                />
              </label>
            ))}
          <label>
            Encaixe
            <select
              value={item.fit}
              onChange={(e) =>
                patch({ fit: e.target.value as "contain" | "cover" })
              }
            >
              <option value="contain">Ajustar · preservar proporção</option>
              <option value="cover">Preencher · recortar</option>
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={item.visible}
              onChange={(e) => patch({ visible: e.target.checked })}
            />{" "}
            Mostrar elemento
          </label>
          {asset?.kind === "video" && (
            <>
              <label className="check">
                <input
                  type="checkbox"
                  checked={item.audio_enabled}
                  onChange={(e) => patch({ audio_enabled: e.target.checked })}
                />{" "}
                Áudio do elemento (opt-in)
              </label>
              <label>
                Volume do elemento (%)
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={Math.round(item.volume * 100)}
                  onChange={(e) =>
                    patch({ volume: clamp(+e.target.value / 100, 0, 2) })
                  }
                />
              </label>
            </>
          )}
          <div className="inline-actions">
            <button
              disabled={!asset && (!item.kind || item.kind === "media")}
              onClick={() =>
                item.kind && item.kind !== "media"
                  ? addShape(item.kind, item)
                  : asset && add(asset, item)
              }
            >
              Duplicar no cursor
            </button>
            <button
              className="danger"
              onClick={() => {
                change({ elements: elements.filter((e) => e.id !== item.id) });
                select("extra_video");
              }}
            >
              Remover elemento
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
