import React, { useEffect, useRef, useState } from "react";
import { Project, stamp } from "./domain";
import {
  Doc,
  ItemKey,
  bound,
  dragSeconds,
  pixelsPerSecond,
  pointerTime,
  intervalEdit,
} from "./interaction";

export function Timeline({
  doc,
  project,
  at,
  seek,
  selection,
  select,
  onChange,
  begin,
  end,
  cancel,
  height,
  setHeight,
}: {
  doc: Doc;
  project: Project;
  at: number;
  seek: (t: number) => void;
  selection: ItemKey;
  select: (k: ItemKey) => void;
  onChange: (d: Doc) => void;
  begin: () => void;
  end: () => void;
  cancel: () => void;
  height: number;
  setHeight: (n: number) => void;
}) {
  const [zoom, setZoom] = useState(1),
    [context, setContext] = useState(false),
    [view, setView] = useState({ start: doc.cut.start, end: doc.cut.end }),
    [width, setWidth] = useState(600);
  const scroll = useRef<HTMLDivElement>(null),
    drag = useRef<{
      key: ItemKey;
      mode: string;
      x: number;
      scroll: number;
      pps: number;
      doc: Doc;
    } | null>(null),
    cursor = useRef(false),
    resize = useRef<{ y: number; h: number } | null>(null);
  useEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const pps = pixelsPerSecond(width, view.end - view.start, zoom),
    contentWidth = Math.max(width, (view.end - view.start) * pps);
  const px = (t: number) => (t - view.start) * pps;
  const fit = (full = context) => {
    setView(
      full
        ? {
            start: Math.max(0, doc.cut.start - 10),
            end: Math.min(project.meta!.duration, doc.cut.end + 10),
          }
        : { start: doc.cut.start, end: doc.cut.end },
    );
    setZoom(1);
    if (scroll.current) scroll.current.scrollLeft = 0;
  };
  function sourceLength(key: ItemKey, snapshot = doc) {
    const l = key.startsWith("element:")
      ? snapshot.edit.elements.find((e) => key === `element:${e.id}`)
      : key === "music"
        ? snapshot.edit.music
        : key === "extra_video"
          ? snapshot.edit.extra_video
          : null;
    return (
      project.assets?.find((a) => a.id === l?.asset_id)?.meta.duration ??
      project.meta!.duration
    );
  }
  function start(ev: React.PointerEvent, key: ItemKey, mode: string) {
    ev.stopPropagation();
    select(key);
    ev.currentTarget.setPointerCapture(ev.pointerId);
    begin();
    drag.current = {
      key,
      mode,
      x: ev.clientX,
      scroll: scroll.current!.scrollLeft,
      pps,
      doc: structuredClone(doc),
    };
  }
  function move(ev: React.PointerEvent) {
    if (resize.current) {
      setHeight(
        bound(
          resize.current.h + resize.current.y - ev.clientY,
          150,
          innerHeight * 0.6,
        ),
      );
      return;
    }
    const el = scroll.current;
    if (!el) return;
    if (cursor.current) {
      seek(
        bound(
          pointerTime(
            ev.clientX,
            el.getBoundingClientRect().left,
            el.scrollLeft,
            pps,
            view.start,
          ),
          context ? view.start : doc.cut.start,
          context ? view.end : doc.cut.end,
        ),
      );
      return;
    }
    const d = drag.current;
    if (!d) return;
    const rect = el.getBoundingClientRect();
    if (ev.clientX > rect.right - 28) el.scrollLeft += 14;
    else if (ev.clientX < rect.left + 28) el.scrollLeft -= 14;
    onChange(
      intervalEdit(
        d.doc,
        d.key,
        d.mode,
        dragSeconds(ev.clientX, d.x, el.scrollLeft, d.scroll, d.pps),
        project.meta!.duration,
        sourceLength(d.key, d.doc),
      ),
    );
  }
  function finish() {
    if (drag.current) {
      drag.current = null;
      end();
    }
    cursor.current = false;
    resize.current = null;
  }
  function keyboard(ev: React.KeyboardEvent, key: ItemKey, mode: string) {
    if (ev.key === "Enter") {
      select(key);
      return;
    }
    if (!["ArrowLeft", "ArrowRight"].includes(ev.key)) return;
    ev.preventDefault();
    ev.stopPropagation();
    select(key);
    begin();
    onChange(
      intervalEdit(
        doc,
        key,
        mode,
        (ev.key === "ArrowLeft" ? -1 : 1) * (ev.shiftKey ? 1 : 0.1),
        project.meta!.duration,
        sourceLength(key),
      ),
    );
    end();
  }
  function block(
    key: ItemKey,
    label: string,
    startTime: number,
    endTime: number,
    klass: string,
  ) {
    const left = Math.max(view.start, startTime),
      right = Math.min(view.end, endTime);
    if (left >= right) return null;
    const music = key === "music" ? doc.edit.music : null;
    return (
      <div
        className={`timeline-item ${klass} ${selection === key ? "selected" : ""}`}
        key={key}
        style={{ left: px(left), width: Math.max(10, (right - left) * pps) }}
        role="button"
        tabIndex={0}
        aria-label={`Bloco ${label}`}
        aria-pressed={selection === key}
        onClick={() => {
          select(key);
          if (key.startsWith("caption:")) seek(startTime);
        }}
        onPointerDown={(ev) =>
          key === "composition"
            ? (ev.stopPropagation(), select(key))
            : start(ev, key, "move")
        }
        onKeyDown={(ev) => keyboard(ev, key, "move")}
      >
        {music && (
          <>
            <span
              className="fade-shape fade-in"
              style={{
                width:
                  Math.min(100, (music.fade_in / music.duration) * 100) + "%",
              }}
            />
            <span
              className="fade-shape fade-out"
              style={{
                width:
                  Math.min(100, (music.fade_out / music.duration) * 100) + "%",
              }}
            />
          </>
        )}
        {key.startsWith("element:") &&
          project.assets?.some(
            (a) =>
              a.id ===
                doc.edit.elements.find((e) => key === `element:${e.id}`)
                  ?.asset_id &&
              (a.thumbnail || a.kind === "image"),
          ) && (
            <img
              className="timeline-asset-thumb"
              src={`/api/projects/${project.id}/media-assets/${doc.edit.elements.find((e) => key === `element:${e.id}`)?.asset_id}?poster=true`}
              alt=""
            />
          )}
        <span className="timeline-item-label">{label}</span>
        {(["start", "end"] as const).map((edge) => (
          <button
            key={edge}
            className={`edge ${edge}`}
            aria-label={`${edge === "start" ? "Entrada" : "Saída"} de ${label}`}
            onPointerDown={(ev) => start(ev, key, edge)}
            onKeyDown={(ev) => keyboard(ev, key, edge)}
            onClick={(ev) => ev.stopPropagation()}
          />
        ))}
        {music &&
          (["in", "out"] as const).map((which) => (
            <button
              key={which}
              className="fade-handle"
              aria-label={`Fade-${which} da música`}
              title={`Fade-${which}: ${(which === "in" ? music.fade_in : music.fade_out).toFixed(2)} s`}
              style={{
                left:
                  (which === "in"
                    ? (music.fade_in / music.duration) * 100
                    : 100 - (music.fade_out / music.duration) * 100) + "%",
              }}
              onPointerDown={(ev) => start(ev, key, `fade-${which}`)}
              onKeyDown={(ev) => keyboard(ev, key, `fade-${which}`)}
              onClick={(ev) => ev.stopPropagation()}
            />
          ))}
      </div>
    );
  }
  const c = doc.cut,
    e = doc.edit,
    total = c.end - c.start;
  return (
    <section
      className="visual-timeline"
      style={{ height }}
      aria-label="Linha do tempo do corte"
    >
      <div
        className="timeline-resizer"
        role="separator"
        tabIndex={0}
        aria-label="Altura da timeline"
        aria-orientation="horizontal"
        aria-valuemin={150}
        aria-valuemax={Math.round(innerHeight * 0.6)}
        aria-valuenow={Math.round(height)}
        onPointerDown={(ev) => {
          ev.currentTarget.setPointerCapture(ev.pointerId);
          resize.current = { y: ev.clientY, h: height };
        }}
        onPointerMove={move}
        onPointerUp={finish}
        onKeyDown={(ev) => {
          if (["ArrowUp", "ArrowDown"].includes(ev.key)) {
            ev.preventDefault();
            ev.stopPropagation();
            setHeight(
              bound(
                height + (ev.key === "ArrowUp" ? 20 : -20),
                150,
                innerHeight * 0.6,
              ),
            );
          }
        }}
      />
      <div className="timeline-toolbar">
        <strong>Timeline</strong>
        <span className="mono">
          {at < c.start
            ? `Contexto anterior · ${stamp(c.start - at)} antes`
            : at > c.end
              ? `Contexto posterior · ${stamp(at - c.end)} depois`
              : stamp(at - c.start)}{" "}
          / {stamp(total)}
        </span>
        <small>Original {stamp(at)}</small>
        <button
          onClick={() => {
            setContext(!context);
            fit(!context);
          }}
          className={context ? "selected" : ""}
        >
          Ajustar no original
        </button>
        <button onClick={() => fit()}>Ajustar à duração</button>
        <label>
          Zoom
          <input
            aria-label="Zoom da timeline"
            type="range"
            min="1"
            max="12"
            step=".25"
            value={zoom}
            onChange={(ev) => setZoom(+ev.target.value)}
          />
        </label>
      </div>
      <div className="timeline-grid">
        <div className="track-labels">
          <div>CLIPE</div>
          {["Vídeo principal / áudio", "Legendas", "Título", "Música"].map(
            (name, i) => (
              <button
                key={name}
                onClick={() =>
                  select(
                    (
                      [
                        "composition",
                        `caption:${e.captions[0]?.id ?? ""}`,
                        "title",
                        "music",
                        "extra_video",
                      ] as ItemKey[]
                    )[i],
                  )
                }
              >
                {name}
              </button>
            ),
          )}
          {e.tracks.map((t) => (
            <button
              key={t.id}
              onClick={() =>
                select(
                  e.elements.find((e) => e.track_id === t.id)
                    ? `element:${e.elements.find((e) => e.track_id === t.id)!.id}`
                    : "extra_video",
                )
              }
            >
              {t.name}
              {!t.visible ? " · oculta" : ""}
            </button>
          ))}
        </div>
        <div ref={scroll} className="timeline-scroll">
          <div
            className="timeline-content"
            style={{ width: contentWidth }}
            onPointerMove={move}
            onPointerUp={finish}
            onLostPointerCapture={finish}
            onPointerCancel={() => {
              drag.current = null;
              cursor.current = false;
              cancel();
            }}
            onKeyDown={(ev) => {
              if (ev.key === "Escape" && drag.current) {
                drag.current = null;
                cancel();
              }
            }}
          >
            <div
              className="time-ruler"
              role="slider"
              aria-label="Cursor da timeline"
              aria-valuemin={context ? view.start - c.start : 0}
              aria-valuemax={context ? view.end - c.start : total}
              aria-valuenow={at - c.start}
              aria-valuetext={`${stamp(at - c.start)} do clipe; ${stamp(at)} no original`}
              tabIndex={0}
              onPointerDown={(ev) => {
                cursor.current = true;
                ev.currentTarget.setPointerCapture(ev.pointerId);
                move(ev);
              }}
              onKeyDown={(ev) => {
                if (
                  ["ArrowLeft", "ArrowRight", "Home", "End"].includes(ev.key)
                ) {
                  ev.preventDefault();
                  ev.stopPropagation();
                  seek(
                    ev.key === "Home"
                      ? c.start
                      : ev.key === "End"
                        ? c.end
                        : bound(
                            at +
                              (ev.key === "ArrowLeft" ? -0.1 : 0.1) *
                                (ev.shiftKey ? 10 : 1),
                            context ? view.start : c.start,
                            context ? view.end : c.end,
                          ),
                  );
                }
              }}
            >
              {Array.from(
                { length: Math.ceil(contentWidth / 90) + 1 },
                (_, i) => {
                  const t = view.start + (i * 90) / pps;
                  return (
                    <span key={i} style={{ left: i * 90 }}>
                      {t < c.start ? "-" : ""}
                      {stamp(Math.abs(t - c.start))}
                    </span>
                  );
                },
              )}
            </div>
            <div className="track">
              {block("composition", "Vídeo principal", c.start, c.end, "video")}
            </div>
            <div className="track captions">
              {e.captions.map((b) =>
                block(`caption:${b.id}`, b.text, b.start, b.end, "caption"),
              )}
            </div>
            <div className="track">
              {e.title_layer.enabled &&
                block(
                  "title",
                  e.title_layer.text || "Título",
                  e.title_layer.start,
                  e.title_layer.end,
                  "title",
                )}
            </div>
            <div className="track">
              {e.music &&
                block(
                  "music",
                  "Música",
                  c.start + e.music.clip_start,
                  c.start + e.music.clip_start + e.music.duration,
                  "music",
                )}
            </div>
            {e.tracks.map((t) => (
              <div
                className="track"
                key={t.id}
                style={{ opacity: t.visible ? 1 : 0.45 }}
              >
                {e.elements
                  .filter((e) => e.track_id === t.id)
                  .map((item) =>
                    block(
                      `element:${item.id}`,
                      item.kind && item.kind !== "media"
                        ? {
                            rectangle: "Retângulo",
                            square: "Quadrado",
                            circle: "Círculo",
                          }[item.kind]
                        : (project.assets?.find((a) => a.id === item.asset_id)
                            ?.name ?? "Asset indisponível"),
                      c.start + item.clip_start,
                      c.start + item.clip_start + item.duration,
                      "extra-video",
                    ),
                  )}
              </div>
            ))}
            <button
              className="timeline-cursor"
              aria-label="Arrastar cursor"
              style={{ left: px(at) }}
              onPointerDown={(ev) => {
                ev.stopPropagation();
                cursor.current = true;
                ev.currentTarget.setPointerCapture(ev.pointerId);
              }}
            >
              <span />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
