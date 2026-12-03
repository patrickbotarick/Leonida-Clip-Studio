import React, { useRef } from "react";
import { Doc, ItemKey, Rect, bound, moveRect, textRect } from "./interaction";
import { Project } from "./domain";
export function CanvasControls({
  doc,
  project,
  selection,
  onChange,
  begin,
  end,
  cancel,
}: {
  doc: Doc;
  project: Project;
  selection: ItemKey;
  onChange: (d: Doc) => void;
  begin: () => void;
  end: () => void;
  cancel: () => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    drag = useRef<{
      x: number;
      y: number;
      rect: Rect;
      source: Doc;
      resize: boolean;
      bounds: DOMRect;
    } | null>(null);
  const key = selection.startsWith("caption:")
    ? "caption"
    : selection.startsWith('text:') ? 'text'
    : selection.startsWith("element:")
      ? "element"
      : selection;
  const element = doc.edit.elements.find(
    (e) => selection === `element:${e.id}`,
  );
  const style =
    key === "caption" ? doc.edit.caption_style : key==='text' ? (doc.edit.texts?.find(t=>selection===`text:${t.id}`)||doc.edit.title_layer) : doc.edit.title_layer;
  const rect: Rect =
    key === "element" && element
      ? element
      : key === "extra_video" && doc.edit.extra_video
        ? doc.edit.extra_video
        : key === "caption" || key === "title" || key==='text'
          ? textRect(
              style,
              doc.edit.caption_style.margin,
              key === "caption" ? doc.edit.caption_style.lines : 3,
            )
          : { x: 0, y: 0, w: 1, h: 1 };
  if (
    !["caption", "title", "text", "extra_video", "composition", "element"].includes(key)
  )
    return null;
  if (
    (key === "extra_video" && !doc.edit.extra_video) ||
    (key === "title" && !doc.edit.title_layer.enabled)
  )
    return null;
  const name =
    key === "caption"
      ? "Legenda"
      : key === "title"
        ? "Título"
        : key === "text"
          ? "Texto"
        : key === "extra_video" || key === "element"
          ? "Elemento adicional"
          : "Composição";
  function apply(
    source: Doc,
    r: Rect,
    dx: number,
    dy: number,
    resize: boolean,
  ) {
    const next = structuredClone(source);
    if (key === "element") {
      const layer = next.edit.elements.find(
        (e) => selection === `element:${e.id}`,
      );
      if (layer) {
        const moved = moveRect(r, dx, dy, resize);
        if (resize && (layer.kind === "circle" || layer.kind === "square")) {
          moved.w = Math.min(
            moved.w,
            1 - moved.x,
            ((1 - moved.y) * 1920) / 1080,
          );
          moved.h = (moved.w * 1080) / 1920;
        }
        Object.assign(layer, moved);
      }
    } else if (key === "extra_video" && next.edit.extra_video)
      Object.assign(next.edit.extra_video, moveRect(r, dx, dy, resize));
    else if (key === "caption" || key === "title" || key==='text') {
      const target =
        key === "caption" ? next.edit.caption_style : key==='text' ? next.edit.texts?.find(t=>selection===`text:${t.id}`) : next.edit.title_layer;
      if(!target)return;
      const moved = moveRect(r, dx, dy, resize),
        w = bound(moved.w, 0.2, 0.9);
      target.width = w;
      target.x = bound(moved.x + w / 2, 0.1, 0.9);
      target.y = bound(moved.y + moved.h / 2, 0.1, 0.9);
      if (resize)
        target.size = Math.round(bound((style.size * moved.h) / r.h, 20, 100));
    } else if (next.edit.layout.kind === "fill") {
      const l = next.edit.layout,
        sw = project.meta!.width * l.gameplay.w,
        sh = project.meta!.height * l.gameplay.h,
        f = Math.max(1080 / sw, 1920 / sh) * l.zoom;
      if (sw * f > 1081)
        l.pan_x = bound(l.pan_x - (dx * 1080) / (sw * f - 1080), 0, 1);
      if (sh * f > 1921)
        l.pan_y = bound(l.pan_y - (dy * 1920) / (sh * f - 1920), 0, 1);
    }
    onChange(next);
  }
  function down(ev: React.PointerEvent, resize = false) {
    ev.preventDefault();
    ev.stopPropagation();
    begin();
    ev.currentTarget.setPointerCapture(ev.pointerId);
    drag.current = {
      x: ev.clientX,
      y: ev.clientY,
      source: structuredClone(doc),
      rect: { ...rect },
      resize,
      bounds: host.current!.getBoundingClientRect(),
    };
  }
  function move(ev: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    apply(
      d.source,
      d.rect,
      (ev.clientX - d.x) / d.bounds.width,
      (ev.clientY - d.y) / d.bounds.height,
      d.resize,
    );
  }
  function up() {
    if (drag.current) {
      drag.current = null;
      end();
    }
  }
  return (
    <div
      ref={host}
      className="canvas-controls"
      onPointerMove={move}
      onPointerUp={up}
      onLostPointerCapture={up}
      onPointerCancel={() => {
        drag.current = null;
        cancel();
      }}
    >
      <div
        className={`canvas-selection ${key === "composition" ? "composition-selection" : ""}`}
        style={{
          left: rect.x * 100 + "%",
          top: rect.y * 100 + "%",
          width: rect.w * 100 + "%",
          height: rect.h * 100 + "%",
        }}
        role="button"
        tabIndex={0}
        aria-label={`Posicionar ${name}`}
        onPointerDown={(ev) => {
          if (key !== "composition") down(ev);
        }}
        onKeyDown={(ev) => {
          if (
            ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(ev.key)
          ) {
            ev.preventDefault();
            ev.stopPropagation();
            const step = ev.shiftKey ? 10 : 1;
            begin();
            apply(
              doc,
              rect,
              (ev.key === "ArrowLeft"
                ? -step
                : ev.key === "ArrowRight"
                  ? step
                  : 0) / 1080,
              (ev.key === "ArrowUp"
                ? -step
                : ev.key === "ArrowDown"
                  ? step
                  : 0) / 1920,
              false,
            );
            end();
          }
          if (ev.key === "Escape" && drag.current) {
            drag.current = null;
            cancel();
          }
        }}
      >
        <span className="selection-tag">{name}</span>
        {key !== "composition" && (
          <button
            className="canvas-resize"
            aria-label={`Redimensionar ${name}`}
            onPointerDown={(ev) => down(ev, true)}
            onKeyDown={(ev) => {
              if (
                ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
                  ev.key,
                )
              ) {
                ev.preventDefault();
                ev.stopPropagation();
                begin();
                apply(
                  doc,
                  rect,
                  ev.key === "ArrowLeft"
                    ? -0.01
                    : ev.key === "ArrowRight"
                      ? 0.01
                      : 0,
                  ev.key === "ArrowUp"
                    ? -0.01
                    : ev.key === "ArrowDown"
                      ? 0.01
                      : 0,
                  true,
                );
                end();
              }
            }}
          />
        )}
        {key === "composition" && doc.edit.layout.kind === "fill" && (
          <button
            className="image-pan"
            onPointerDown={(ev) => down(ev)}
            aria-label="Arrastar imagem do preenchimento"
          >
            ↔ Arrastar imagem
          </button>
        )}
      </div>
    </div>
  );
}
