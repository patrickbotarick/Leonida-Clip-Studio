import type { Cut, Edit, TimedMedia } from "./domain";
export type Doc = { cut: Cut; edit: Edit };
export type ItemKey =
  | `text:${string}`
  | `span:${string}`
  | "camera"
  | "assembly"
  | `element:${string}`
  | "composition"
  | "audio"
  | "music"
  | "extra_video"
  | "title"
  | `caption:${string}`;
export const bound = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(Math.max(min, max), Number.isFinite(v) ? v : min));
export const pixelsPerSecond = (width: number, seconds: number, zoom: number) =>
  (Math.max(1, width) * zoom) / Math.max(0.01, seconds);
export const pointerTime = (
  x: number,
  left: number,
  scroll: number,
  pps: number,
  origin: number,
) => origin + (x - left + scroll) / pps;
export const dragSeconds = (
  x: number,
  startX: number,
  scroll: number,
  startScroll: number,
  pps: number,
) => (x - startX + scroll - startScroll) / pps;
export function moveTimed<T extends TimedMedia>(
  item: T,
  delta: number,
  clipDuration: number,
): T {
  const duration = Math.min(item.duration, clipDuration);
  return {
    ...item,
    duration,
    clip_start: bound(
      item.clip_start + delta,
      0,
      Math.max(0, clipDuration - duration),
    ),
  };
}
export function trimTimed<T extends TimedMedia>(
  item: T,
  edge: "start" | "end",
  delta: number,
  clipDuration: number,
  sourceDuration: number,
  loop = false,
): T {
  const min = Math.min(0.05, clipDuration, sourceDuration);
  if (edge === "start") {
    const change = bound(
      delta,
      -Math.min(item.clip_start, item.source_start),
      Math.min(item.duration - min, sourceDuration - item.source_start - min),
    );
    const next = {
      ...item,
      source_start: item.source_start + change,
      clip_start: item.clip_start + change,
      duration: item.duration - change,
    };
    next.duration = Math.max(
      min,
      Math.min(
        next.duration,
        clipDuration - next.clip_start,
        loop ? Infinity : sourceDuration - next.source_start,
      ),
    );
    return next;
  }
  return {
    ...item,
    duration: bound(
      item.duration + delta,
      min,
      Math.max(
        min,
        Math.min(
          clipDuration - item.clip_start,
          loop ? Infinity : sourceDuration - item.source_start,
        ),
      ),
    ),
  };
}
export function fadeTimed<
  T extends TimedMedia & { fade_in: number; fade_out: number },
>(item: T, which: "in" | "out", delta: number): T {
  return {
    ...item,
    [which === "in" ? "fade_in" : "fade_out"]: bound(
      (which === "in" ? item.fade_in : item.fade_out) +
        (which === "in" ? delta : -delta),
      0,
      Math.min(60, item.duration),
    ),
  };
}
export function intervalEdit(
  doc: Doc,
  key: ItemKey,
  mode: string,
  delta: number,
  sourceDuration: number,
  mediaDuration: number,
): Doc {
  const d = structuredClone(doc),
    c = d.cut,
    total = c.end - c.start;
  if (key === "composition") {
    if (mode === "start") c.start = bound(c.start + delta, 0, c.end - 0.05);
    if (mode === "end")
      c.end = bound(c.end + delta, c.start + 0.05, sourceDuration);
    const deltaStart = c.start - doc.cut.start;
    if (deltaStart) reanchor(d.edit, deltaStart);
  } else if (key.startsWith("element:")) {
    const item = d.edit.elements.find((e) => key === `element:${e.id}`);
    if (!item) return d;
    const next =
      mode === "move"
        ? moveTimed(item, delta, total)
        : trimTimed(
            item,
            mode === "start" ? "start" : "end",
            delta,
            total,
            mediaDuration,
          );
    if (
      d.edit.elements.some(
        (e) =>
          e.id !== item.id &&
          e.track_id === next.track_id &&
          Math.max(e.clip_start, next.clip_start) <
            Math.min(
              e.clip_start + e.duration,
              next.clip_start + next.duration,
            ) -
              0.001,
      )
    )
      return doc;
    d.edit.elements = d.edit.elements.map((e) => (e.id === item.id ? next : e));
  } else if (key === "music" || key === "extra_video") {
    const layer = d.edit[key];
    if (!layer) return d;
    let next =
      mode === "move"
        ? moveTimed(layer, delta, total)
        : mode === "fade-in" || mode === "fade-out"
          ? fadeTimed(
              layer as NonNullable<Edit["music"]>,
              mode === "fade-in" ? "in" : "out",
              delta,
            )
          : trimTimed(
              layer,
              mode === "start" ? "start" : "end",
              delta,
              total,
              mediaDuration,
              key === "music" && !!d.edit.music?.loop,
            );
    if (key === "music") {
      const music = next as NonNullable<Edit["music"]>;
      music.fade_in = Math.min(music.fade_in, music.duration);
      music.fade_out = Math.min(music.fade_out, music.duration);
      d.edit.music = music;
    } else d.edit.extra_video = next as NonNullable<Edit["extra_video"]>;
  } else {
    const block =
      key === "title"
        ? d.edit.title_layer
        : key.startsWith('text:') ? d.edit.texts?.find(t=>key===`text:${t.id}`)
        : d.edit.captions.find((b) => key === `caption:${b.id}`);
    if (!block) return d;
    const t = {
      asset_id: "",
      source_start: Math.max(0, block.start),
      clip_start: block.start - c.start,
      duration: block.end - block.start,
      volume: 1,
    };
    const next =
      mode === "move"
        ? moveTimed(t, delta, total)
        : trimTimed(
            t,
            mode === "start" ? "start" : "end",
            delta,
            total,
            sourceDuration,
            true,
          );
    block.start = c.start + next.clip_start;
    block.end = block.start + next.duration;
    if (key.startsWith('caption:')) {
      const b = block as Edit["captions"][number];
      b.words = [];
      b.word_valid = false;
    }
  }
  return d;
}
export type Rect = { x: number; y: number; w: number; h: number };
export function moveRect(
  rect: Rect,
  dx: number,
  dy: number,
  resize = false,
): Rect {
  return resize
    ? {
        ...rect,
        w: bound(rect.w + dx, 0.02, 1 - rect.x),
        h: bound(rect.h + dy, 0.02, 1 - rect.y),
      }
    : {
        ...rect,
        x: bound(rect.x + dx, 0, 1 - rect.w),
        y: bound(rect.y + dy, 0, 1 - rect.h),
      };
}
export function textRect(
  style: { x: number; y: number; width: number; size: number },
  margin: number,
  lines = 2,
): Rect {
  const w = Math.min(style.width, 1 - 2 * margin),
    h = Math.min(0.9, (lines * style.size * 1.2) / 1920);
  return {
    x: bound(style.x, margin + w / 2, 1 - margin - w / 2) - w / 2,
    y: bound(style.y, margin + h / 2, 1 - margin - h / 2) - h / 2,
    w,
    h,
  };
}

// Keep content anchored in the original. Off-screen portions are trimmed explicitly.
export function reanchor(edit: Edit, delta: number) {
  const shift = <T extends TimedMedia>(e: T): T => {
    const start = e.clip_start - delta,
      consumed = Math.max(0, -start);
    return {
      ...e,
      clip_start: Math.max(0, start),
      source_start: e.source_start + consumed,
      duration: Math.max(0.01, e.duration - consumed),
    };
  };
  if (edit.music)
    edit.music =
      edit.music.clip_start + edit.music.duration <= delta
        ? null
        : shift(edit.music);
  if (edit.extra_video)
    edit.extra_video =
      edit.extra_video.clip_start + edit.extra_video.duration <= delta
        ? null
        : shift(edit.extra_video);
  edit.elements = (edit.elements ?? [])
    .filter((e) => e.clip_start + e.duration > delta)
    .map(shift);
}
