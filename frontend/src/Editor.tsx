import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Scissors,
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
  Block,
  clamp,
  Cut,
  Edit,
  layoutNames,
  Project,
  Region,
  stamp,
  Template,
  uid,
} from "./domain";
import { Composition } from "./Composition";
import {
  MediaTools,
  FontPicker,
  PreviewMixer,
  useProjectFont,
} from "./MediaTools";

type Doc = { cut: Cut; edit: Edit };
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
}: {
  project: Project;
  cutId: string;
  templates: Template[];
  onClose: () => void;
  onRefresh: () => void;
  onExport: (ids: string[]) => Promise<void>;
  onTemplate: () => void;
}) {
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
    draft = useRef<Doc | null>(null),
    saved = useRef(""),
    version = useRef(0),
    saving = useRef(false),
    alive = useRef(true);
  const fontError = useProjectFont(
    project,
    doc?.edit.caption_style.font ?? "Arial",
  );
  draft.current = doc;
  function accept(value: Doc) {
    saved.current = serialize(value);
    version.current = value.edit.version;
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
  async function save() {
    if (!draft.current) return false;
    if (saving.current) {
      setError("Aguarde o salvamento em andamento antes de continuar.");
      return false;
    }
    if (serialize(draft.current) === saved.current) return true;
    const outgoing = structuredClone(draft.current);
    outgoing.edit.version = version.current;
    saving.current = true;
    setSaveState("Salvando…");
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
      saved.current = serialize(outgoing);
      if (alive.current) {
        setDoc((current) =>
          current
            ? {
                ...current,
                cut: { ...current.cut, history: result.cut.history },
                edit: {
                  ...current.edit,
                  version: result.edit.version,
                  captions:
                    serialize(current) === serialize(outgoing)
                      ? result.edit.captions
                      : current.edit.captions,
                },
              }
            : result,
        );
        setSaveState("Salvo neste computador");
        setError("");
        onRefresh();
      }
      return true;
    } catch (e) {
      setError((e as Error).message);
      setSaveState("Falha ao salvar · alterações locais mantidas");
      return false;
    } finally {
      saving.current = false;
    }
  }
  useEffect(() => {
    if (!doc || serialize(doc) === saved.current) return;
    setSaveState("Alterações pendentes…");
    const timer = setTimeout(() => {
      void save();
    }, 800);
    return () => clearTimeout(timer);
  }, [doc]);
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
  const edit = (change: Partial<Edit>) =>
    setDoc((d) => (d ? { ...d, edit: { ...d.edit, ...change } } : d));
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
  const updateBlock = (id: string, patch: Partial<Block>) =>
    edit({
      captions: e.captions.map((b) =>
        b.id === id ? { ...b, ...patch, words: [], word_valid: false } : b,
      ),
    });
  const interval = Math.max(0.01, cut.end - cut.start),
    windowStart = Math.max(0, cut.start - 5),
    windowEnd = Math.min(project.meta!.duration, cut.end + 5),
    windowLength = windowEnd - windowStart;
  const pos = (time: number) =>
    `${clamp(((time - windowStart) / windowLength) * 100, 0, 100)}%`;
  const captionProps = (patch: Partial<Edit["caption_style"]>) =>
    edit({ caption_style: { ...style, ...patch } });
  const titleProps = (patch: Partial<Edit["title_layer"]>) =>
    edit({ title_layer: { ...t, ...patch } });
  const layoutProps = (patch: Partial<Edit["layout"]>) =>
    edit({ layout: { ...layout, ...patch } });
  return (
    <div className="clip-editor">
      <header className="editor-top">
        <button
          onClick={() => {
            void save().then((ok) => {
              if (ok) onClose();
            });
          }}
        >
          <ArrowLeft size={16} /> Galeria
        </button>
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
      />
      <div
        className={`editor-workspace ${panel ? "" : "collapsed-properties"}`}
      >
        <nav className="editor-tools">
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
                className={tool === name ? "active" : ""}
                onClick={() => {
                  setTool(String(name));
                  setPanel(true);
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
              cutStart={cut.start}
              guides={guides}
              onSelect={(name) => {
                setTool(name);
                setPanel(true);
              }}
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
          <p className="preview-label">
            Prévia do navegador aproximada · confira fontes/destaques no render
            fiel de 5 s.
          </p>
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
            <div className="faithful-preview">
              {project.suggestions.find((c) => c.id === cutId)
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
          <aside className="editor-properties">
            <div className="properties-title">
              <h2>{tool}</h2>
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
                kind="audio"
                duration={interval}
                onAudition={() => video.current?.pause()}
              />
            )}
            {tool === "Vídeo adicional" && (
              <MediaTools
                project={project}
                edit={e}
                change={edit}
                refresh={onRefresh}
                kind="video"
                duration={interval}
                onAudition={() => video.current?.pause()}
              />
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
                      <span className={`layout-symbol ${kind}`} />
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
                  <button
                    key={template.id}
                    onClick={() => {
                      if (
                        confirm(
                          "Substituir layout e estilo deste corte? Texto e legendas individuais serão preservados.",
                        )
                      )
                        edit({
                          layout: template.layout,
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
                    {template.name}
                  </button>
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
                    Início no original (s)
                    <input
                      type="number"
                      step={0.1}
                      value={t.start}
                      onChange={(ev) => titleProps({ start: +ev.target.value })}
                    />
                  </label>
                  <label>
                    Fim no original (s)
                    <input
                      type="number"
                      step={0.1}
                      value={t.end}
                      onChange={(ev) => titleProps({ end: +ev.target.value })}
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
              <>
                <div className="caption-presets">
                  {[
                    ["Branco", "#FFFFFF"],
                    ["Ciano", "#39D7E8"],
                    ["Amarelo", "#FFC857"],
                  ].map(([name, color]) => (
                    <button
                      key={name}
                      onClick={() =>
                        captionProps({
                          color: "#FFFFFF",
                          highlight: color,
                          outline: 3,
                          outline_color: "#10131A",
                        })
                      }
                    >
                      {name}
                    </button>
                  ))}
                </div>
                <details>
                  <summary>Estilo e margens</summary>
                  <label>Fonte</label>
                  <FontPicker
                    project={project}
                    value={style.font}
                    onChange={(font) => captionProps({ font })}
                    refresh={onRefresh}
                  />
                  <button
                    onClick={() =>
                      captionProps({ background: true, background_opacity: 1 })
                    }
                  >
                    Fundo sólido
                  </button>
                  <button
                    onClick={() =>
                      captionProps({
                        background: true,
                        background_opacity: 0.5,
                      })
                    }
                  >
                    Fundo semitransparente
                  </button>
                  <label>
                    Opacidade do fundo
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step=".05"
                      value={style.background_opacity}
                      onChange={(ev) =>
                        captionProps({
                          background_opacity: Number(ev.target.value),
                        })
                      }
                    />
                  </label>
                  {(
                    [
                      "size",
                      "x",
                      "y",
                      "width",
                      "lines",
                      "outline",
                      "margin",
                    ] as const
                  ).map((k) => (
                    <label key={k}>
                      {
                        {
                          size: "Tamanho",
                          x: "Posição X",
                          y: "Posição Y",
                          width: "Largura",
                          lines: "Linhas por bloco",
                          outline: "Contorno",
                          margin: "Margem de guia",
                        }[k]
                      }
                      <input
                        type="range"
                        value={style[k]}
                        min={
                          k === "size"
                            ? 20
                            : k === "lines"
                              ? 1
                              : k === "outline"
                                ? 0
                                : k === "margin"
                                  ? 0.02
                                  : k === "width"
                                    ? 0.2
                                    : 0.1
                        }
                        max={
                          k === "size"
                            ? 100
                            : k === "lines"
                              ? 4
                              : k === "outline"
                                ? 8
                                : k === "margin"
                                  ? 0.15
                                  : 0.9
                        }
                        step={
                          ["size", "lines", "outline"].includes(k) ? 1 : 0.01
                        }
                        onChange={(ev) =>
                          captionProps({ [k]: +ev.target.value })
                        }
                      />
                      <span>{style[k]}</span>
                    </label>
                  ))}
                  <label>
                    Texto
                    <input
                      type="color"
                      value={style.color}
                      onChange={(ev) =>
                        captionProps({ color: ev.target.value })
                      }
                    />
                  </label>
                  <label>
                    Destaque
                    <input
                      type="color"
                      value={style.highlight}
                      onChange={(ev) =>
                        captionProps({ highlight: ev.target.value })
                      }
                    />
                  </label>
                  <label>
                    Cor do contorno
                    <input
                      type="color"
                      value={style.outline_color}
                      onChange={(ev) =>
                        captionProps({ outline_color: ev.target.value })
                      }
                    />
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={style.background}
                      onChange={(ev) =>
                        captionProps({ background: ev.target.checked })
                      }
                    />{" "}
                    Fundo da legenda
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={style.karaoke}
                      onChange={(ev) =>
                        captionProps({ karaoke: ev.target.checked })
                      }
                    />{" "}
                    Destacar palavra atual quando alinhamento é válido
                  </label>
                  <p className="small muted">
                    Guias configuráveis, sem promessa de área segura universal.
                    Correções invalidam tempos por palavra do bloco alterado.
                  </p>
                </details>
                <a
                  className="button"
                  href={`/api/projects/${project.id}/clips/${cutId}/captions.srt`}
                >
                  Baixar SRT corrigido salvo
                </a>
                <button
                  onClick={() =>
                    edit({
                      captions: [
                        ...e.captions,
                        {
                          id: uid(),
                          start: clamp(at, cut.start, cut.end - 0.1),
                          end: Math.min(cut.end, at + 2),
                          text: "Nova legenda",
                          words: [],
                          word_valid: false,
                        },
                      ].sort((a, b) => a.start - b.start),
                    })
                  }
                >
                  Adicionar bloco no cursor
                </button>
                {e.captions.map((block, index) => (
                  <article
                    key={block.id}
                    className={`caption-block ${block.start <= at && at < block.end ? "current" : ""}`}
                  >
                    <button
                      className="caption-time"
                      onClick={() => seek(block.start)}
                    >
                      {stamp(block.start - cut.start)} clipe ·{" "}
                      {stamp(block.start)} original
                    </button>
                    <div className="two-col">
                      <label>
                        Início original
                        <input
                          type="number"
                          step={0.01}
                          value={block.start}
                          onChange={(ev) =>
                            updateBlock(block.id, { start: +ev.target.value })
                          }
                        />
                      </label>
                      <label>
                        Fim original
                        <input
                          type="number"
                          step={0.01}
                          value={block.end}
                          onChange={(ev) =>
                            updateBlock(block.id, { end: +ev.target.value })
                          }
                        />
                      </label>
                    </div>
                    <textarea
                      aria-label={`Texto do bloco ${index + 1}`}
                      value={block.text}
                      rows={2}
                      onChange={(ev) =>
                        updateBlock(block.id, { text: ev.target.value })
                      }
                    />
                    <small>
                      {block.word_valid
                        ? "✓ Alinhamento original por palavra"
                        : "Por bloco · alinhamento por palavra indisponível/inválido"}
                    </small>
                    <div className="inline-actions">
                      <button
                        onClick={() => {
                          const time =
                              block.start < at && at < block.end
                                ? at
                                : (block.start + block.end) / 2,
                            words = block.text.split(/\s+/),
                            mid = Math.max(1, Math.floor(words.length / 2));
                          edit({
                            captions: e.captions.flatMap((b) =>
                              b.id === block.id
                                ? [
                                    {
                                      ...b,
                                      end: time,
                                      text: words.slice(0, mid).join(" "),
                                      words: [],
                                      word_valid: false,
                                    },
                                    {
                                      ...b,
                                      id: uid(),
                                      start: time,
                                      text: words.slice(mid).join(" "),
                                      words: [],
                                      word_valid: false,
                                    },
                                  ]
                                : [b],
                            ),
                          });
                        }}
                      >
                        Dividir
                      </button>
                      <button
                        disabled={index === e.captions.length - 1}
                        onClick={() => {
                          const next = e.captions[index + 1];
                          edit({
                            captions: e.captions.flatMap((b, i) =>
                              i === index
                                ? [
                                    {
                                      ...b,
                                      end: Math.max(b.end, next.end),
                                      text: b.text + "\n" + next.text,
                                      words: [],
                                      word_valid: false,
                                    },
                                  ]
                                : i === index + 1
                                  ? []
                                  : [b],
                            ),
                          });
                        }}
                      >
                        Unir ao próximo
                      </button>
                      <button
                        onClick={() =>
                          edit({
                            captions: e.captions.filter(
                              (b) => b.id !== block.id,
                            ),
                          })
                        }
                      >
                        Remover bloco
                      </button>
                    </div>
                  </article>
                ))}
              </>
            )}
          </aside>
        )}
      </div>
      <section className="timeline">
        <div className="timeline-header">
          <Scissors size={16} />
          <strong>Intervalo não destrutivo</strong>
          <span>Espaço: reproduzir · ←/→: 0,25 s · Ctrl+Z: desfazer</span>
        </div>
        <div className="trim-fields">
          <label>
            Entrada original (s)
            <input
              type="number"
              min={0}
              max={cut.end - 0.05}
              step={0.01}
              value={cut.start}
              onChange={(ev) =>
                setDoc({ ...doc, cut: { ...cut, start: +ev.target.value } })
              }
            />
          </label>
          <button
            onClick={() =>
              setDoc({
                ...doc,
                cut: { ...cut, start: clamp(at, 0, cut.end - 0.05) },
              })
            }
          >
            Entrada no cursor
          </button>
          <label>
            Saída original (s)
            <input
              type="number"
              min={cut.start + 0.05}
              max={project.meta!.duration}
              step={0.01}
              value={cut.end}
              onChange={(ev) =>
                setDoc({ ...doc, cut: { ...cut, end: +ev.target.value } })
              }
            />
          </label>
          <button
            onClick={() =>
              setDoc({
                ...doc,
                cut: {
                  ...cut,
                  end: clamp(at, cut.start + 0.05, project.meta!.duration),
                },
              })
            }
          >
            Saída no cursor
          </button>
          <span className="mono">{interval.toFixed(2)} s</span>
        </div>
        <div className="timeline-ruler">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i}>{stamp(windowStart + (windowLength * i) / 6)}</span>
          ))}
        </div>
        <div
          className="timeline-lanes"
          onPointerDown={(ev) => {
            const rect = ev.currentTarget.getBoundingClientRect();
            seek(
              windowStart +
                clamp((ev.clientX - rect.left) / rect.width, 0, 1) *
                  windowLength,
            );
          }}
        >
          <div
            className="video-lane"
            style={{
              left: pos(cut.start),
              width: `${(interval / windowLength) * 100}%`,
            }}
          >
            VÍDEO · {stamp(cut.start)} → {stamp(cut.end)}
          </div>
          <div className="subtitle-lane">
            {e.captions
              .filter((b) => b.end > windowStart && b.start < windowEnd)
              .map((b) => (
                <button
                  key={b.id}
                  style={{
                    left: pos(b.start),
                    width: `${Math.max(1, ((Math.min(windowEnd, b.end) - Math.max(windowStart, b.start)) / windowLength) * 100)}%`,
                  }}
                  onPointerDown={(ev) => ev.stopPropagation()}
                  onClick={() => {
                    seek(b.start);
                    setTool("Legendas");
                    setPanel(true);
                  }}
                  title={b.text}
                >
                  {b.text}
                </button>
              ))}
          </div>
          {t.enabled && (
            <div
              className="title-lane"
              style={{
                left: pos(t.start),
                width: `${Math.max(1, ((Math.min(windowEnd, t.end) - Math.max(windowStart, t.start)) / windowLength) * 100)}%`,
              }}
            >
              {t.text}
            </div>
          )}
          <div className="playhead" style={{ left: pos(at) }} />
          {e.music && (
            <div
              className="music-lane"
              style={{
                left: pos(cut.start + e.music.clip_start),
                width: `${(Math.min(interval - e.music.clip_start, e.music.duration) / windowLength) * 100}%`,
              }}
            >
              MÚSICA · {stamp(e.music.clip_start)} · {e.music.volume * 100}%
            </div>
          )}
          {e.extra_video && (
            <div
              className="extra-lane"
              style={{
                left: pos(cut.start + e.extra_video.clip_start),
                width: `${(Math.min(interval - e.extra_video.clip_start, e.extra_video.duration) / windowLength) * 100}%`,
              }}
            >
              VÍDEO ADICIONAL · {stamp(e.extra_video.clip_start)}
            </div>
          )}
        </div>
        <label className="timeline-slider">
          Cursor no original
          <input
            aria-label="Cursor na linha do tempo"
            type="range"
            min={windowStart}
            max={windowEnd}
            step={0.01}
            value={clamp(at, windowStart, windowEnd)}
            onChange={(ev) => seek(+ev.target.value)}
          />
        </label>
        <div className="trim-handles">
          <label>
            Alça de entrada
            <input
              aria-label="Alça de entrada"
              type="range"
              min={windowStart}
              max={Math.min(cut.end - 0.05, windowEnd)}
              step={0.01}
              value={cut.start}
              onChange={(ev) =>
                setDoc({ ...doc, cut: { ...cut, start: +ev.target.value } })
              }
            />
          </label>
          <label>
            Alça de saída
            <input
              aria-label="Alça de saída"
              type="range"
              min={Math.max(cut.start + 0.05, windowStart)}
              max={windowEnd}
              step={0.01}
              value={cut.end}
              onChange={(ev) =>
                setDoc({ ...doc, cut: { ...cut, end: +ev.target.value } })
              }
            />
          </label>
        </div>
      </section>
    </div>
  );
}

function RegionPicker({
  source,
  at,
  region,
  other,
  name,
  onChange,
}: {
  source: string;
  at: number;
  region: Region | null;
  other: Region | null;
  name: string;
  onChange: (r: Region) => void;
}) {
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
      onPointerDown={(ev) => {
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
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
    >
      <video
        ref={video}
        src={source}
        muted
        preload="metadata"
        onLoadedMetadata={() => {
          if (video.current) video.current.currentTime = at;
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
