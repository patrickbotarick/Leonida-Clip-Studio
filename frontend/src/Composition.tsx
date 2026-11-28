import React, { useEffect, useRef } from "react";
import { CaptionStyle, clamp, Edit, frames, Layout, Project } from "./domain";
import { textRect, Rect } from "./interaction";
import { useCaptionPlan, drawCaption } from "./CaptionLayout";
import { useProjectFont } from "./MediaTools";

function projected(
  source: CanvasImageSource,
  ctx: CanvasRenderingContext2D,
  sw: number,
  sh: number,
  layout: Layout,
) {
  ctx.fillStyle = layout.background;
  ctx.fillRect(0, 0, 1080, 1920);
  for (const { name, box } of frames(layout)) {
    const region = layout[name];
    if (!region) {
      ctx.fillStyle = "#253b52";
      ctx.fillRect(box.x * 1080, box.y * 1920, box.w * 1080, box.h * 1920);
      ctx.fillStyle = "#f4f0e8";
      ctx.font = "30px Arial";
      ctx.fillText(
        "Selecione a região da webcam",
        50,
        (box.y + box.h / 2) * 1920,
      );
      continue;
    }
    const sx = region.x * sw,
      sy = region.y * sh,
      rw = region.w * sw,
      rh = region.h * sh;
    const fw = box.w * 1080,
      fh = box.h * 1920;
    const fit =
      layout.kind === "fill"
        ? "cover"
        : ["fit", "title"].includes(layout.kind)
          ? "contain"
          : region.fit;
    const factor =
      (fit === "cover"
        ? Math.max(fw / rw, fh / rh)
        : Math.min(fw / rw, fh / rh)) *
      (layout.kind === "fill" ? layout.zoom : 1);
    const dw = rw * factor,
      dh = rh * factor;
    const x =
        box.x * 1080 +
        (fw - dw) * (layout.kind === "fill" ? layout.pan_x : 0.5),
      y =
        box.y * 1920 +
        (fh - dh) * (layout.kind === "fill" ? layout.pan_y : 0.5);
    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x * 1080, box.y * 1920, fw, fh);
    ctx.clip();
    ctx.drawImage(source, sx, sy, rw, rh, x, y, dw, dh);
    ctx.restore();
  }
}
function textLayer(
  ctx: CanvasRenderingContext2D,
  text: string,
  style: CaptionStyle,
  currentWord?: string,
  progress = 0,
) {
  const half = Math.min(style.width / 2, 0.5 - style.margin),
    x = clamp(style.x, style.margin + half, 1 - style.margin - half) * 1080;
  const columns = Math.max(5, Math.floor((1080 * style.width) / style.size));
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      if (line.length + word.length + 1 > columns && line) {
        lines.push(line);
        line = "";
      }
      line += (line ? " " : "") + word;
    }
    lines.push(line);
  }
  ctx.font = `${style.size}px "${style.font}"`;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = style.outline * 2;
  ctx.strokeStyle = style.outline_color;
  const group = currentWord
    ? Math.max(
        0,
        Math.floor(
          lines.findIndex((line) => line.includes(currentWord.trim())) /
            style.lines,
        ),
      )
    : Math.min(
        Math.ceil(lines.length / style.lines) - 1,
        Math.floor(progress * Math.ceil(lines.length / style.lines)),
      );
  const shown = lines.slice(group * style.lines, (group + 1) * style.lines);
  const lh = style.size * 1.2,
    halfHeight = Math.min(0.45, (shown.length * lh) / 2 / 1920),
    y =
      clamp(style.y, style.margin + halfHeight, 1 - style.margin - halfHeight) *
      1920;
  shown.forEach((line, i) => {
    const at = y + (i - (shown.length - 1) / 2) * lh,
      w = ctx.measureText(line).width;
    if (style.background) {
      ctx.fillStyle = `rgba(16,19,26,${style.background_opacity ?? 1})`;
      ctx.fillRect(x - w / 2 - 12, at - lh / 2, w + 24, lh);
    }
    ctx.textAlign = "center";
    ctx.fillStyle = style.color;
    ctx.strokeText(line, x, at);
    ctx.fillText(line, x, at);
    if (currentWord) {
      const idx = line.indexOf(currentWord.trim());
      if (idx >= 0) {
        ctx.textAlign = "left";
        ctx.fillStyle = style.highlight;
        ctx.fillText(
          currentWord.trim(),
          x - w / 2 + ctx.measureText(line.slice(0, idx)).width,
          at,
        );
      }
    }
  });
}

export function Composition({
  project,
  edit,
  at,
  video,
  onSelect,
  guides = false,
  canvasRef,
  extraVideo,
  cutStart = 0,
  elementMedia,
}: {
  project: Project;
  edit: Edit;
  at: number;
  video: HTMLVideoElement | null;
  onSelect?: (name: string) => void;
  guides?: boolean;
  canvasRef?: React.RefObject<HTMLCanvasElement | null>;
  extraVideo?: HTMLVideoElement | null;
  cutStart?: number;
  elementMedia?: Record<string, HTMLVideoElement | HTMLImageElement>;
}) {
  useProjectFont(
    project,
    edit.caption_style.font,
    edit.caption_style.bold,
    edit.caption_style.italic,
  );
  const { plan } = useCaptionPlan(project, edit);
  const local = useRef<HTMLCanvasElement>(null);
  const canvas = canvasRef ?? local;
  useEffect(() => {
    let frame = 0;
    let gone = false;
    const poster = new Image();
    if (project.thumbnail)
      poster.src = `/api/projects/${project.id}/assets/${project.thumbnail}`;
    function paint() {
      if (gone) return;
      cancelAnimationFrame(frame);
      const ctx = canvas.current?.getContext("2d");
      if (ctx) {
        const source =
          video && video.readyState >= 2
            ? video
            : poster.complete && poster.naturalWidth
              ? poster
              : null;
        if (source)
          projected(
            source,
            ctx,
            source instanceof HTMLVideoElement
              ? source.videoWidth
              : source.naturalWidth,
            source instanceof HTMLVideoElement
              ? source.videoHeight
              : source.naturalHeight,
            edit.layout,
          );
        else {
          ctx.fillStyle = edit.layout.background;
          ctx.fillRect(0, 0, 1080, 1920);
        }
        const now = video?.currentTime ?? at;
        const tracks = new Map(
          (edit.tracks ?? []).map((t, i) => [t.id, { ...t, order: i }]),
        );
        for (const layer of [...(edit.elements ?? [])].sort(
          (a, b) =>
            (tracks.get(a.track_id)?.order ?? 0) -
            (tracks.get(b.track_id)?.order ?? 0),
        )) {
          if (layer.kind && layer.kind !== "media") {
            if (
              !layer.visible ||
              !tracks.get(layer.track_id)?.visible ||
              now - cutStart < layer.clip_start ||
              now - cutStart >= layer.clip_start + layer.duration
            )
              continue;
            const x = layer.x * 1080,
              y = layer.y * 1920,
              w = layer.w * 1080,
              h = layer.h * 1920;
            ctx.save();
            ctx.globalAlpha = layer.opacity ?? 1;
            ctx.fillStyle = layer.color ?? "#FFFFFF";
            ctx.strokeStyle = layer.border_color ?? "#10131A";
            ctx.lineWidth = layer.border_width ?? 0;
            ctx.beginPath();
            if (layer.kind === "circle")
              ctx.ellipse(
                x + w / 2,
                y + h / 2,
                w / 2,
                h / 2,
                0,
                0,
                Math.PI * 2,
              );
            else
              ctx.roundRect(
                x,
                y,
                w,
                h,
                Math.min(layer.radius ?? 0, w / 2, h / 2),
              );
            ctx.fill();
            if ((layer.border_width ?? 0) > 0) ctx.stroke();
            ctx.restore();
            continue;
          }
          const media = elementMedia?.[layer.id];
          if (
            !media ||
            !layer.visible ||
            !tracks.get(layer.track_id)?.visible ||
            now - cutStart < layer.clip_start ||
            now - cutStart >= layer.clip_start + layer.duration
          )
            continue;
          const sw =
              media instanceof HTMLVideoElement
                ? media.videoWidth
                : media.naturalWidth,
            sh =
              media instanceof HTMLVideoElement
                ? media.videoHeight
                : media.naturalHeight;
          if (!sw || !sh) continue;
          const x = layer.x * 1080,
            y = layer.y * 1920,
            w = layer.w * 1080,
            h = layer.h * 1920;
          const factor =
              layer.fit === "cover"
                ? Math.max(w / sw, h / sh)
                : Math.min(w / sw, h / sh),
            dw = sw * factor,
            dh = sh * factor;
          ctx.save();
          ctx.beginPath();
          ctx.rect(x, y, w, h);
          ctx.clip();
          ctx.drawImage(media, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
          ctx.restore();
        }
        const page = plan?.pages.find((p) => p.start <= now && now < p.end);
        if (page) drawCaption(ctx, page, edit.caption_style, now);
        const t = edit.title_layer;
        if (t.enabled && t.start <= now && now < t.end)
          textLayer(ctx, t.text, { ...edit.caption_style, ...t, lines: 3 });
        if (guides) {
          const m = edit.caption_style.margin;
          ctx.setLineDash([10, 10]);
          ctx.strokeStyle = "#39D7E8aa";
          ctx.lineWidth = 2;
          ctx.strokeRect(
            m * 1080,
            m * 1920,
            (1 - 2 * m) * 1080,
            (1 - 2 * m) * 1920,
          );
          ctx.setLineDash([]);
        }
      }
      if (video && !video.paused) frame = requestAnimationFrame(paint);
    }
    const extraMedia = Object.values(elementMedia ?? {});
    for (const el of extraMedia)
      for (const name of ["load", "loadeddata", "seeked"])
        el.addEventListener(name, paint);
    poster.onload = paint;
    document.fonts.addEventListener("loadingdone", paint);
    for (const name of ["play", "timeupdate", "seeked", "loadeddata"])
      video?.addEventListener(name, paint);
    paint();
    return () => {
      gone = true;
      for (const el of extraMedia)
        for (const name of ["load", "loadeddata", "seeked"])
          el.removeEventListener(name, paint);
      document.fonts.removeEventListener("loadingdone", paint);
      cancelAnimationFrame(frame);
      for (const name of ["play", "timeupdate", "seeked", "loadeddata"])
        video?.removeEventListener(name, paint);
    };
  }, [
    plan,
    project.id,
    project.thumbnail,
    edit,
    video,
    at,
    guides,
    extraVideo,
    cutStart,
  ]);
  return (
    <canvas
      ref={canvas}
      width={1080}
      height={1920}
      className="composition"
      aria-label="Composição vertical aproximada"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect(),
          x = (e.clientX - r.left) / r.width,
          y = (e.clientY - r.top) / r.height;
        const inside = (box: Rect) =>
          x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
        const t = edit.title_layer,
          extra = [...(edit.elements ?? [])]
            .reverse()
            .find(
              (e) =>
                e.visible &&
                edit.tracks.find((t) => t.id === e.track_id)?.visible &&
                at - cutStart >= e.clip_start &&
                at - cutStart < e.clip_start + e.duration &&
                inside(e),
            );
        onSelect?.(
          t.enabled &&
            t.start <= at &&
            at < t.end &&
            inside(textRect(t, edit.caption_style.margin, 3))
            ? "Título"
            : edit.captions.some((b) => b.start <= at && at < b.end) &&
                inside(
                  textRect(
                    edit.caption_style,
                    edit.caption_style.margin,
                    edit.caption_style.lines,
                  ),
                )
              ? "Legendas"
              : extra &&
                  at - cutStart >= extra.clip_start &&
                  at - cutStart < extra.clip_start + extra.duration &&
                  inside(extra)
                ? `element:${extra.id}`
                : "Enquadramento",
        );
      }}
    />
  );
}
