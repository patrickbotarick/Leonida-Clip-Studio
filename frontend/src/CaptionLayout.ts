import { useEffect, useState } from "react";
import { api, CaptionStyle, Edit, Project, clamp } from "./domain";
export type CaptionPage = {
  id: string;
  block_id: string;
  start: number;
  end: number;
  font_size: number;
  line_height: number;
  box: { x: number; y: number; w: number; h: number };
  approximate: boolean;
  overflow: boolean;
  lines: {
    text: string;
    width: number;
    x: number;
    words: { text: string; start: number; end: number; offset: number }[];
  }[];
};
export type CaptionPlan = {
  key: string;
  version: number;
  pages: CaptionPage[];
  title_pages: CaptionPage[];
  text_pages?: (CaptionPage & {style:CaptionStyle})[];
  warnings: string[];
};
const cache = new Map<string, Promise<CaptionPlan>>();
export function useCaptionPlan(project: Project, edit: Edit) {
  const signature = JSON.stringify([
      edit.caption_style,
      edit.captions,
      edit.title_layer,
      edit.texts,
    ]),
    [result, setResult] = useState<CaptionPlan | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    let canceled = false;
    setResult(null);
    setError("");
    const timer = setTimeout(() => {
      const key = project.id + signature;
      let request = cache.get(key);
      if (!request) {
        request = api<CaptionPlan>(
          `/projects/${project.id}/caption-layout`,
          edit,
        );
        cache.set(key, request);
        if (cache.size > 32) cache.delete(cache.keys().next().value!);
        request.catch(() => cache.delete(key));
      }
      request
        .then((r) => {
          if (!canceled) setResult(r);
        })
        .catch((e) => {
          if (!canceled) setError(e.message);
        });
    }, 180);
    return () => {
      canceled = true;
      clearTimeout(timer);
    };
  }, [project.id, signature]);
  return { plan: result, error };
}
export function drawCaption(
  ctx: CanvasRenderingContext2D,
  page: CaptionPage,
  style: CaptionStyle,
  now: number,
) {
  const st = style as CaptionStyle & Record<string, any>,
    box = page.box,
    elapsed = now - page.start,
    remaining = page.end - now,
    d = st.animation_duration ?? 0.18,
    q = clamp(elapsed / d, 0, 1),
    mode = st.animation ?? "none";
  ctx.save();
  ctx.globalAlpha = 1;
  const phaseDuration = Math.min(d, (page.end - page.start) / 2);
  const entering = elapsed < phaseDuration,
    exiting = remaining < phaseDuration;
  const effect = entering
    ? st.animation_in
    : exiting
      ? st.animation_out
      : "none";
  const visible = clamp((entering ? elapsed : remaining) / phaseDuration, 0, 1);
  if (effect?.startsWith("slide"))
    ctx.translate(
      (effect === "slide-left" ? -1 : 1) *
        (st.animation_distance ?? 100) *
        (1 - visible),
      0,
    );
  if (effect?.startsWith("mask")) {
    const pad = 16;
    ctx.beginPath();
    const w = (box.w + pad * 2) * visible;
    ctx.rect(
      effect === "mask-left" ? box.x - pad : box.x + box.w + pad - w,
      box.y - pad,
      w,
      box.h + pad * 2,
    );
    ctx.clip();
  }
  if (mode === "fade")
    ctx.globalAlpha = Math.min(q, clamp(remaining / d, 0, 1));
  if (st.box_kind && st.box_kind !== "none") {
    ctx.save();
    ctx.globalAlpha *= st.background_opacity ?? 1;
    ctx.fillStyle = st.box_color ?? "#10131A";
    ctx.strokeStyle = st.box_border_color ?? "#F4F0E8";
    ctx.lineWidth = st.box_border ?? 0;
    ctx.beginPath();
    ctx.roundRect(
      box.x,
      box.y,
      box.w,
      box.h,
      st.box_kind === "rounded" ? Math.min(st.radius ?? 18, box.h / 2) : 0,
    );
    ctx.fill();
    if ((st.box_border ?? 0) > 0) ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha *= st.opacity ?? 1;
  ctx.font = `${st.italic ? "italic " : ""}${st.bold ? "700 " : "400 "}${page.font_size}px "${st.font}"`;
  ctx.letterSpacing = `${st.letter_spacing ?? 0}px`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.lineJoin = "round";
  ctx.lineWidth = st.outline * 2;
  ctx.strokeStyle = st.outline_color;
  page.lines.forEach((line, i) => {
    const y =
      box.y +
      box.h / 2 +
      (i - (page.lines.length - 1) / 2) * page.line_height -
      page.font_size * 0.6;
    ctx.save();
    ctx.translate(line.x, y);
    if (mode === "rise")
      ctx.translate(0, 50 * (st.animation_intensity ?? 0.5) * (1 - q));
    if (mode === "pop") {
      const k = 1 - 0.15 * (st.animation_intensity ?? 0.5) * (1 - q);
      ctx.scale(k, k);
    }
    ctx.fillStyle = st.color;
    if (st.outline) ctx.strokeText(line.text, 0, 0);
    ctx.fillText(line.text, 0, 0);
    if (
      st.karaoke &&
      mode === "none" &&
      (!st.animation_in || st.animation_in === "none") &&
      (!st.animation_out || st.animation_out === "none") &&
      !page.approximate
    ) {
      for (const word of line.words)
        if (word.start <= now && now < word.end) {
          ctx.fillStyle = st.highlight;
          ctx.fillText(word.text, word.offset, 0);
        }
    }
    ctx.restore();
  });
  ctx.restore();
}
