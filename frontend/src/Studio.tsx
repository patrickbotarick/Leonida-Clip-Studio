import React, { useEffect, useRef, useState } from "react";
import {
  FolderOpen,
  Plus,
  LayoutTemplate,
  Download,
  Settings2,
  Scissors,
  Link,
  Check,
  Play,
  ThumbsUp,
  ThumbsDown,
  SlidersHorizontal,
  ArrowLeft,
  LoaderCircle,
  ChevronLeft,
  ChevronRight,
  Film,
} from "lucide-react";
import {
  api,
  Cut,
  defaultLayout,
  Edit,
  Job,
  Project,
  stamp,
  Template,
} from "./domain";
import { SettingsWorkspace } from "./SettingsWorkspace";
import { TaskCenter } from "./Notifications";
import { ExportResults } from "./ExportResults";
import { Editor } from "./Editor";
import { Composition } from "./Composition";
import { LegacyStudio } from "./LegacyStudio";
import { useNotifications } from "./Notifications";
import { ContextStatus } from "./ContextStatus";
import { PreviewMixer } from "./MediaTools";

import { ClipReview, TitleTools } from "./Dialogs";
import { TemplatePreview } from "./TemplatePreview";
import { Library, ProjectActions, ProjectSummary } from "./Library";
import { QuickSetup } from "./QuickSetup";
import { EpisodeMap } from "./EpisodeMap";

type Diagnostic = {
  checks?: {
    name: string;
    state: string;
    result: string;
    action: string;
    detail: string;
    tested_at: number;
  }[];
  ollama_runtime?: { name: string; size_vram: number; size: number }[];
  gpu: string;
  hardware: { cuda_validated: boolean; cuda_error?: string; model?: string };
  free_gb: number;
  data_dir: string;
  tools: Record<string, string>;
};
export function Studio() {
  const [mode, setMode] = useState(localStorage.getItem("leonida-mode") || "quick");
  const [entryMode, setEntryMode] = useState<"long" | "clip">("long");
  const [directProject, setDirectProject] = useState("");
  function switchMode(next: string) { setMode(next); localStorage.setItem("leonida-mode", next); }
  const { notify } = useNotifications();
  const setNotice = (message: string) => {
    if (message) notify(message);
  };
  const knownJobs = useRef(new Map<string, string>()),
    jobsReady = useRef(false),
    editorRef = useRef(""),
    editorSave = useRef<(() => Promise<boolean>) | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]),
    [key, setKey] = useState(localStorage.getItem("leonida-project") ?? ""),
    [project, setProject] = useState<Project | null>(null),
    [page, setPage] = useState("library"),
    [jobs, setJobs] = useState<Job[]>([]),
    [templates, setTemplates] = useState<Template[]>([]),
    [error, setError] = useState(""),
    [connectionError, setConnectionError] = useState(""),
    [upload, setUpload] = useState<number | null>(null),
    [editor, setEditor] = useState(""),
    [collapsed, setCollapsed] = useState(false);
  const [filter, setFilter] = useState("all"),
    [sort, setSort] = useState("priority"),
    [galleryPage, setGalleryPage] = useState(0),
    [selection, setSelection] = useState<string[]>([]),
    [reviewing, setReviewing] = useState(""),
    [playing, setPlaying] = useState(""),
    [batchTemplate, setBatchTemplate] = useState("builtin-fit");
  const [url, setUrl] = useState(""),
    [quality, setQuality] = useState("1080"),
    [youtubeKey, setYoutubeKey] = useState(""),
    [continueFrom, setContinueFrom] = useState(""),
    [usePrevious, setUsePrevious] = useState(false);
  const [exportIds, setExportIds] = useState<string[]>([]),
    [exportMode, setExportMode] = useState("vertical-fit"),
    [burn, setBurn] = useState(true),
    [output, setOutput] = useState<number | null>(null),
    [diagnostic, setDiagnostic] = useState<Diagnostic | null>(null),
    [ollamaDevice, setOllamaDevice] = useState(
      localStorage.getItem("leonida-ollama-device") ?? "auto",
    );
  const input = useRef<HTMLInputElement>(null),
    xhr = useRef<XMLHttpRequest | null>(null),
    scroll = useRef(0),
    requested = useRef(new Set<string>()),
    keyRef = useRef(key),
    outputFor = useRef("");
  keyRef.current = key;
  editorRef.current = editor;
  const exportDialog = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!exportIds.length || !project) return;
    const previous = document.activeElement as HTMLElement | null;
    exportDialog.current?.querySelector<HTMLElement>("select,button")?.focus();
    return () => {
      if (previous?.isConnected) previous.focus();
    };
  }, [exportIds.length, !!project]);
  async function openResults(projectId: string) {
    if (
      editorRef.current &&
      editorSave.current &&
      !(await editorSave.current())
    )
      return false;
    setEditor("");
    setKey(projectId);
    setPage("exports");
    return true;
  }
  useEffect(() => {
    if (!jobsReady.current) {
      jobs.forEach((j) => knownJobs.current.set(j.id, j.status));
      if (jobs.length) jobsReady.current = true;
      return;
    }
    for (const j of jobs) {
      const previous = knownJobs.current.get(j.id);
      knownJobs.current.set(j.id, j.status);
      if (
        previous === j.status ||
        !["done", "error", "partial", "cancelled"].includes(j.status) ||
        ![
          "export",
          "analyze",
          "contextual",
          "titles",
          "transcribe",
          "youtube-download",
        ].includes(j.kind)
      )
        continue;
      const message =
        j.kind === "export"
          ? j.status === "done"
            ? "Exportação concluída"
            : j.status === "partial"
              ? "Exportação parcial"
              : j.status === "cancelled"
                ? "Exportação cancelada"
                : "Falha na exportação"
          : j.kind === "contextual"
            ? "Avaliação contextual encerrada. Consulte o diagnóstico."
            : j.stage;
      notify(message, {
        key: `job:${j.id}:${j.status}`,
        actionLabel: j.kind === "export" ? "Ver resultado" : undefined,
        action:
          j.kind === "export" ? () => openResults(j.project_id) : undefined,
        duration: j.kind === "export" ? 0 : 4500,
      });
    }
  }, [jobs]);
  const busy = jobs.some(
      (j) => j.project_id === key && ["queued", "running"].includes(j.status),
    ),
    active = jobs.filter((j) => ["queued", "running"].includes(j.status));
  async function refresh() {
    const [list, tasks] = await Promise.all([
      api<typeof projects>("/projects"),
      api<Job[]>("/jobs"),
    ]);
    setConnectionError("");
    setProjects(list);
    setJobs(tasks);
    if (keyRef.current && list.some((p) => p.id === keyRef.current)) {
      const id = keyRef.current;
      const p = await api<Project>("/projects/" + id);
      if (keyRef.current === id) {
        setProject(p);
        if (outputFor.current !== id && p.meta) {
          setOutput(
            p.audio_settings
              ? p.audio_settings.output_track
              : (p.meta.audio[0]?.index ?? null),
          );
          outputFor.current = id;
        }
      }
    }
  }
  const run = (action: () => Promise<unknown>) => {
    setError("");
    void action().catch((e) => setError(e.message));
  };
  const loadTemplates = () => {
    void api<Template[]>("/templates")
      .then(setTemplates)
      .catch((e) => setError(e.message));
  };
  useEffect(() => {
    run(refresh);
    loadTemplates();
    void api<Diagnostic>("/diagnostics")
      .then(setDiagnostic)
      .catch((e) => setError(e.message));
    const timer = setInterval(() => {
      void refresh().catch((e) => setConnectionError(e.message));
    }, 1800);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    setProject(null);
    setSelection([]);
    setPlaying("");
    setEditor("");
    setGalleryPage(0);
    localStorage.setItem("leonida-project", key);
    if (key) void refresh().catch((e) => setConnectionError(e.message));
  }, [key]);
  useEffect(() => {
    if (
      project?.meta &&
      !project.thumbnail &&
      !busy &&
      !requested.current.has(key)
    ) {
      requested.current.add(key);
      run(async () => {
        await api(`/projects/${key}/poster`, {});
        await refresh();
      });
    }
  }, [project?.meta, busy, key]);
  function choose(id: string) {
    setKey(id);
    setPage("projects");
  }
  function importFile(file: File) {
    setUpload(0);
    setError("");
    const req = new XMLHttpRequest();
    xhr.current = req;
    req.open("POST", "/api/import?entry_mode=" + entryMode + "&filename=" + encodeURIComponent(file.name));
    req.setRequestHeader("Content-Type", "application/octet-stream");
    req.upload.onprogress = (ev) => {
      if (ev.lengthComputable)
        setUpload(Math.round((ev.loaded / ev.total) * 100));
    };
    req.onload = () => {
      setUpload(null);
      try {
        const result = JSON.parse(req.responseText);
        if (req.status >= 400)
          throw new Error(result.detail || "Falha na importação");
        setKey(result.project_id);
        setPage("analysis");
        if (entryMode === "clip") setDirectProject(result.project_id);
        void refresh();
      } catch (e) {
        setError((e as Error).message);
      }
    };
    req.onerror = () => {
      setUpload(null);
      setError("Conexão interrompida; importe o arquivo novamente.");
    };
    req.onabort = () => {
      setUpload(null);
      setNotice("Importação cancelada.");
    };
    req.send(file);
  }
  async function lookup() {
    setContinueFrom(key);
    const result = await api<{ project_id: string }>("/youtube/info", {
      url,
      quality,
    });
    setYoutubeKey(result.project_id);
    setKey(result.project_id);
    setPage("new");
    await refresh();
  }
  function editCut(c: Cut) {
    scroll.current = window.scrollY;
    setPlaying("");
    setEditor(c.id);
  }
  useEffect(() => {
    if (!directProject || project?.id !== directProject || !project.meta || !project.preview || busy) return;
    const id = directProject;
    setDirectProject("");
    void (async () => {
      try { const result = await api<{cut_id:string}>(`/projects/${id}/ready-clip`, {}); await refresh(); setPage("projects"); setEditor(result.cut_id); }
      catch(e) { setError((e as Error).message); }
    })();
  }, [directProject, project?.id, project?.preview, busy]);
  async function review(c: Cut, status: string) {
    await api(
      `/projects/${key}/suggestions/${c.id}`,
      { title: c.title, start: c.start, end: c.end, status },
      "PATCH",
    );
    await refresh();
    if (status === "discarded") {
      const pid = key;
      notify("Corte descartado", {
        key: `discard:${pid}:${c.id}`,
        actionLabel: "Desfazer",
        action: async () => {
          const current = await api<{ cut: Cut }>(
            `/projects/${pid}/clips/${c.id}`,
          );
          await api(
            `/projects/${pid}/suggestions/${c.id}`,
            {
              title: current.cut.title,
              start: current.cut.start,
              end: current.cut.end,
              status: c.status,
            },
            "PATCH",
          );
          await refresh();
          notify("Descarte desfeito.");
        },
      });
    }
  }
  async function feedback(
    c: Cut,
    value: string,
    note = c.feedback?.note ?? "",
  ) {
    await api(
      `/projects/${key}/clips/${c.id}/feedback`,
      { value, note },
      "PUT",
    );
    await refresh();
  }
  async function applyTemplate() {
    try {
      await api(`/projects/${key}/apply-template`, {
        ids: selection,
        template_id: batchTemplate,
      });
    } catch (e) {
      if (!(e as Error).message.includes("Confirme")) throw e;
      if (
        !confirm(
          "Substituir layout e estilo nos cortes selecionados? As legendas corrigidas e os textos individuais serão preservados.",
        )
      )
        return;
      await api(`/projects/${key}/apply-template`, {
        ids: selection,
        template_id: batchTemplate,
        overwrite_confirmed: true,
      });
    }
    setNotice("Template aplicado aos cortes selecionados.");
    await refresh();
  }
  async function askExport(ids: string[]) {
    setExportIds(ids);
  }
  async function doExport() {
    if (!project) return;
    for (const id of exportIds) {
      const c = project.suggestions.find((c) => c.id === id);
      if (c && c.status !== "approved") await review(c, "approved");
    }
    await api(`/projects/${key}/export`, {
      ids: exportIds,
      mode: exportMode,
      output_track: output,
      burn_subtitles: burn,
      use_edit: true,
    });
    setExportIds([]);
    setNotice(
      "Exportação adicionada à fila. Resultados e falhas por corte aparecem em Exportados.",
    );
    await refresh();
  }
  const clips = (project?.suggestions ?? [])
    .filter((c) => filter === "all" || c.status === filter)
    .sort((a, b) =>
      sort === "original"
        ? a.start - b.start
        : sort === "duration"
          ? b.end - b.start - (a.end - a.start)
          : b.score - a.score,
    );
  const pages = Math.max(1, Math.ceil(clips.length / 8)),
    visible = clips.slice(galleryPage * 8, galleryPage * 8 + 8);
  const currentJobs = jobs.filter((j) => j.project_id === key).slice(0, 12);
  useEffect(() => {
    if (!project?.preview || busy || editor || page !== "projects") return;
    const ids = visible.filter((c) => !c.thumbnail).map((c) => c.id);
    const token = "thumbs:" + key + ":" + ids.join(",");
    if (!ids.length || requested.current.has(token)) return;
    requested.current.add(token);
    void api(`/projects/${key}/clip-thumbnails`, { ids })
      .then(refresh)
      .catch((e) => setError(e.message));
  }, [
    key,
    page,
    galleryPage,
    filter,
    sort,
    busy,
    project?.preview,
    project?.suggestions,
    editor,
  ]);
  const pendingExportEdit = useRef<{ project: string; cut: string } | null>(
    null,
  );
  useEffect(() => {
    const next = pendingExportEdit.current;
    if (next && project?.id === next.project) {
      pendingExportEdit.current = null;
      setEditor(next.cut);
    }
  }, [project]);
  const linkInfo = key === youtubeKey ? project?.youtube_info : null;
  if (editor && project?.meta)
    return (
      <>
        <TaskCenter
          upload={upload}
          cancelUpload={() => xhr.current?.abort()}
          jobs={jobs}
          projects={projects}
          refresh={refresh}
          open={(id, kind) => {
            if (kind === "export") void openResults(id);
            else {
              setKey(id);
              setEditor("");
              setPage("projects");
            }
          }}
        />
        <Editor
          key={key + "-" + editor}
          project={project}
          cutId={editor}
          templates={templates}
          onClose={() => {
            setEditor("");
            requestAnimationFrame(() => window.scrollTo(0, scroll.current));
          }}
          onRefresh={() => void refresh()}
          onExport={askExport}
          registerSave={(fn) => {
            editorSave.current = fn;
          }}
          onTemplate={loadTemplates}
        />
        {exportModal()}
      </>
    );
  function exportModal() {
    if (!exportIds.length || !project) return null;
    const pending = exportIds.some(
      (id) =>
        project.suggestions.find((c) => c.id === id)?.status !== "approved",
    );
    return (
      <div className="modal-backdrop">
        <section
          ref={exportDialog}
          className="export-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar exportação"
          onKeyDown={(ev) => {
            if (ev.key === "Escape") {
              ev.stopPropagation();
              setExportIds([]);
            }
            if (ev.key !== "Tab") return;
            const controls = Array.from(
              ev.currentTarget.querySelectorAll<HTMLElement>(
                "button:not(:disabled),input,select,a[href]",
              ),
            );
            const first = controls[0],
              last = controls[controls.length - 1];
            if (ev.shiftKey && document.activeElement === first) {
              ev.preventDefault();
              last?.focus();
            } else if (!ev.shiftKey && document.activeElement === last) {
              ev.preventDefault();
              first?.focus();
            }
          }}
        >
          <h2>Exportar {exportIds.length} corte(s)</h2>
          {error && <p role="alert">{error}</p>}
          <p>Usaremos os layouts e as legendas salvos de cada corte.</p>
          <label>
            Formato
            <select
              value={exportMode}
              onChange={(e) => setExportMode(e.target.value)}
            >
              <option value="vertical-fit">
                Vertical 1080 × 1920 · composição revisada
              </option>
              <option value="horizontal">Horizontal · quadro original</option>
            </select>
          </label>
          <label>
            Faixa original na mistura · saída única
            <select
              value={output ?? ""}
              onChange={(e) =>
                setOutput(e.target.value === "" ? null : +e.target.value)
              }
            >
              <option value="">Sem áudio original</option>
              {project.meta?.audio.map((t) => (
                <option key={t.index} value={t.index}>
                  Faixa {t.index} ·{" "}
                  {t.tags.title ?? t.tags.handler_name ?? "sem identificação"} ·{" "}
                  {t.channels}ch
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={burn}
              onChange={(e) => setBurn(e.target.checked)}
            />{" "}
            Incorporar as legendas corrigidas e o título ativado
          </label>
          <p className="small muted">
            SRT separado e manifesto sempre acompanham o vídeo. Em layouts com
            webcam, selecione as regiões antes de exportar.
          </p>
          {pending && (
            <p className="warning">
              Há cortes pendentes/descartados na seleção. A confirmação abaixo
              também os aprovará.
            </p>
          )}
          <div className="inline-actions">
            <button onClick={() => setExportIds([])}>Voltar</button>
            <button
              className="primary"
              disabled={busy}
              onClick={() => run(doExport)}
            >
              {pending
                ? "Aprovar selecionados e exportar"
                : "Exportar selecionados"}
            </button>
          </div>
        </section>
      </div>
    );
  }
  return (
    <div className={`studio-shell ${collapsed ? "rail-collapsed" : ""}`}>
      <aside className="rail">
        <a
          className="studio-brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setPage("library");
          }}
        >
          <span>
            <img
              src="/brand/leonida-mark.png"
              alt="Código Leonida"
              width="36"
              height="36"
            />
          </span>
          <div>
            Leonida<small>CLIP STUDIO</small>
          </div>
        </a>
        <button
          className="rail-collapse"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? "Expandir navegação" : "Recolher navegação"}
          aria-expanded={!collapsed}
        >
          <ChevronLeft size={15} />
        </button>
        <div className="rail-label">ESTÚDIO LOCAL</div>
        <nav>
          {[
            ["library", FolderOpen, "Meus projetos"],
            ["new", Plus, "Novo vídeo"],
            ["templates", LayoutTemplate, "Templates"],
            ["exports", Download, "Exportados"],
            ["settings", Settings2, "Configurações"],
          ].map(([id, Icon, label]) => {
            const I = Icon as typeof Plus;
            return (
              <button
                key={String(id)}
                className={page === id ? "active" : ""}
                title={String(label)}
                onClick={() => {
                  setPage(String(id));
                  setPlaying("");
                }}
              >
                <I size={18} />
                <span>{String(label)}</span>
              </button>
            );
          })}
        </nav>
        <div className="rail-label">VÍDEOS RECENTES</div>
        <div className="rail-projects">
          {projects
            .filter((p) => p.organization === "active")
            .slice(0, 5)
            .map((p) => (
              <button
                key={p.id}
                className={key === p.id ? "current" : ""}
                title={p.name}
                onClick={() => choose(p.id)}
              >
                <Film size={15} />
                <span>
                  {p.name}
                  <small>
                    {p.meta
                      ? stamp(p.meta.duration)
                      : p.status === "consulting"
                        ? "Consultando link"
                        : p.status === "awaiting_download"
                          ? "Aguardando confirmação"
                          : p.status}
                  </small>
                </span>
              </button>
            ))}
        </div>
        <button onClick={() => setPage("library")}>
          Ver todos os projetos
        </button>
        <div className="rail-local">
          <span className="dot" /> Processamento local
          <small>Você revisa. Você decide.</small>
        </div>
      </aside>
      <main className="studio-main">
        {reviewing && project && (
          <ClipReview
            project={project}
            cuts={clips}
            id={reviewing}
            close={() => setReviewing("")}
            openEditor={editCut}
            review={review}
          />
        )}
        <header className="studio-header">
          <div>
            <div className="eyebrow">CÓDIGO LEONIDA / LEONIDA CLIP STUDIO</div>
            <h1>
              {page === "library"
                ? "Seus vídeos. Seu próximo corte."
                : page === "projects"
                  ? "Momentos que merecem um corte."
                  : page === "new"
                    ? "Seu próximo vídeo começa aqui."
                    : page === "templates"
                      ? "Uma composição, muitos cortes."
                      : page === "exports"
                        ? "Seus cortes, prontos para sair."
                        : page === "analysis"
                          ? "Prepare a análise do vídeo."
                          : "Processamento no seu computador."}
            </h1>
          </div>
          {page !== "settings" && (
            <div className="header-actions"><div className="mode-switch" role="group" aria-label="Modo de trabalho">
              <button aria-pressed={mode === "quick"} onClick={() => switchMode("quick")}>Rápido</button>
              <button aria-pressed={mode === "complete"} onClick={() => switchMode("complete")}>Completo</button>
            </div><button className="primary" onClick={() => setPage("new")}><Plus size={17} /> Novo vídeo</button></div>
          )}
        </header>
        {project && page !== "library" && page !== "settings" && (
          <div className="project-breadcrumb">
            <button onClick={() => setPage("library")}>Projetos</button>
            <span>/ {project.name}</span>
            <button onClick={() => setPage("projects")}>Cortes</button>
            <button onClick={() => setPage("analysis")}>
              Preparar e analisar
            </button>
            <button onClick={() => setPage("exports")}>Exportações</button>
            <ProjectActions
              key={key}
              id={key}
              refresh={refresh}
              onGone={() => {
                setKey("");
                setProject(null);
                setPage("library");
              }}
            />
          </div>
        )}
        {project && ["analysis", "projects", "exports"].includes(page) && <nav className="project-steps" aria-label="Etapas do projeto">
          {[['analysis','1','Preparar'],['projects','2','Selecionar e editar'],['exports','3','Exportar']].map(([id,n,label]) => <button key={id} aria-current={page===id ? "step" : undefined} onClick={() => setPage(id)}><span>{n}</span>{label}</button>)}
        </nav>}
        <input
          ref={input}
          type="file"
          accept=".mp4,.mkv,.mov"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) importFile(f);
            e.target.value = "";
          }}
        />
        {connectionError && (
          <div className="alert error" role="alert">
            Conexão interrompida. Tentando reconectar…{" "}
            <details>
              <summary>Detalhes técnicos</summary>
              {connectionError}
            </details>
          </div>
        )}
        {error && (
          <div className="alert error" role="alert">
            {error}
            <button onClick={() => setError("")}>Fechar</button>
          </div>
        )}
        <TaskCenter
          upload={upload}
          cancelUpload={() => xhr.current?.abort()}
          jobs={jobs}
          projects={projects}
          refresh={refresh}
          open={(id, kind) => {
            setKey(id);
            setPage(kind === "export" ? "exports" : "projects");
          }}
        />
        {page === "library" ? (
          <><section className="entry-choices" aria-label="Começar um projeto">
            <button className="entry-card" onClick={() => {setEntryMode("long"); setPage("new");}}><Scissors size={30}/><span><strong>Gerar cortes de vídeo longo</strong><small>Encontre os momentos. Prepare sua próxima publicação.</small></span><ChevronRight/></button>
            <button className="entry-card" onClick={() => {setEntryMode("clip"); setPage("new");}}><Film size={30}/><span><strong>Editar um corte pronto</strong><small>Abra no editor e trabalhe no seu ritmo.</small></span><ChevronRight/></button>
          </section><Library
            projects={projects}
            open={choose}
            refresh={refresh}
            newVideo={() => setPage("new")}
            onGone={(id) => {
              if (key === id) {
                setKey("");
                setProject(null);
              }
            }}
          /></>
        ) : page === "new" ? (
          <><div className="entry-intent" role="group" aria-label="Objetivo do vídeo"><button aria-pressed={entryMode==='long'} onClick={() => setEntryMode('long')}>Vídeo longo · gerar cortes</button><button aria-pressed={entryMode==='clip'} onClick={() => setEntryMode('clip')}>Corte pronto · editar direto</button></div><section className="new-video">
            <div className="import-local panel">
              <span className="import-icon">
                <FolderOpen size={34} />
              </span>
              <div className="eyebrow">GRAVAÇÃO ORIGINAL</div>
              <h2>{entryMode === "clip" ? "Seu corte, aberto para criar." : "Um vídeo. Muitos momentos."}</h2>
              <p>
                Importe sua gravação para escolher microfone, jogo, Discord ou
                mix pelo conteúdo.
              </p>
              <button
                className="primary"
                disabled={upload !== null}
                onClick={() => input.current?.click()}
              >
                Escolher arquivo local
              </button>
              <small>MP4, MKV ou MOV · original preservado</small>
            </div>
            <div className="import-youtube panel">
              <span className="import-icon">
                <Link size={30} />
              </span>
              <div className="eyebrow">VÍDEO PUBLICADO</div>
              <h2>Importar do YouTube</h2>
              <label>
                Link de um vídeo, Shorts ou live encerrada
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=…"
                />
              </label>
              <label>
                Qualidade máxima
                <select
                  value={quality}
                  onChange={(e) => setQuality(e.target.value)}
                >
                  <option value="720">Até 720p</option>
                  <option value="1080">Até 1080p</option>
                  <option value="best">Melhor disponível</option>
                </select>
              </label>
              <button
                disabled={!url.trim() || busy}
                onClick={() => run(lookup)}
              >
                Consultar vídeo
              </button>
              <p className="small muted">
                Vídeos individuais públicos. Sem playlists, lives em andamento,
                cookies ou login.
              </p>
              {linkInfo && (
                <div className="youtube-confirm">
                  {linkInfo.thumbnail && (
                    <img
                      src={linkInfo.thumbnail}
                      alt="Miniatura do vídeo consultado"
                    />
                  )}
                  <h3>{linkInfo.title}</h3>
                  <p>
                    {linkInfo.channel} · {stamp(linkInfo.duration)} ·{" "}
                    {linkInfo.estimated_bytes
                      ? `~${Math.round(linkInfo.estimated_bytes / 1024 / 1024)} MB`
                      : "Tamanho não informado pelo YouTube"}
                  </p>
                  <p className="warning">
                    O áudio disponível é o do vídeo publicado. Para usar faixas
                    separadas, importe a gravação original.
                  </p>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={usePrevious}
                      onChange={(e) => setUsePrevious(e.target.checked)}
                    />{" "}
                    Continuar automaticamente com configurações já confirmadas
                  </label>
                  {usePrevious && (
                    <>
                      <select
                        aria-label="Projeto com configurações confirmadas"
                        value={continueFrom}
                        onChange={(e) => setContinueFrom(e.target.value)}
                      >
                        <option value="">Selecione um projeto anterior</option>
                        {projects
                          .filter((p) => p.id !== youtubeKey && p.meta)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                      <p className="small muted">
                        Usa modelo/critério do projeto anterior, sem autorizar
                        novos downloads de modelos. Processa a duração do vídeo
                        publicado com sua única faixa.
                      </p>
                    </>
                  )}
                  <button
                    className="primary"
                    disabled={busy || (usePrevious && !continueFrom)}
                    onClick={() =>
                      run(async () => {
                        await api(`/projects/${key}/youtube/download`, {
                          quality,
                          confirmed: true,
                          continue_from: usePrevious ? continueFrom : null,
                        });
                        if (entryMode === "clip") setDirectProject(key);
                        setNotice(
                          "Download confirmado. Você pode cancelar ou repetir a etapa no histórico.",
                        );
                        await refresh();
                      })
                    }
                  >
                    Confirmar download{" "}
                    {quality === "best"
                      ? "na melhor qualidade"
                      : `até ${quality}p`}
                  </button>
                  {project?.meta && (
                    <button onClick={() => setPage("analysis")}>
                      Abrir configuração da análise <ChevronRight size={14} />
                    </button>
                  )}
                </div>
              )}
            </div>
          </section></>
        ) : page === "analysis" ? (
          project ? (
            <>
              <div className="flow-tabs">
                <button onClick={() => setPage("projects")}>
                  <ArrowLeft size={15} /> Galeria de cortes
                </button>
                <a href={`/api/projects/${key}/transcript.srt`}>
                  Baixar transcrição completa SRT
                </a>
              </div>
              <div className="preserve-note">
                Ao analisar novamente, cortes editados, aprovados, descartados e
                suas legendas próprias serão preservados. Sugestões pendentes
                sem edição podem ser substituídas.
              </div>
              {project.transcription_runtime && (
                <div className="runtime-info">
                  Solicitado: {project.transcription_runtime.requested} ·
                  utilizado: {project.transcription_runtime.used} · modelo:{" "}
                  {project.transcription_runtime.model} · precisão:{" "}
                  {project.transcription_runtime.precision}
                  {project.transcription_runtime.cache
                    ? " · resultado do cache"
                    : ""}
                  {project.transcription_runtime.fallback_reason && (
                    <p className="warning">
                      {project.transcription_runtime.fallback_reason}
                    </p>
                  )}
                </div>
              )}
              {mode === "quick" ? <QuickSetup key={key} project={project} busy={busy} refresh={refresh} complete={() => switchMode("complete")}/> : <div className="legacy-host" key={key}>
                <LegacyStudio projectId={key} />
              </div>}
              {project.meta && project.preview && <button disabled={busy} onClick={() => setDirectProject(key)}>Abrir vídeo inteiro no editor</button>}
            </>
          ) : (
            <p>Escolha ou importe um vídeo primeiro.</p>
          )
        ) : page === "templates" ? (
          <section>
            <p className="muted">
              Templates guardam composição, regiões proporcionais e estilo.
              Textos individuais e legendas corrigidas permanecem em cada corte.
            </p>
            <div className="template-library">
              {templates.map((t) => (
                <article className="panel" key={t.id}>
                  <TemplatePreview template={t} />
                  <h3>{t.name}</h3>
                  <p className="small muted">
                    {t.id.startsWith("builtin-")
                      ? "Template base"
                      : "Preset salvo"}{" "}
                    ·{" "}
                    {t.layout.webcam
                      ? "Região de webcam definida"
                      : "Webcam precisa de seleção manual para layouts duplos"}
                  </p>
                  <button
                    disabled={!selection.length || busy}
                    onClick={() => {
                      setBatchTemplate(t.id);
                      run(async () => {
                        try {
                          await api(`/projects/${key}/apply-template`, {
                            ids: selection,
                            template_id: t.id,
                          });
                        } catch (e) {
                          if (
                            !confirm(
                              "Substituir layout e estilo dos selecionados, preservando texto e legendas?",
                            )
                          )
                            return;
                          await api(`/projects/${key}/apply-template`, {
                            ids: selection,
                            template_id: t.id,
                            overwrite_confirmed: true,
                          });
                        }
                        await refresh();
                        setNotice("Template aplicado.");
                      });
                    }}
                  >
                    Usar template · {selection.length} selecionado(s)
                  </button>
                </article>
              ))}
            </div>
            <button onClick={() => setPage("projects")}>
              Escolher cortes na galeria
            </button>
          </section>
        ) : page === "exports" ? (
          project ? (
            <ExportResults
              project={project}
              refresh={refresh}
              jobs={jobs}
              projects={projects}
              onEdit={(id, pid) => {
                if (pid === key) {
                  const c = project.suggestions.find((c) => c.id === id);
                  if (c) editCut(c);
                } else {
                  pendingExportEdit.current = { project: pid, cut: id };
                  setKey(pid);
                }
              }}
            />
          ) : (
            <p>Escolha um projeto.</p>
          )
        ) : page === "settings" ? (
          <SettingsWorkspace
            diagnostic={diagnostic}
            refresh={() =>
              run(async () => setDiagnostic(await api("/diagnostics")))
            }
          >
            <section className="panel settings-content">
              <h2>Dispositivos e dependências</h2>
              <p className="muted">
                Detecção não comprova aceleração. GPU só aparece validada após
                inferência real.
              </p>
              <div className="diagnostic-checks">
                {diagnostic?.checks?.map((c) => (
                  <article key={c.name}>
                    <header>
                      <strong>{c.name}</strong>
                      <span className={`tag diagnostic-${c.state}`}>
                        {
                          {
                            detected: "Detectado",
                            validated: "Validado",
                            not_tested: "Não testado",
                            attention: "Atenção",
                            failed: "Falha",
                            optional_unavailable: "Opcional indisponível",
                          }[c.state]
                        }
                      </span>
                    </header>
                    <p>{c.result}</p>
                    <p className="small muted">
                      {new Date(c.tested_at * 1000).toLocaleString("pt-BR")} ·{" "}
                      {c.action}
                    </p>
                    <details>
                      <summary>Detalhes técnicos</summary>
                      <pre>{c.detail || "Sem detalhes adicionais"}</pre>
                    </details>
                  </article>
                ))}
              </div>
              <div className="inline-actions">
                <button
                  onClick={() => {
                    void navigator.clipboard
                      .writeText(
                        JSON.stringify(
                          diagnostic?.checks?.map(
                            ({ detail, ...check }) => check,
                          ),
                          null,
                          2,
                        ),
                      )
                      .then(() =>
                        notify(
                          "Relatório copiado sem caminhos e detalhes técnicos",
                        ),
                      );
                  }}
                >
                  Copiar relatório
                </button>
                <a
                  href="/api/help/installation"
                  target="_blank"
                  rel="noreferrer"
                >
                  Abrir instruções de correção
                </a>
              </div>
              <button
                onClick={() =>
                  run(async () => setDiagnostic(await api("/diagnostics")))
                }
              >
                Verificação rápida
              </button>
              <h3>Comparar o mesmo trecho em CPU e GPU</h3>
              <p className="small muted">
                Modelo base já instalado, primeiros 20 s da faixa de fala
                escolhida, beam 5 e precisão float32 em ambos. Não baixa pesos.
                Falhas de CUDA são registradas; fallback não conta como
                inferência GPU.
              </p>
              <button
                disabled={
                  !project?.meta ||
                  busy ||
                  project.audio_settings?.speech_track == null
                }
                onClick={() =>
                  run(async () => {
                    await api(`/projects/${key}/benchmark`, {
                      model: "base",
                      speech_track: project!.audio_settings!.speech_track,
                    });
                    await refresh();
                  })
                }
              >
                Executar teste real CPU / GPU no projeto
              </button>
              {project?.benchmark && (
                <pre>{JSON.stringify(project.benchmark, null, 2)}</pre>
              )}
              <h3>Ollama</h3>
              <p className="small muted">
                {diagnostic?.ollama_runtime?.length
                  ? diagnostic.ollama_runtime
                      .map(
                        (model) =>
                          `${model.name}: ${(model.size_vram / 1024 ** 3).toFixed(2)} GiB de VRAM reportados na leitura`,
                      )
                      .join(" · ")
                  : "Nenhum modelo ativo na leitura do diagnóstico; distribuição CPU/GPU não observada. Use Verificação rápida durante a avaliação."}
              </p>
              <label>
                Execução contextual
                <select
                  value={ollamaDevice}
                  onChange={(e) => {
                    setOllamaDevice(e.target.value);
                    localStorage.setItem(
                      "leonida-ollama-device",
                      e.target.value,
                    );
                  }}
                >
                  <option value="auto">
                    Automático · Ollama decide a alocação
                  </option>
                  <option value="cpu">Somente CPU</option>
                </select>
              </label>
              <p className="small muted">
                Aplicado às próximas análises. O worker de transcrição termina
                antes do worker contextual. O aplicativo não instala drivers nem
                modifica configurações globais.
              </p>
              <h3>Diagnóstico detalhado</h3>
              <pre>{JSON.stringify(diagnostic?.tools, null, 2)}</pre>
            </section>
          </SettingsWorkspace>
        ) : (
          <>
            {project ? (
              <>
                <section className="source-summary">
                  {project.thumbnail ? (
                    <img
                      src={`/api/projects/${key}/assets/${project.thumbnail}`}
                      alt="Quadro do vídeo original"
                    />
                  ) : (
                    <span className="summary-placeholder">
                      <Film size={30} />
                    </span>
                  )}
                  <div>
                    <div className="eyebrow">
                      {project.source_kind === "youtube"
                        ? "YOUTUBE · VÍDEO PUBLICADO"
                        : "ARQUIVO LOCAL · ORIGINAL PRESERVADO"}
                    </div>
                    <h2>{project.name}</h2>
                    <p>
                      {project.meta
                        ? `${stamp(project.meta.duration)} · ${project.meta.width} × ${project.meta.height} · ${project.meta.audio.length} faixa(s)`
                        : project.status}
                    </p>
                    <small>
                      {project.analysis_config
                        ? `Intervalo analisado ${stamp(project.analysis_config.scope_start)} → ${stamp(project.analysis_config.scope_end)} · ${project.suggestions.some((c) => c.method === "ollama") ? (project.suggestions.some((c) => c.method === "signals") ? "Método misto: contexto e sinais" : "Avaliação contextual") : "Sinais de fala/áudio"} · ${project.transcription_config?.model ?? "sem transcrição"}`
                        : "Configure a análise para encontrar momentos no conteúdo real."}
                    </small>
                  </div>
                  <button
                    disabled={!project.meta || busy}
                    onClick={() => setPage("analysis")}
                  >
                    <SlidersHorizontal size={16} />
                    {project.suggestions.length
                      ? "Analisar novamente"
                      : "Preparar e analisar"}
                  </button>
                </section>
                {project.source_kind === "youtube" && (
                  <p className="youtube-audio-note">
                    O áudio disponível é o do vídeo publicado. Para usar faixas
                    separadas, importe a gravação original.
                  </p>
                )}
                <div className="gallery-title">
                  <div>
                    <div className="eyebrow">ESCOLHER → EDITAR → EXPORTAR</div>
                    <h2>
                      Seus cortes{" "}
                      <span>
                        {project.suggestions.length.toString().padStart(2, "0")}
                      </span>
                    </h2>
                  </div>
                  <span className="muted small">
                    Prioridade de revisão, não previsão de viralização.
                  </span>
                </div>
                <ContextStatus
                  key={key}
                  project={project}
                  busy={busy}
                  refresh={() => void refresh()}
                />
                <TitleTools
                  project={project}
                  ids={
                    selection.length
                      ? selection
                      : project.suggestions.map((c) => c.id)
                  }
                  refresh={() => void refresh()}
                />
                <EpisodeMap project={project} open={id=>setReviewing(id)}/>
                <div className="gallery-controls">
                  <div className="filter-tabs">
                    {[
                      ["all", "Todos"],
                      ["pending", "Pendentes"],
                      ["approved", "Aprovados"],
                      ["discarded", "Descartados"],
                    ].map(([value, name]) => (
                      <button
                        key={value}
                        className={filter === value ? "selected" : ""}
                        onClick={() => {
                          setFilter(value);
                          setGalleryPage(0);
                        }}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                  <label>
                    Ordenar
                    <select
                      value={sort}
                      onChange={(e) => {
                        setSort(e.target.value);
                        setGalleryPage(0);
                      }}
                    >
                      <option value="priority">Maior prioridade</option>
                      <option value="duration">Maior duração</option>
                      <option value="original">Ordem no original</option>
                    </select>
                  </label>
                </div>
                {selection.length > 0 && (
                  <div className="batch-actions">
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={
                          visible.length > 0 &&
                          visible.every((c) => selection.includes(c.id))
                        }
                        onChange={(e) =>
                          setSelection(
                            e.target.checked
                              ? [
                                  ...new Set([
                                    ...selection,
                                    ...visible.map((c) => c.id),
                                  ]),
                                ]
                              : selection.filter(
                                  (id) => !visible.some((c) => c.id === id),
                                ),
                          )
                        }
                      />{" "}
                      Selecionar página
                    </label>
                    <span>{selection.length} selecionado(s)</span>
                    <select
                      aria-label="Template para selecionados"
                      value={batchTemplate}
                      onChange={(e) => setBatchTemplate(e.target.value)}
                    >
                      {templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    <button
                      disabled={!selection.length || busy}
                      onClick={() => run(applyTemplate)}
                    >
                      Aplicar template
                    </button>
                    <button
                      className="primary"
                      disabled={!selection.length || busy}
                      onClick={() => setExportIds(selection)}
                    >
                      <Download size={15} /> Exportar lote
                    </button>
                  </div>
                )}
                {visible.length ? (
                  <div className="clip-gallery">
                    {visible.map((c) => (
                      <ClipCard
                        key={c.id}
                        project={project}
                        cut={c}
                        selected={selection.includes(c.id)}
                        playing={playing === c.id}
                        onPlay={() => {
                          setPlaying("");
                          setReviewing(c.id);
                        }}
                        onSelect={(yes) =>
                          setSelection(
                            yes
                              ? [...selection, c.id]
                              : selection.filter((id) => id !== c.id),
                          )
                        }
                        onEdit={() => editCut(c)}
                        onApprove={() =>
                          run(() =>
                            review(
                              c,
                              c.status === "approved" ? "pending" : "approved",
                            ),
                          )
                        }
                        onDiscard={() =>
                          run(() =>
                            review(
                              c,
                              c.status === "discarded"
                                ? "pending"
                                : "discarded",
                            ),
                          )
                        }
                        onExport={() => setExportIds([c.id])}
                        onFeedback={(value, note) =>
                          run(() => feedback(c, value, note))
                        }
                        onTitle={(title) =>
                          run(async () => {
                            await api(
                              `/projects/${key}/suggestions/${c.id}`,
                              {
                                title,
                                start: c.start,
                                end: c.end,
                                status: c.status,
                              },
                              "PATCH",
                            );
                            await refresh();
                          })
                        }
                        busy={busy}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="empty-gallery">
                    <Scissors size={35} />
                    <h3>
                      {project.suggestions.length
                        ? "Nenhum corte neste filtro."
                        : "Vamos encontrar os primeiros momentos."}
                    </h3>
                    <p>
                      Transcreva e analise um intervalo representativo. Nenhum
                      resultado é simulado.
                    </p>
                    <button
                      disabled={!project.meta || busy}
                      className="primary"
                      onClick={() => setPage("analysis")}
                    >
                      Configurar análise
                    </button>
                  </div>
                )}
                <div className="pagination">
                  <button
                    disabled={galleryPage === 0}
                    onClick={() => setGalleryPage(galleryPage - 1)}
                  >
                    <ChevronLeft size={15} /> Anterior
                  </button>
                  <span>
                    Página {galleryPage + 1} de {pages}
                  </span>
                  <button
                    disabled={galleryPage + 1 >= pages}
                    onClick={() => setGalleryPage(galleryPage + 1)}
                  >
                    Próxima <ChevronRight size={15} />
                  </button>
                </div>
              </>
            ) : (
              <section className="welcome panel">
                <Scissors size={50} />
                <h2>
                  Menos procura.
                  <br />
                  Mais bons momentos.
                </h2>
                <p>
                  Traga uma gravação ou um link. Revise os cortes e monte seu
                  vertical.
                </p>
                <button className="primary" onClick={() => setPage("new")}>
                  Importar o primeiro vídeo
                </button>
              </section>
            )}
          </>
        )}
        {page !== "settings" && currentJobs.length > 0 && (
          <details className="job-history">
            <summary>Tarefas do projeto ({currentJobs.length})</summary>
            {currentJobs.map((j) => (
              <div key={j.id}>
                <section>
                  <strong>{j.stage}</strong>
                  {j.error && (
                    <details>
                      <summary>
                        Não foi possível concluir esta etapa. Ver detalhes
                        técnicos
                      </summary>
                      <pre>{j.error}</pre>
                    </details>
                  )}
                </section>
                {["error", "cancelled", "interrupted"].includes(j.status) && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await api(`/jobs/${j.id}/resume`, {});
                        await refresh();
                      })
                    }
                  >
                    {j.kind === "youtube-download"
                      ? "Retomar download / verificar cache"
                      : "Reprocessar etapa"}
                  </button>
                )}
              </div>
            ))}
          </details>
        )}
        <footer>
          LEONIDA CLIP STUDIO <span>Local · versão 0.8</span>
          <span>Importar. Analisar. Escolher. Editar. Exportar.</span>
        </footer>
      </main>
      {exportModal()}
    </div>
  );
}

function ClipCard({
  project,
  cut,
  selected,
  playing,
  onPlay,
  onSelect,
  onEdit,
  onApprove,
  onDiscard,
  onExport,
  onFeedback,
  onTitle,
  busy,
}: {
  project: Project;
  cut: Cut;
  selected: boolean;
  playing: boolean;
  onPlay: () => void;
  onSelect: (yes: boolean) => void;
  onEdit: () => void;
  onApprove: () => void;
  onDiscard: () => void;
  onExport: () => void;
  onFeedback: (value: string, note?: string) => void;
  onTitle: (title: string) => void;
  busy: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null),
    extraVideo = useRef<HTMLVideoElement>(null),
    elementMedia = useRef<Record<string, HTMLVideoElement | HTMLImageElement>>(
      {},
    ),
    [at, setAt] = useState(cut.start);
  const storedEdit =
    cut.edit ??
    ({
      version: 0,
      source_audio: { volume: 1, muted: false },
      music: null,
      extra_video: null,
      elements: [],
      tracks: [{ id: "extra1", name: "Adicionais", visible: true }],
      layout: defaultLayout,
      captions: [],
      caption_style: {
        font: "Arial",
        size: 54,
        color: "#FFFFFF",
        highlight: "#39D7E8",
        outline: 3,
        outline_color: "#10131A",
        background: false,
        background_opacity: 1,
        x: 0.5,
        y: 0.82,
        width: 0.8,
        lines: 2,
        margin: 0.05,
        karaoke: true,
      },
      title_layer: {
        enabled: false,
        text: cut.title,
        start: cut.start,
        end: cut.start + 3,
        x: 0.5,
        y: 0.12,
        width: 0.85,
        size: 62,
        color: "#FFFFFF",
        background: true,
      },
    } as Edit);
  const edit: Edit = {
    ...storedEdit,
    source_audio: storedEdit.source_audio ?? { volume: 1, muted: false },
    music: storedEdit.music ?? null,
    extra_video: storedEdit.extra_video ?? null,
    elements: storedEdit.elements ?? [],
    tracks: storedEdit.tracks ?? [
      { id: "extra1", name: "Adicionais", visible: true },
    ],
  };
  return (
    <article className={`gallery-card ${selected ? "selected" : ""}`}>
      <div className="card-preview">
        <Composition
          project={{
            ...project,
            thumbnail: cut.thumbnail ?? project.thumbnail,
          }}
          edit={edit}
          at={at}
          video={playing ? video.current : null}
          extraVideo={playing ? extraVideo.current : null}
          elementMedia={elementMedia.current}
          cutStart={cut.start}
        />
        {playing && (
          <PreviewMixer
            project={project}
            edit={edit}
            cutStart={cut.start}
            at={at}
            playing={playing}
            source={video.current}
            extraRef={extraVideo}
            elementMedia={elementMedia}
          />
        )}
        <label className="card-select">
          <input
            aria-label={`Selecionar corte ${cut.title}`}
            type="checkbox"
            checked={selected}
            onChange={(e) => onSelect(e.target.checked)}
          />
        </label>
        <span className="card-duration">
          {(cut.end - cut.start).toFixed(1)} s
        </span>
        <button
          className="card-play"
          aria-label={`Reproduzir corte ${cut.title}`}
          disabled={!project.preview}
          onClick={onPlay}
        >
          <Play size={21} />
          {playing ? "Parar" : "Prévia"}
        </button>
        {playing && (
          <video
            ref={video}
            src={`/api/projects/${project.id}/files/${project.preview}`}
            className="source-audio"
            autoPlay
            onLoadedMetadata={() => {
              if (video.current) video.current.currentTime = cut.start;
            }}
            onTimeUpdate={(e) => {
              setAt(e.currentTarget.currentTime);
              if (e.currentTarget.currentTime >= cut.end) onPlay();
            }}
          />
        )}
      </div>
      <div className="card-content">
        <div className="card-method">
          <span>
            {cut.method === "ollama"
              ? "CONTEXTO LOCAL"
              : cut.method === 'direct' ? 'EDIÇÃO DIRETA'
              : cut.method === 'assistant' ? 'PROPOSTA DO ASSISTENTE'
              : "SINAIS DE FALA / ÁUDIO"}
          </span>
          {!['direct','assistant'].includes(cut.method) && <span className="priority" title={cut.criteria}>
            {cut.score.toFixed(0)}
            <small>/100</small>
          </span>}
        </div>
        <input
          aria-label={`Título ${cut.id}`}
          defaultValue={cut.title}
          key={cut.title}
          maxLength={160}
          disabled={busy}
          onBlur={(e) => {
            if (e.target.value !== cut.title) onTitle(e.target.value);
          }}
        />
        {cut.suggested_title && (
          <details className="small">
            <summary>Título sugerido por {cut.title_generation?.model}</summary>
            <p>{cut.suggested_title}</p>
            <button
              disabled={busy}
              onClick={() => onTitle(cut.suggested_title!)}
            >
              Usar título sugerido
            </button>
          </details>
        )}
        {["failed", "needs_review"].includes(
          cut.title_generation?.status ?? "",
        ) && (
          <p className="small warning">
            {cut.title_generation?.status === "needs_review"
              ? "Título precisa de revisão"
              : "Título não gerado"}
            : {cut.title_generation?.error}. Edição/exportação preservadas.
          </p>
        )}
        <TitleTools project={project} ids={[cut.id]} refresh={() => {}} />
        <div className="card-original mono">
          Original {stamp(cut.start)} → {stamp(cut.end)}
        </div>
        <details className="card-details">
          <summary>Por que este corte?</summary>
          <p>{cut.rationale}</p>
          <p>{cut.criteria}</p>
          <blockquote>{cut.excerpt}</blockquote>
        </details>
        <span className={`review-status ${cut.status}`}>
          {cut.status === "approved"
            ? "✓ Aprovado"
            : cut.status === "discarded"
              ? "× Descartado"
              : "◷ Pendente de revisão"}
        </span>
        <div className="card-actions">
          <button onClick={onEdit} disabled={!project.preview}>
            Editar
          </button>
          <button disabled={busy} onClick={onApprove}>
            <Check size={14} />
            {cut.status === "approved" ? "Desaprovar" : "Aprovar"}
          </button>
          <button disabled={busy} onClick={onExport}>
            <Download size={14} /> Exportar
          </button>
          <details className="card-menu">
            <summary aria-label="Mais ações do corte">⋯</summary>
            <div>
              {" "}
              <div className="feedback-actions">
                {[
                  ["useful", ThumbsUp, "Aproveitável"],
                  ["adjust", SlidersHorizontal, "Precisa de ajuste"],
                  ["uninteresting", ThumbsDown, "Sem interesse"],
                ].map(([value, Icon, label]) => {
                  const I = Icon as typeof ThumbsUp;
                  return (
                    <button
                      key={String(value)}
                      className={cut.feedback?.value === value ? "active" : ""}
                      title={String(label)}
                      aria-label={String(label)}
                      disabled={busy}
                      onClick={() => onFeedback(String(value))}
                    >
                      <I size={14} />
                    </button>
                  );
                })}
                <details>
                  <summary>Observação</summary>
                  <textarea
                    aria-label="Observação editorial"
                    defaultValue={cut.feedback?.note ?? ""}
                    onBlur={(e) =>
                      onFeedback(cut.feedback?.value ?? "none", e.target.value)
                    }
                  />
                </details>
              </div>
              <button
                disabled={busy}
                className="discard-action"
                onClick={onDiscard}
              >
                {cut.status === "discarded" ? "Restaurar" : "Descartar"}
              </button>
            </div>
          </details>
        </div>
      </div>
    </article>
  );
}
