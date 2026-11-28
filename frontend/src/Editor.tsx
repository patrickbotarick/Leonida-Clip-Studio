import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Undo2,
  Redo2,
  Save,
  Download,
  Play,
  Pause,
  LayoutTemplate,
  Scan,
  Type,
  Captions,
  PanelRightClose,
  Volume2,
  Film,
} from "lucide-react";
import {
  api,
  applyKind,
  clamp,
  Edit,
  layoutNames,
  Project,
  Region,
  stamp,
  Template,
} from "./domain";
import { Composition } from "./Composition";
import { MediaTools, PreviewMixer, useProjectFont } from "./MediaTools";

import { Timeline } from "./Timeline";
import { CanvasControls } from "./CanvasControls";
import { CaptionPanel } from "./CaptionPanel";
import { TemplatePreview } from "./TemplatePreview";
import { FrameDialog } from "./FrameDialog";
import { Elements } from "./Elements";
import { Doc, ItemKey, reanchor } from "./interaction";
import { useNotifications } from "./Notifications";
const serialize = (d: Doc) =>
  JSON.stringify({
    start: d.cut.start,
    end: d.cut.end,
    title: d.cut.title,
    edit: { ...d.edit, version: 0 },
  });

export function Editor({
  project,
  cutId,
  templates,
  onClose,
  onRefresh,
  onExport,
  onTemplate,
  registerSave,
}: {
  project: Project;
  cutId: string;
  templates: Template[];
  onClose: () => void;
  onRefresh: () => void;
  onExport: (ids: string[]) => Promise<void>;
  onTemplate: () => void;
  registerSave?: (save: () => Promise<boolean>) => void;
}) {
  const { notify } = useNotifications();
  const [selection, setSelection] = useState<ItemKey>("composition"),
    [dragging, setDragging] = useState(false),
    [timelineHeight, setTimelineHeight] = useState(238);
  const [expandedTools, setExpandedTools] = useState(
      localStorage.getItem("leonida-tools-expanded") === "true",
    ),
    [propertyWidth, setPropertyWidth] = useState(
      Number(localStorage.getItem("leonida-properties-width") ?? 350),
    ),
    [framing, setFraming] = useState(false);
  const resizingProperties = useRef<{ x: number; width: number } | null>(null);
  useEffect(() => {
    localStorage.setItem("leonida-tools-expanded", String(expandedTools));
    localStorage.setItem("leonida-properties-width", String(propertyWidth));
  }, [expandedTools, propertyWidth]);
  const gesture = useRef(false),
    gestureBefore = useRef<Doc | null>(null),
    pendingSave = useRef<Promise<boolean> | null>(null);
  const [doc, setDoc] = useState<Doc | null>(null),
    [tool, setTool] = useState("Layout"),
    [panel, setPanel] = useState(true),
    [saveState, setSaveState] = useState("Carregando"),
    [error, setError] = useState(""),
    [at, setAt] = useState(0),
    [playing, setPlaying] = useState(false),
    [region, setRegion] = useState<"webcam" | "gameplay">("webcam"),
    [guides, setGuides] = useState(true),
    [faithful, setFaithful] = useState(false),
    [faithfulOffset, setFaithfulOffset] = useState(0),
    [templateName, setTemplateName] = useState("");
  const video = useRef<HTMLVideoElement>(null),
    extraVideo = useRef<HTMLVideoElement>(null),
    elementMedia = useRef<Record<string, HTMLVideoElement | HTMLImageElement>>(
      {},
    ),
    draft = useRef<Doc | null>(null),
    saved = useRef(""),
    version = useRef(0),
    saving = useRef(false),
    alive = useRef(true);
  const fontError = useProjectFont(
    project,
    doc?.edit.caption_style.font ?? "Arial",
    doc?.edit.caption_style.bold,
    doc?.edit.caption_style.italic,
  );
  draft.current = doc;
  function accept(value: Doc) {
    saved.current = serialize(value);
    version.current = value.edit.version;
    draft.current = value;
    setDoc(value);
    setSaveState("Salvo neste computador");
  }
  useEffect(() => {
    alive.current = true;
    api<Doc>(`/projects/${project.id}/clips/${cutId}`)
      .then((d) => {
        if (alive.current) {
          accept(d);
          setAt(d.cut.start);
        }
      })
      .catch((e) => setError(e.message));
    return () => {
      alive.current = false;
    };
  }, [project.id, cutId]);
  async function save(): Promise<boolean> {
    if (pendingSave.current) {
      if (!(await pendingSave.current)) return false;
      return save();
    }
    if (gesture.current || !draft.current) return false;
    if (serialize(draft.current) === saved.current) {
      setSaveState("Salvo");
      return true;
    }
    const outgoing = structuredClone(draft.current);
    outgoing.edit.version = version.current;
    saving.current = true;
    setSaveState("Salvando…");
    const request = (async () => {
      try {
        const result = await api<Doc>(
          `/projects/${project.id}/clips/${cutId}`,
          {
            edit: outgoing.edit,
            start: outgoing.cut.start,
            end: outgoing.cut.end,
            title: outgoing.cut.title,
          },
          "PUT",
        );
        version.current = result.edit.version;
        saved.current = serialize(result);
        if (alive.current) {
          const current = draft.current;
          const next =
            !current || serialize(current) === serialize(outgoing)
              ? result
              : {
                  ...current,
                  cut: { ...current.cut, history: result.cut.history },
                  edit: { ...current.edit, version: result.edit.version },
                };
          draft.current = next;
          setDoc(next);
          setSaveState(
            serialize(next) === saved.current
              ? "Salvo"
              : "Alterações pendentes…",
          );
          setError("");
          onRefresh();
        }
        return true;
      } catch (e) {
        const message = (e as Error).message;
        setError(message);
        setSaveState("Falha ao salvar");
        notify("Falha ao salvar — alterações locais mantidas.", {
          key: `save:${project.id}:${cutId}`,
          actionLabel: "Tentar novamente",
          action: () => save(),
          duration: 0,
        });
        return false;
      } finally {
        saving.current = false;
      }
    })();
    pendingSave.current = request;
    const result = await request;
    pendingSave.current = null;
    return result;
  }
  useEffect(() => {
    registerSave?.(save);
  });
  function applyDoc(value: Doc) {
    const prior = draft.current;
    if (
      prior &&
      value.cut.start !== prior.cut.start &&
      JSON.stringify(value.edit.elements) ===
        JSON.stringify(prior.edit.elements) &&
      JSON.stringify(value.edit.music) === JSON.stringify(prior.edit.music)
    ) {
      value = structuredClone(value);
      reanchor(value.edit, value.cut.start - prior.cut.start);
    }
    draft.current = value;
    setDoc(value);
  }
  function beginGesture() {
    if (gesture.current) return;
    gestureBefore.current = structuredClone(draft.current);
    void save();
    gesture.current = true;
    setSaveState("Editando…");
    setDragging(true);
    video.current?.pause();
  }
  function endGesture() {
    gesture.current = false;
    setDragging(false);
    void save();
  }
  function cancelGesture() {
    if (!gesture.current) return;
    if (gestureBefore.current) applyDoc(gestureBefore.current);
    gesture.current = false;
    setDragging(false);
    setSaveState(
      serialize(draft.current!) === saved.current
        ? "Salvo"
        : "Alterações pendentes…",
    );
  }
  useEffect(() => {
    const resize = () =>
      setTimelineHeight((h) => clamp(h, 150, innerHeight * 0.6));
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  function selectItem(key: ItemKey) {
    setSelection(key);
    setPanel(true);
    setTool(
      key.startsWith("caption:")
        ? "Legendas"
        : key === "title"
          ? "Título"
          : key === "music" || key === "audio"
            ? "Áudio"
            : key === "extra_video" || key.startsWith("element:")
              ? "Vídeo adicional"
              : "Layout",
    );
  }
  useEffect(() => {
    if (!doc || dragging || gesture.current || serialize(doc) === saved.current)
      return;
    setSaveState("Alterações pendentes…");
    const timer = setTimeout(() => {
      void save();
    }, 800);
    return () => clearTimeout(timer);
  }, [doc, dragging]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (draft.current && serialize(draft.current) !== saved.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  const edit = (change: Partial<Edit>) => {
    if (draft.current)
      applyDoc({
        ...draft.current,
        edit: { ...draft.current.edit, ...change },
      });
  };
  function seek(value: number) {
    setAt(value);
    if (video.current) video.current.currentTime = value;
  }
  function toggle() {
    const v = video.current;
    if (!v || !doc) return;
    if (v.paused) {
      if (v.currentTime < doc.cut.start || v.currentTime >= doc.cut.end)
        v.currentTime = doc.cut.start;
      void v.play().catch((e) => setError(e.message));
    } else v.pause();
  }
  async function history(action: "undo" | "redo") {
    if (!(await save())) return;
    try {
      accept(
        await api<Doc>(
          `/projects/${project.id}/clips/${cutId}/history/${action}`,
          { version: version.current },
        ),
      );
      onRefresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (
        (e.target as HTMLElement).closest(
          "input,textarea,select,[contenteditable=true]",
        )
      )
        return;
      if (
        ["Space", "ArrowLeft", "ArrowRight"].includes(e.code) &&
        (e.target as HTMLElement).closest("button,video,audio,a")
      )
        return;
      if (e.code === "Space") {
        e.preventDefault();
        toggle();
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        seek(
          clamp(
            (video.current?.currentTime ?? at) +
              (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 1 : 0.25),
            0,
            project.meta!.duration,
          ),
        );
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        void history(e.shiftKey ? "redo" : "undo");
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [doc, at]);
  if (!doc)
    return (
      <div className="editor-loading">
        {error || "Carregando a edição salva…"}
      </div>
    );
  const { cut } = doc,
    e = doc.edit,
    layout = e.layout,
    style = e.caption_style,
    t = e.title_layer;
  const source = `/api/projects/${project.id}/files/${project.preview}`;
  const interval = Math.max(0.01, cut.end - cut.start);
  const titleProps = (patch: Partial<Edit["title_layer"]>) =>
    edit({ title_layer: { ...t, ...patch } });
  const layoutProps = (patch: Partial<Edit["layout"]>) =>
    edit({ layout: { ...layout, ...patch } });
  return (
    <div
      className={`clip-editor ${expandedTools ? "tools-expanded" : "tools-compact"}`}
      style={
        {
          "--timeline-height": `${timelineHeight}px`,
          "--property-width": `${clamp(propertyWidth, 280, Math.max(280, innerWidth * 0.45))}px`,
          "--tools-width": expandedTools ? "180px" : "64px",
        } as React.CSSProperties
      }
    >
      {framing && (
        <FrameDialog
          project={project}
          edit={e}
          at={at}
          close={() => setFraming(false)}
          confirm={(layout) => edit({ layout })}
        />
      )}
      <header className="editor-top">
        <button
          onClick={() => {
            void save().then((ok) => {
              if (ok) onClose();
            });
          }}
        >
          <ArrowLeft size={16} /> Projetos / {project.name} / Cortes
        </button>
        <img
          className="header-mark"
          src="/brand/leonida-icon.svg"
          alt="Código Leonida"
        />
        <input
          aria-label="Título do corte"
          value={cut.title}
          maxLength={160}
          onChange={(ev) =>
            setDoc({ ...doc, cut: { ...cut, title: ev.target.value } })
          }
        />
        <span className="save-state" role="status">
          {saveState}
        </span>
        <button
          aria-label="Desfazer"
          disabled={!cut.history?.undo}
          onClick={() => void history("undo")}
        >
          <Undo2 size={16} />
        </button>
        <button
          aria-label="Refazer"
          disabled={!cut.history?.redo}
          onClick={() => void history("redo")}
        >
          <Redo2 size={16} />
        </button>
        <button onClick={() => void save()}>
          <Save size={16} /> Salvar
        </button>
        <button
          className="primary"
          onClick={() => {
            void save().then((ok) => {
              if (ok)
                void onExport([cut.id]).catch((err) => setError(err.message));
            });
          }}
        >
          <Download size={16} /> Exportar
        </button>
      </header>
      {error && (
        <div className="alert error" role="alert">
          {error}
          <button onClick={() => setError("")}>Fechar</button>
        </div>
      )}
      {fontError && (
        <p className="warning" role="alert">
          {fontError}
        </p>
      )}
      <PreviewMixer
        project={project}
        edit={e}
        cutStart={cut.start}
        at={at}
        playing={playing}
        source={video.current}
        extraRef={extraVideo}
        elementMedia={elementMedia}
      />
      <div
        className={`editor-workspace ${panel ? "" : "collapsed-properties"}`}
      >
        <nav className="editor-tools">
          <button
            title={
              expandedTools ? "Recolher ferramentas" : "Expandir ferramentas"
            }
            aria-label={
              expandedTools ? "Recolher ferramentas" : "Expandir ferramentas"
            }
            onClick={() => setExpandedTools(!expandedTools)}
          >
            {expandedTools ? "←" : "→"}
            <span>Ferramentas</span>
          </button>
          {[
            ["Layout", LayoutTemplate],
            ["Enquadramento", Scan],
            ["Legendas", Captions],
            ["Título", Type],
            ["Áudio", Volume2],
            ["Vídeo adicional", Film],
          ].map(([name, Icon]) => {
            const I = Icon as typeof Type;
            return (
              <button
                key={String(name)}
                title={String(name)}
                aria-label={String(name)}
                className={tool === name ? "active" : ""}
                onClick={() => {
                  if (name === "Legendas")
                    selectItem(`caption:${e.captions[0]?.id ?? ""}`);
                  else if (name === "Título") selectItem("title");
                  else if (name === "Áudio") selectItem("audio");
                  else if (name === "Vídeo adicional")
                    selectItem("extra_video");
                  else {
                    setSelection("composition");
                    setTool(String(name));
                    setPanel(true);
                  }
                }}
              >
                <I size={21} />
                <span>{String(name)}</span>
              </button>
            );
          })}
          <button
            aria-label="Recolher propriedades"
            onClick={() => setPanel(!panel)}
          >
            <PanelRightClose size={20} />
          </button>
        </nav>
        <section className="canvas-area">
          <div className="canvas-toolbar">
            <span className="tag">9:16 · 1080 × 1920</span>
            <label className="check">
              <input
                type="checkbox"
                checked={guides}
                onChange={(ev) => setGuides(ev.target.checked)}
              />{" "}
              Guias de margem
            </label>
          </div>
          <div className="editor-canvas">
            <Composition
              project={project}
              edit={e}
              at={at}
              video={video.current}
              extraVideo={extraVideo.current}
              elementMedia={elementMedia.current}
              cutStart={cut.start}
              guides={guides}
              onSelect={(name) => {
                selectItem(
                  name === "Legendas"
                    ? `caption:${e.captions.find((b) => b.start <= at && at < b.end)?.id ?? e.captions[0]?.id ?? ""}`
                    : name === "Título"
                      ? "title"
                      : name === "Vídeo adicional"
                        ? "extra_video"
                        : name.startsWith("element:")
                          ? (name as ItemKey)
                          : "composition",
                );
              }}
            />
            <CanvasControls
              doc={doc}
              project={project}
              selection={selection}
              onChange={applyDoc}
              begin={beginGesture}
              end={endGesture}
              cancel={cancelGesture}
            />
          </div>
          <div className="play-controls">
            <button
              aria-label={playing ? "Pausar corte" : "Reproduzir corte"}
              onClick={toggle}
            >
              {playing ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <span>
              Clipe{" "}
              <b className="mono">
                {stamp(clamp(at - cut.start, 0, interval))} / {stamp(interval)}
              </b>
            </span>
            <span>
              Original <b className="mono">{stamp(at)}</b>
            </span>
          </div>
          <span className="preview-label">Prévia do navegador aproximada</span>
          <button
            onClick={() => {
              void save().then(async (ok) => {
                if (ok) {
                  try {
                    setFaithfulOffset(
                      clamp(at - cut.start, 0, Math.max(0, interval - 0.1)),
                    );
                    await api(
                      `/projects/${project.id}/clips/${cutId}/render-preview?offset=${clamp(at - cut.start, 0, Math.max(0, interval - 0.1))}`,
                      {},
                    );
                    video.current?.pause();
                    setFaithful(true);
                    onRefresh();
                  } catch (err) {
                    setError((err as Error).message);
                  }
                }
              });
            }}
          >
            Gerar prévia fiel de 5 segundos
          </button>
          <small>
            A prévia começa no cursor atual ·{" "}
            {stamp(Math.max(0, at - cut.start))} do clipe. Posicione-o sobre a
            música ou camada adicional.
          </small>
          {faithful && (
            <div
              className="faithful-preview"
              role="dialog"
              aria-label="Prévia fiel da composição"
            >
              {project.suggestions.find((c) => c.id === cutId)
                ?.render_engine_version !== 6 ||
              project.suggestions.find((c) => c.id === cutId)
                ?.render_preview_version !== e.version ||
              serialize(doc) !== saved.current ||
              project.suggestions.find((c) => c.id === cutId)
                ?.render_preview_offset !== faithfulOffset ? (
                <p className="warning">
                  O render disponível pertence a outra versão. Gere novamente
                  após salvar para conferir as últimas alterações.
                </p>
              ) : null}
              {project.suggestions.find((c) => c.id === cutId)
                ?.render_preview ? (
                <video
                  controls
                  onPlay={() => video.current?.pause()}
                  src={`/api/projects/${project.id}/assets/${project.suggestions.find((c) => c.id === cutId)!.render_preview}`}
                />
              ) : (
                <p>
                  Render solicitado. Acompanhe a tarefa; esta prévia aparecerá
                  quando concluir.
                </p>
              )}
              <button onClick={() => setFaithful(false)}>
                Fechar render de conferência
              </button>
            </div>
          )}
          <video
            ref={video}
            src={source}
            className="source-audio"
            preload="metadata"
            onLoadedMetadata={() => seek(cut.start)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onTimeUpdate={(ev) => {
              const v = ev.currentTarget;
              setAt(v.currentTime);
              if (v.currentTime >= cut.end) {
                v.pause();
                v.currentTime = cut.end;
              }
            }}
          />
        </section>
        {panel && (
          <div
            className="property-divider"
            role="separator"
            aria-label="Largura das propriedades"
            aria-orientation="vertical"
            aria-valuemin={280}
            aria-valuemax={Math.max(280, innerWidth * 0.45)}
            aria-valuenow={propertyWidth}
            tabIndex={0}
            onPointerDown={(ev) => {
              resizingProperties.current = {
                x: ev.clientX,
                width: propertyWidth,
              };
              ev.currentTarget.setPointerCapture(ev.pointerId);
            }}
            onPointerMove={(ev) => {
              const d = resizingProperties.current;
              if (d)
                setPropertyWidth(
                  clamp(
                    d.width + d.x - ev.clientX,
                    280,
                    Math.max(280, innerWidth * 0.45),
                  ),
                );
            }}
            onPointerUp={() => (resizingProperties.current = null)}
            onPointerCancel={() => (resizingProperties.current = null)}
            onKeyDown={(ev) => {
              if (["ArrowLeft", "ArrowRight"].includes(ev.key)) {
                ev.preventDefault();
                setPropertyWidth((w) =>
                  clamp(
                    w + (ev.key === "ArrowLeft" ? 20 : -20),
                    280,
                    Math.max(280, innerWidth * 0.45),
                  ),
                );
              }
            }}
          />
        )}
        {panel && (
          <aside className="editor-properties">
            <div className="properties-title">
              <h2>{tool}</h2>
              <button
                title="Restaurar organização"
                onClick={() => {
                  setPropertyWidth(350);
                  setExpandedTools(false);
                  setTimelineHeight(238);
                }}
              >
                ↺
              </button>
              <button
                aria-label="Fechar propriedades"
                onClick={() => setPanel(false)}
              >
                ×
              </button>
            </div>
            {tool === "Áudio" && (
              <MediaTools
                project={project}
                edit={e}
                change={edit}
                refresh={onRefresh}
                sourceOnly={selection !== "music"}
                onMusic={() => selectItem("music")}
                kind="audio"
                duration={interval}
                onAudition={() => video.current?.pause()}
              />
            )}
            {tool === "Vídeo adicional" && (
              <Elements
                project={project}
                edit={e}
                change={edit}
                refresh={onRefresh}
                at={clamp(at - cut.start, 0, interval)}
                duration={interval}
                selected={selection}
                select={(s) => selectItem(s as ItemKey)}
              />
            )}
            {selection === "composition" && (
              <MediaTools
                project={project}
                edit={e}
                change={edit}
                refresh={onRefresh}
                sourceOnly
                kind="audio"
                duration={interval}
                onAudition={() => video.current?.pause()}
                onMusic={() => selectItem("music")}
              />
            )}
            {selection === "composition" && (
              <details className="source-interval">
                <summary>Intervalo no original · ajuste preciso</summary>
                <p className="small muted">
                  Ao mover a entrada, elementos mantêm a posição no conteúdo
                  original; partes anteriores à nova entrada são aparadas.
                  Legendas e títulos usam tempos absolutos. Desfazer restaura o
                  gesto.
                </p>
                <label>
                  Entrada original (s)
                  <input
                    type="number"
                    min="0"
                    max={cut.end - 0.05}
                    step=".01"
                    value={cut.start}
                    onChange={(ev) =>
                      applyDoc({
                        ...doc,
                        cut: {
                          ...cut,
                          start: clamp(+ev.target.value, 0, cut.end - 0.05),
                        },
                      })
                    }
                  />
                </label>
                <label>
                  Saída original (s)
                  <input
                    type="number"
                    min={cut.start + 0.05}
                    max={project.meta!.duration}
                    step=".01"
                    value={cut.end}
                    onChange={(ev) =>
                      applyDoc({
                        ...doc,
                        cut: {
                          ...cut,
                          end: clamp(
                            +ev.target.value,
                            cut.start + 0.05,
                            project.meta!.duration,
                          ),
                        },
                      })
                    }
                  />
                </label>
                <button
                  onClick={() =>
                    applyDoc({
                      ...doc,
                      cut: { ...cut, start: clamp(at, 0, cut.end - 0.05) },
                    })
                  }
                >
                  Entrada no cursor
                </button>
                <button
                  onClick={() =>
                    applyDoc({
                      ...doc,
                      cut: {
                        ...cut,
                        end: clamp(
                          at,
                          cut.start + 0.05,
                          project.meta!.duration,
                        ),
                      },
                    })
                  }
                >
                  Saída no cursor
                </button>
              </details>
            )}
            {tool === "Layout" && (
              <>
                <p className="muted">
                  A composição usa apenas uma faixa de áudio, mesmo com duas
                  regiões de imagem.
                </p>
                <div className="layout-options">
                  {Object.entries(layoutNames).map(([kind, name]) => (
                    <button
                      key={kind}
                      className={layout.kind === kind ? "chosen" : ""}
                      onClick={() =>
                        setDoc({
                          ...doc,
                          edit: applyKind(e, kind as Edit["layout"]["kind"]),
                        })
                      }
                    >
                      <img
                        className="layout-poster"
                        src={`/template-previews/${kind}.png`}
                        alt="Demonstração da composição"
                      />
                      {name}
                    </button>
                  ))}
                </div>
                <label>
                  Cor do fundo
                  <input
                    type="color"
                    value={layout.background}
                    onChange={(ev) =>
                      layoutProps({ background: ev.target.value })
                    }
                  />
                </label>
                {layout.kind.startsWith("webcam") && (
                  <>
                    <label>
                      Altura da webcam: {Math.round(layout.split * 100)}%
                      <input
                        type="range"
                        min={0.15}
                        max={0.7}
                        step={0.01}
                        value={layout.split}
                        onChange={(ev) =>
                          layoutProps({ split: +ev.target.value })
                        }
                      />
                    </label>
                    {!layout.webcam && (
                      <p className="warning">
                        Selecione a região da webcam em Enquadramento antes de
                        exportar.
                      </p>
                    )}
                  </>
                )}
                <h3>Templates salvos</h3>
                {templates.map((template) => (
                  <article key={template.id} className="editor-template">
                    <TemplatePreview template={template} />
                    <button
                      key={template.id}
                      onClick={() => {
                        if (
                          confirm(
                            "Substituir layout e estilo deste corte? Texto e legendas individuais serão preservados.",
                          )
                        )
                          edit({
                            layout: template.id.startsWith("builtin-")
                              ? {
                                  ...template.layout,
                                  webcam: layout.webcam,
                                  gameplay: layout.gameplay,
                                }
                              : template.layout,
                            caption_style: template.caption_style,
                            title_layer: {
                              ...t,
                              ...template.title_layer,
                              text: t.text,
                              start: t.start,
                              end: t.end,
                            },
                          });
                      }}
                    >
                      Usar template · {template.name}
                    </button>
                  </article>
                ))}
                <label>
                  Nome do template
                  <input
                    value={templateName}
                    onChange={(ev) => setTemplateName(ev.target.value)}
                    placeholder="Ex.: webcam à esquerda no original"
                  />
                </label>
                <button
                  disabled={!templateName.trim()}
                  onClick={() => {
                    void api("/templates", {
                      name: templateName,
                      layout,
                      caption_style: style,
                      title_layer: t,
                    })
                      .then(() => {
                        setTemplateName("");
                        onTemplate();
                      })
                      .catch((err) => setError(err.message));
                  }}
                >
                  Salvar composição como template
                </button>
              </>
            )}
            {tool === "Enquadramento" && (
              <>
                <button
                  className="primary"
                  onClick={() => {
                    video.current?.pause();
                    setFraming(true);
                  }}
                >
                  Selecionar regiões em área ampliada
                </button>
                <p className="muted">
                  Selecione a região no original. Arraste para criar ou mover;
                  use a alça no canto para redimensionar. As coordenadas são
                  proporcionais a qualquer resolução.
                </p>
                <div className="segmented">
                  <button
                    className={region === "webcam" ? "active" : ""}
                    onClick={() => setRegion("webcam")}
                  >
                    Webcam
                  </button>
                  <button
                    className={region === "gameplay" ? "active" : ""}
                    onClick={() => setRegion("gameplay")}
                  >
                    Gameplay
                  </button>
                </div>
                <RegionPicker
                  onBegin={beginGesture}
                  onEnd={endGesture}
                  onCancel={cancelGesture}
                  source={source}
                  at={at}
                  region={layout[region]}
                  other={layout[region === "webcam" ? "gameplay" : "webcam"]}
                  name={region}
                  onChange={(r) => layoutProps({ [region]: r })}
                />
                {(["x", "y", "w", "h"] as const).map((name) => (
                  <label key={name}>
                    {name === "x"
                      ? "Posição X"
                      : name === "y"
                        ? "Posição Y"
                        : name === "w"
                          ? "Largura"
                          : "Altura"}{" "}
                    (0–1)
                    <input
                      type="number"
                      step={0.005}
                      min={0}
                      max={1}
                      value={layout[region]?.[name] ?? 0}
                      onChange={(ev) => {
                        const r = layout[region] ?? {
                          x: 0,
                          y: 0,
                          w: 1,
                          h: 1,
                          fit: "cover" as const,
                        };
                        const next = { ...r, [name]: +ev.target.value };
                        next.w = clamp(next.w, 0.01, 1);
                        next.h = clamp(next.h, 0.01, 1);
                        next.x = clamp(next.x, 0, 1 - next.w);
                        next.y = clamp(next.y, 0, 1 - next.h);
                        layoutProps({ [region]: next });
                      }}
                    />
                  </label>
                ))}
                <label>
                  Como ocupar a região de destino
                  <select
                    value={layout[region]?.fit ?? "cover"}
                    onChange={(ev) =>
                      layoutProps({
                        [region]: {
                          ...(layout[region] ?? { x: 0, y: 0, w: 1, h: 1 }),
                          fit: ev.target.value,
                        },
                      })
                    }
                  >
                    <option value="cover">Preencher (recorta excedente)</option>
                    <option value="contain">Ajustar (preserva a região)</option>
                  </select>
                </label>
                {layout.kind === "fill" && (
                  <>
                    {[
                      ["Zoom", layout.zoom, 1, 4, "zoom"],
                      ["Posição horizontal", layout.pan_x, 0, 1, "pan_x"],
                      ["Posição vertical", layout.pan_y, 0, 1, "pan_y"],
                    ].map(([label, value, min, max, key]) => (
                      <label key={String(key)}>
                        {String(label)}: {Number(value).toFixed(2)}
                        <input
                          type="range"
                          min={Number(min)}
                          max={Number(max)}
                          step={0.01}
                          value={Number(value)}
                          onChange={(ev) =>
                            layoutProps({ [String(key)]: +ev.target.value })
                          }
                        />
                      </label>
                    ))}
                  </>
                )}
              </>
            )}
            {tool === "Título" && (
              <>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={t.enabled}
                    onChange={(ev) =>
                      titleProps({ enabled: ev.target.checked })
                    }
                  />{" "}
                  Mostrar faixa de título
                </label>
                <label>
                  Texto individual
                  <textarea
                    value={t.text}
                    rows={3}
                    onChange={(ev) => titleProps({ text: ev.target.value })}
                  />
                </label>
                <div className="two-col">
                  <label>
                    Entrada do título no clipe (s)
                    <input
                      type="number"
                      step={0.1}
                      min={0}
                      max={t.end - cut.start - 0.05}
                      value={t.start - cut.start}
                      onChange={(ev) =>
                        titleProps({
                          start: clamp(
                            cut.start + +ev.target.value,
                            cut.start,
                            t.end - 0.05,
                          ),
                        })
                      }
                    />
                  </label>
                  <label>
                    Saída do título no clipe (s)
                    <input
                      type="number"
                      step={0.1}
                      min={t.start - cut.start + 0.05}
                      max={cut.end - cut.start}
                      value={t.end - cut.start}
                      onChange={(ev) =>
                        titleProps({
                          end: clamp(
                            cut.start + +ev.target.value,
                            t.start + 0.05,
                            cut.end,
                          ),
                        })
                      }
                    />
                  </label>
                </div>
                {(["x", "y", "width", "size"] as const).map((k) => (
                  <label key={k}>
                    {
                      {
                        x: "Posição X",
                        y: "Posição Y",
                        width: "Largura",
                        size: "Tamanho",
                      }[k]
                    }
                    <input
                      type="range"
                      min={k === "size" ? 20 : k === "width" ? 0.2 : 0.1}
                      max={k === "size" ? 100 : k === "width" ? 0.9 : 0.9}
                      step={k === "size" ? 1 : 0.01}
                      value={t[k]}
                      onChange={(ev) => titleProps({ [k]: +ev.target.value })}
                    />
                  </label>
                ))}
                <label>
                  Cor
                  <input
                    type="color"
                    value={t.color}
                    onChange={(ev) => titleProps({ color: ev.target.value })}
                  />
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={t.background}
                    onChange={(ev) =>
                      titleProps({ background: ev.target.checked })
                    }
                  />{" "}
                  Fundo para leitura
                </label>
              </>
            )}
            {tool === "Legendas" && (
              <CaptionPanel
                project={project}
                cutId={cutId}
                start={cut.start}
                end={cut.end}
                at={at}
                edit={e}
                change={edit}
                selected={
                  selection.startsWith("caption:") ? selection.slice(8) : ""
                }
                select={(id) => setSelection(`caption:${id}`)}
                seek={seek}
                refresh={onRefresh}
              />
            )}
          </aside>
        )}
      </div>
      <Timeline
        doc={doc}
        project={project}
        at={at}
        seek={seek}
        selection={selection}
        select={selectItem}
        onChange={applyDoc}
        begin={beginGesture}
        end={endGesture}
        cancel={cancelGesture}
        height={timelineHeight}
        setHeight={setTimelineHeight}
      />
    </div>
  );
}

export function RegionPicker({
  source,
  at,
  region,
  other,
  name,
  onChange,
  onBegin,
  onEnd,
  onCancel,
}: {
  onBegin: () => void;
  onEnd: () => void;
  onCancel: () => void;
  source: string;
  at: number;
  region: Region | null;
  other: Region | null;
  name: string;
  onChange: (r: Region) => void;
}) {
  const [aspect, setAspect] = useState(16 / 9);
  const box = useRef<HTMLDivElement>(null),
    video = useRef<HTMLVideoElement>(null),
    drag = useRef<{
      x: number;
      y: number;
      mode: string;
      original: Region;
    } | null>(null);
  useEffect(() => {
    if (video.current && video.current.readyState >= 1)
      video.current.currentTime = at;
  }, [at]);
  function point(ev: React.PointerEvent) {
    const rect = box.current!.getBoundingClientRect();
    return {
      x: clamp((ev.clientX - rect.left) / rect.width, 0, 1),
      y: clamp((ev.clientY - rect.top) / rect.height, 0, 1),
    };
  }
  return (
    <div
      ref={box}
      className="region-picker"
      style={{ aspectRatio: aspect }}
      onLostPointerCapture={() => {
        if (drag.current) {
          drag.current = null;
          onCancel();
        }
      }}
      onPointerDown={(ev) => {
        onBegin();
        const p = point(ev),
          target = ev.target as HTMLElement,
          mode = target.dataset.resize
            ? "resize"
            : target.dataset.region
              ? "move"
              : "draw";
        drag.current = {
          ...p,
          mode,
          original: region ?? {
            x: p.x,
            y: p.y,
            w: 0.01,
            h: 0.01,
            fit: "cover",
          },
        };
        ev.currentTarget.setPointerCapture(ev.pointerId);
        if (mode === "draw")
          onChange({
            x: p.x,
            y: p.y,
            w: 0.01,
            h: 0.01,
            fit: region?.fit ?? "cover",
          });
      }}
      onPointerMove={(ev) => {
        if (!drag.current) return;
        const p = point(ev),
          d = drag.current,
          r = d.original;
        if (d.mode === "draw") {
          const x = Math.min(d.x, p.x),
            y = Math.min(d.y, p.y);
          onChange({
            x,
            y,
            w: clamp(Math.abs(p.x - d.x), 0.01, 1 - x),
            h: clamp(Math.abs(p.y - d.y), 0.01, 1 - y),
            fit: r.fit,
          });
        } else if (d.mode === "move")
          onChange({
            ...r,
            x: clamp(r.x + p.x - d.x, 0, 1 - r.w),
            y: clamp(r.y + p.y - d.y, 0, 1 - r.h),
          });
        else
          onChange({
            ...r,
            w: clamp(p.x - r.x, 0.01, 1 - r.x),
            h: clamp(p.y - r.y, 0.01, 1 - r.y),
          });
      }}
      onPointerUp={() => {
        if (region && (region.w < 0.02 || region.h < 0.02)) {
          drag.current = null;
          onCancel();
          return;
        }
        drag.current = null;
        onEnd();
      }}
      onPointerCancel={() => {
        drag.current = null;
        onCancel();
      }}
    >
      <video
        ref={video}
        src={source}
        muted
        preload="metadata"
        onLoadedMetadata={() => {
          if (video.current) {
            setAspect(video.current.videoWidth / video.current.videoHeight);
            video.current.currentTime = at;
          }
        }}
      />
      {other && (
        <div
          className="region-other"
          style={{
            left: `${other.x * 100}%`,
            top: `${other.y * 100}%`,
            width: `${other.w * 100}%`,
            height: `${other.h * 100}%`,
          }}
        />
      )}
      {region && (
        <div
          data-region="true"
          className={`region-rect ${name}`}
          style={{
            left: `${region.x * 100}%`,
            top: `${region.y * 100}%`,
            width: `${region.w * 100}%`,
            height: `${region.h * 100}%`,
          }}
        >
          <span data-region="true">{name}</span>
          <i data-resize="true" />
        </div>
      )}
    </div>
  );
}
