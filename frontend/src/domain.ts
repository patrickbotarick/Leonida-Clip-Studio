export type Word = { start: number; end: number; word: string };
export type Block = {
  id: string;
  start: number;
  end: number;
  text: string;
  words: Word[];
  word_valid: boolean;
};
export type Region = {
  x: number;
  y: number;
  w: number;
  h: number;
  fit: "contain" | "cover";
};
export type Layout = {
  kind: "fit" | "fill" | "webcam-top" | "webcam-bottom" | "title";
  background: string;
  split: number;
  zoom: number;
  pan_x: number;
  pan_y: number;
  webcam: Region | null;
  gameplay: Region;
};
export type CaptionStyle = {
  animation_in?: string;
  animation_out?: string;
  animation_distance?: number;
  opacity?: number;
  bold?: boolean;
  italic?: boolean;
  letter_spacing?: number;
  line_spacing?: number;
  align?: "left" | "center" | "right";
  box_kind?: "none" | "rectangle" | "rounded" | "band";
  box_color?: string;
  box_border_color?: string;
  box_border?: number;
  padding_x?: number;
  padding_y?: number;
  radius?: number;
  auto_size?: boolean;
  min_size?: number;
  font: string;
  size: number;
  color: string;
  highlight: string;
  outline: number;
  outline_color: string;
  background: boolean;
  background_opacity: number;
  x: number;
  y: number;
  width: number;
  lines: number;
  margin: number;
  karaoke: boolean;
  animation?: "none" | "fade" | "pop" | "rise";
  animation_duration?: number;
  animation_intensity?: number;
};
export type TitleLayer = Partial<CaptionStyle> & {
  enabled: boolean;
  text: string;
  start: number;
  end: number;
  x: number;
  y: number;
  width: number;
  size: number;
  color: string;
  background: boolean;
};
export type Edit = {
  publication?: {title:string;hook:string;description:string;hashtags:string};
  assembly?: SourceSpan[];
  texts?: (TitleLayer & {id:string})[];
  camera?: CameraPoint[];
  version: number;
  layout: Layout;
  captions: Block[];
  caption_style: CaptionStyle;
  title_layer: TitleLayer;
  source_audio: { volume: number; muted: boolean };
  music:
    (TimedMedia & { fade_in: number; fade_out: number; loop: boolean }) | null;
  elements: Element[];
  tracks: Track[];
  extra_video:
    | (TimedMedia & {
        x: number;
        y: number;
        w: number;
        h: number;
        fit: "contain" | "cover";
        audio_enabled: boolean;
      })
    | null;
};
export type CameraPoint = { id: string; at: number; transition: number; easing: "smooth" | "linear" | "cut"; label: string; layout: Layout };
export type SourceSpan = {id:string;start:number;end:number};
export type Track = { id: string; name: string; visible: boolean };
export type Element = TimedMedia & {
  kind?: "media" | "rectangle" | "square" | "circle";
  color?: string;
  opacity?: number;
  border_color?: string;
  border_width?: number;
  radius?: number;
  id: string;
  track_id: string;
  visible: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  fit: "contain" | "cover";
  audio_enabled: boolean;
};
export type TimedMedia = {
  asset_id: string;
  source_start: number;
  clip_start: number;
  duration: number;
  volume: number;
};
export type MediaAsset = {
  available?: boolean;
  thumbnail?: string;
  id: string;
  kind: "music" | "video" | "image" | "font";
  name: string;
  family?: string;
  meta: { duration: number; audio: unknown[]; width: number; height: number };
};
export type Cut = {
  filmstrip?: {at:number;file:string}[];
  thumbnail?: string;
  title_origin?: string;
  suggested_title?: string;
  title_generation?: { status: string; error?: string; model?: string };
  id: string;
  title: string;
  start: number;
  end: number;
  status: string;
  score: number;
  method: string;
  rationale: string;
  criteria: string;
  excerpt: string;
  edit?: Edit;
  edited_at?: number;
  history?: { undo: number; redo: number };
  feedback?: { value: string; note: string };
  render_preview?: string;
  render_preview_version?: number;
  render_engine_version?: number;
  render_preview_offset?: number;
};
export type Project = {
  waveform?: {track:number;duration:number;peaks:number[]};
  entry_mode?: "long" | "clip";
  id: string;
  name: string;
  status: string;
  workspace: string;
  meta?: {
    duration: number;
    width: number;
    height: number;
    fps: number | null;
    audio: {
      index: number;
      channels: number;
      codec: string;
      tags: Record<string, string>;
    }[];
  };
  preview?: string;
  preview_track?: number | null;
  thumbnail?: string;
  source_kind?: string;
  youtube_info?: {
    title: string;
    channel: string;
    duration: number;
    quality: string;
    thumbnail: string;
    url: string;
    video_id: string;
    estimated_bytes: number | null;
  };
  suggestions: Cut[];
  segments: { id: number; start: number; end: number; text: string }[];
  audio_settings?: {
    speech_track: number | null;
    output_track: number | null;
    aux_tracks: number[];
  };
  analysis_config?: {
    scope_start: number;
    scope_end: number;
    ollama_model: string;
  };
  transcription_config?: { model: string; device: string };
  transcription_runtime?: {
    requested: string;
    used: string;
    precision: string;
    model: string;
    fallback_reason: string;
    seconds: number;
    cache: boolean;
  };
  benchmark?: Project["transcription_runtime"][];
  exports: {
    created?: number;
    job_id: string;
    files: string[];
    errors?: { cut_id: string; title: string; error: string }[];
    complete?: boolean;
    outcome?: string;
    cuts?: {
      edit?: Edit;
      status?: string;
      id: string;
      title: string;
      mp4: string;
      srt: string;
      publication?: string;
      bytes: number;
      duration: number;
      width: number;
      height: number;
      path: string;
    }[];
  }[];
  assets?: MediaAsset[];
  analysis_diagnostic?: {
    kind: string;
    message: string;
    detail: string;
    model?: string;
  } | null;
  analysis_note?: string;
};
export type Job = {
  cut_titles?: string[];
  id: string;
  project_id: string;
  kind: string;
  status: string;
  stage: string;
  progress: number | null;
  created: number;
  updated: number;
  error?: string;
  speed_bps?: number;
  eta_seconds?: number;
};
export type Template = {
  id: string;
  name: string;
  layout: Layout;
  caption_style: CaptionStyle;
  title_layer: Partial<TitleLayer>;
};
export const uid = () => crypto.randomUUID().replaceAll("-", "");
export const clamp = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(Math.max(a, b), Number.isFinite(v) ? v : a));
export const stamp = (value: number) => {
  const ds = Math.round((Number.isFinite(value) ? Math.max(0, value) : 0) * 10);
  return `${Math.floor(ds / 600)
    .toString()
    .padStart(2, "0")}:${((ds % 600) / 10).toFixed(1).padStart(4, "0")}`;
};
export async function api<T = unknown>(
  path: string,
  body?: unknown,
  method = "POST",
): Promise<T> {
  const response = await fetch(
    "/api" + path,
    body === undefined
      ? {}
      : {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  if (!response.ok) {
    const data = await response
      .json()
      .catch(() => ({ detail: response.statusText }));
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : JSON.stringify(data.detail),
    );
  }
  return response.json();
}
export const defaultLayout: Layout = {
  kind: "fit",
  background: "#10131A",
  split: 0.32,
  zoom: 1,
  pan_x: 0.5,
  pan_y: 0.5,
  webcam: null,
  gameplay: { x: 0, y: 0, w: 1, h: 1, fit: "cover" },
};
export function frames(layout: Layout): {
  name: "webcam" | "gameplay";
  box: { x: number; y: number; w: number; h: number };
}[] {
  const { kind, split } = layout;
  if (kind === "webcam-top")
    return [
      { name: "webcam", box: { x: 0, y: 0, w: 1, h: split } },
      { name: "gameplay", box: { x: 0, y: split, w: 1, h: 1 - split } },
    ];
  if (kind === "webcam-bottom")
    return [
      { name: "gameplay", box: { x: 0, y: 0, w: 1, h: 1 - split } },
      { name: "webcam", box: { x: 0, y: 1 - split, w: 1, h: split } },
    ];
  return [
    {
      name: "gameplay",
      box:
        kind === "title"
          ? { x: 0, y: 0.22, w: 1, h: 0.7 }
          : { x: 0, y: 0, w: 1, h: 1 },
    },
  ];
}
export const layoutNames: Record<Layout["kind"], string> = {
  fit: "Quadro completo",
  fill: "Preencher vertical",
  "webcam-top": "Webcam acima",
  "webcam-bottom": "Webcam abaixo",
  title: "Faixa de título",
};
export function applyKind(edit: Edit, kind: Layout["kind"]): Edit {
  return {
    ...edit,
    layout: { ...edit.layout, kind },
    title_layer: {
      ...edit.title_layer,
      enabled: kind === "title" || edit.title_layer.enabled,
    },
  };
}
