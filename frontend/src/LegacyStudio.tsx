import React, { useEffect, useRef, useState } from "react";
import {
  Scissors,
  Plus,
  Film,
  Captions,
  Download,
  Settings2,
  Play,
  Check,
  X,
  RotateCcw,
  AudioLines,
  ChevronRight,
  FolderOpen,
  LoaderCircle,
} from "lucide-react";
import "./styles.css";

type Segment = {
  id: number;
  start: number;
  end: number;
  text: string;
  edited?: boolean;
};
type Cut = {
  id: string;
  title: string;
  start: number;
  end: number;
  rationale: string;
  excerpt: string;
  method: string;
  score: number;
  criteria: string;
  status: string;
};
type Track = {
  index: number;
  codec: string;
  channels: number;
  tags: Record<string, string>;
};
type AnalysisConfig = {
  profile: string;
  minimum: number;
  target: number;
  maximum: number;
  count: number;
  instruction: string;
  scope_start: number;
  scope_end: number;
  ollama_address: string;
  ollama_model: string;
};
type Project = {
  id: string;
  name: string;
  status: string;
  workspace: string;
  meta?: {
    duration: number;
    width: number;
    height: number;
    fps: number;
    audio: Track[];
  };
  preview?: string;
  preview_track?: number | null;
  sample?: string;
  sample_track?: number;
  segments: Segment[];
  suggestions: Cut[];
  analysis_note?: string;
  transcription_note?: string;
  audio_settings?: {
    speech_track: number | null;
    output_track: number | null;
    aux_tracks: number[];
  };
  analysis_config?: AnalysisConfig;
  transcription_config?: {
    scope_start: number;
    scope_end: number;
    model: string;
    device: string;
    speech_track: number;
  };
  exports: { job_id: string; files: string[] }[];
};
type Job = {
  id: string;
  project_id: string;
  kind: string;
  status: string;
  stage: string;
  progress: number | null;
  error?: string;
};
type Summary = Pick<Project, "id" | "name" | "status" | "meta">;
const time = (s: number) =>
  `${Math.floor(s / 3600)
    .toString()
    .padStart(2, "0")}:${Math.floor((s / 60) % 60)
    .toString()
    .padStart(2, "0")}:${(s % 60).toFixed(1).padStart(4, "0")}`;
const trackName = (t: Track) =>
  `Faixa ${t.index} · ${t.tags.title || t.tags.handler_name || "sem identificação"} · ${t.channels}ch · ${t.codec}${t.tags.language ? " · " + t.tags.language : ""}`;
async function api<T>(
  url: string,
  body?: unknown,
  method = "POST",
): Promise<T> {
  const res = await fetch(
    "/api" + url,
    body === undefined
      ? {}
      : {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : JSON.stringify(data.detail),
    );
  }
  return res.json();
}

function App({ projectId }: { projectId?: string }) {
  const [projects, setProjects] = useState<Summary[]>([]),
    [project, setProject] = useState<Project | null>(null),
    [key, setKey] = useState(
      projectId ?? localStorage.getItem("leonida-project") ?? "",
    );
  const [jobs, setJobs] = useState<Job[]>([]),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [tab, setTab] = useState("studio");
  const [upload, setUpload] = useState<number | null>(null),
    [filter, setFilter] = useState("all"),
    [selected, setSelected] = useState("");
  const [speech, setSpeech] = useState<number | null>(null),
    [output, setOutput] = useState<number | null>(null),
    [aux, setAux] = useState<number[]>([]);
  const [scopeStart, setScopeStart] = useState(0),
    [scopeEnd, setScopeEnd] = useState(0),
    [model, setModel] = useState("base"),
    [device, setDevice] = useState("cpu"),
    [download, setDownload] = useState(false);
  const [minimum, setMinimum] = useState(30),
    [target, setTarget] = useState(60),
    [maximum, setMaximum] = useState(90),
    [count, setCount] = useState(5),
    [profile, setProfile] = useState("Gameplay");
  const [instruction, setInstruction] = useState(
    "Priorize reações engraçadas, conversas interessantes e momentos de tensão. Evite lobby e espera.",
  );
  const [ollamaAddress, setOllamaAddress] = useState("http://127.0.0.1:11434"),
    [ollamaModel, setOllamaModel] = useState(""),
    [models, setModels] = useState<string[]>([]),
    [ollamaStatus, setOllamaStatus] = useState("Verificando Ollama…");
  const [mode, setMode] = useState("horizontal"),
    [cropX, setCropX] = useState(0.5),
    [burn, setBurn] = useState(false),
    [exportIds, setExportIds] = useState<string[]>([]),
    [exportPreview, setExportPreview] = useState(false);
  const [diagnostics, setDiagnostics] = useState<{
    model_dir: string;
    free_gb: number;
    data_dir: string;
    recommendation: string;
    hardware?: { cuda_validated: boolean };
  } | null>(null);
  const video = useRef<HTMLVideoElement>(null),
    stopAt = useRef<number | null>(null),
    input = useRef<HTMLInputElement>(null),
    xhr = useRef<XMLHttpRequest | null>(null);
  const [playhead, setPlayhead] = useState(0);
  const cut = project?.suggestions.find((s) => s.id === selected);
  const active = jobs.find(
    (j) => j.project_id === key && ["queued", "running"].includes(j.status),
  );
  const busy = !!active || upload !== null;
  const projectJobs = jobs.filter((j) => j.project_id === key);
  const seen = useRef("");
  async function refresh() {
    const [p, j] = await Promise.all([
      api<Summary[]>("/projects"),
      api<Job[]>("/jobs"),
    ]);
    setProjects(p);
    setJobs(j);
  }
  async function loadProject(id: string) {
    const p = await api<Project>("/projects/" + id);
    setProject(p);
    if (seen.current !== id && p.meta) {
      const a = p.analysis_config,
        t = p.transcription_config;
      setScopeStart(a?.scope_start ?? t?.scope_start ?? 0);
      setScopeEnd(a?.scope_end ?? t?.scope_end ?? p.meta.duration);
      setSpeech(
        p.audio_settings
          ? p.audio_settings.speech_track
          : (t?.speech_track ?? null),
      );
      setOutput(
        p.audio_settings
          ? p.audio_settings.output_track
          : (p.meta.audio[0]?.index ?? null),
      );
      setAux(p.audio_settings?.aux_tracks ?? []);
      setSelected("");
      setExportIds([]);
      setModel(t?.model ?? "base");
      setDevice(t?.device ?? "cpu");
      setMinimum(a?.minimum ?? 30);
      setTarget(a?.target ?? 60);
      setMaximum(a?.maximum ?? 90);
      setCount(a?.count ?? 5);
      if (a) {
        setProfile(a.profile);
        setInstruction(a.instruction);
        setOllamaAddress(a.ollama_address);
        setOllamaModel(a.ollama_model);
      }
      seen.current = id;
    }
  }
  function run(fn: () => Promise<unknown>) {
    return fn()
      .then(() => true)
      .catch((e) => {
        setError(e.message);
        return false;
      });
  }
  useEffect(() => {
    run(async () => {
      await refresh();
      setDiagnostics(await api("/diagnostics"));
      await detectOllama();
    });
  }, []);
  useEffect(() => {
    if (key) {
      localStorage.setItem("leonida-project", key);
      run(() => loadProject(key));
    }
  }, [key]);
  useEffect(() => {
    let stopped = false;
    const timer = setInterval(() => {
      if (!stopped)
        run(async () => {
          await refresh();
          if (key) await loadProject(key);
        });
    }, 1800);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [key]);
  useEffect(() => {
    if (!key || seen.current !== key || busy) return;
    const timer = setTimeout(() => {
      void api(
        `/projects/${key}/settings`,
        { speech_track: speech, output_track: output, aux_tracks: aux },
        "PATCH",
      ).catch((e) => setError(e.message));
    }, 600);
    return () => clearTimeout(timer);
  }, [speech, output, aux, key, busy]);
  async function detectOllama() {
    const result = await api<{ available: boolean; models: string[] }>(
      "/ollama?address=" + encodeURIComponent(ollamaAddress),
    );
    setModels(result.models);
    setOllamaStatus(
      result.available
        ? "Ollama local conectado"
        : "Ollama indisponível · seleção básica disponível",
    );
  }
  async function enqueue(kind: string, config: unknown) {
    if (!project) return;
    setError("");
    await api(`/projects/${key}/${kind}`, config);
    await refresh();
    setNotice("Tarefa adicionada à fila local.");
  }
  function importFile(file: File) {
    setError("");
    setUpload(0);
    const request = new XMLHttpRequest();
    xhr.current = request;
    request.open(
      "POST",
      "/api/import?filename=" + encodeURIComponent(file.name),
    );
    request.setRequestHeader("Content-Type", "application/octet-stream");
    request.upload.onprogress = (e) => {
      if (e.lengthComputable) setUpload(Math.round((e.loaded / e.total) * 100));
    };
    request.onload = () => {
      setUpload(null);
      if (request.status >= 200 && request.status < 300) {
        const result = JSON.parse(request.responseText);
        setKey(result.project_id);
        setTab("studio");
        run(refresh);
      } else {
        setError(
          JSON.parse(request.responseText).detail || "Falha na importação.",
        );
      }
    };
    request.onerror = () => {
      setUpload(null);
      setError("Conexão interrompida durante a importação. Importe novamente.");
    };
    request.onabort = () => {
      setUpload(null);
      setNotice("Importação cancelada.");
    };
    request.send(file);
  }
  function seek(value: number) {
    if (video.current) {
      video.current.currentTime = value;
      setPlayhead(value);
    }
    stopAt.current = null;
  }
  function playCut(c: Cut) {
    if (video.current) {
      video.current.currentTime = c.start;
      stopAt.current = c.end;
      void video.current.play().catch((e) => setError(e.message));
    }
  }
  async function saveCut(edit: Cut) {
    setError("");
    await api(
      `/projects/${key}/suggestions/${edit.id}`,
      {
        title: edit.title,
        start: edit.start,
        end: edit.end,
        status: edit.status,
      },
      "PATCH",
    );
    await loadProject(key);
  }
  const tracks = project?.meta?.audio || [];
  const filtered =
    project?.suggestions.filter(
      (c) => filter === "all" || c.status === filter,
    ) || [];
  const approved =
    project?.suggestions.filter((c) => c.status === "approved") || [];
  function trackSelect(
    value: number | null,
    onChange: (v: number | null) => void,
    none: string,
  ) {
    return (
      <select
        disabled={busy}
        value={value ?? ""}
        onChange={(e) =>
          onChange(e.target.value === "" ? null : Number(e.target.value))
        }
      >
        <option value="">{none}</option>
        {tracks.map((t) => (
          <option key={t.index} value={t.index}>
            {trackName(t)}
          </option>
        ))}
      </select>
    );
  }
  return (
    <div className="app">
      <aside className="sidebar">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setTab("studio");
          }}
        >
          <span className="brand-mark">
            <Scissors size={23} />
          </span>
          <span>
            Leonida<span>Clip Studio</span>
          </span>
        </a>
        <div className="workspace-label">
          ESPAÇO LOCAL <span>01</span>
        </div>
        <nav>
          {[
            ["studio", Film, "Estúdio"],
            ["transcript", Captions, "Transcrição"],
            ["exports", Download, "Exportações"],
            ["settings", Settings2, "Configuração"],
          ].map(([id, Icon, label]) => {
            const I = Icon as typeof Film;
            return (
              <button
                key={String(id)}
                className={tab === id ? "nav active" : "nav"}
                onClick={() => setTab(String(id))}
              >
                <I size={18} />
                {String(label)}
                {tab === id && <ChevronRight size={14} />}
              </button>
            );
          })}
        </nav>
        <div className="project-heading">
          PROJETOS{" "}
          <button
            title="Importar novo vídeo"
            aria-label="Importar novo vídeo"
            onClick={() => input.current?.click()}
            disabled={busy}
          >
            <Plus size={16} />
          </button>
        </div>
        <div className="project-list">
          {projects.map((p) => (
            <button
              key={p.id}
              className={p.id === key ? "project-link current" : "project-link"}
              onClick={() => setKey(p.id)}
            >
              <Film size={15} />
              <span>
                {p.name}
                <small>
                  {p.meta
                    ? time(p.meta.duration)
                    : p.status === "upload_interrupted"
                      ? "Importação interrompida"
                      : "Preparando mídia"}
                </small>
              </span>
            </button>
          ))}
          {!projects.length && (
            <p className="muted small">
              Seu primeiro projeto começa com um vídeo.
            </p>
          )}
        </div>
        <div className="local-badge">
          <span className="dot" /> Tudo neste computador
          <small>Vídeos e transcrições ficam locais.</small>
        </div>
      </aside>
      <main>
        <header>
          <div>
            <div className="eyebrow">
              CÓDIGO LEONIDA <span>/</span> ESTÚDIO DE CORTES
            </div>
            <h1>
              {tab === "studio"
                ? "Encontre o próximo bom momento."
                : tab === "transcript"
                  ? "A conversa, na linha do tempo."
                  : tab === "exports"
                    ? "Cortes prontos para sair."
                    : "Seu estúdio, seu computador."}
            </h1>
          </div>
          <button
            className="primary"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            <Plus size={17} /> Importar vídeo
          </button>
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
        </header>
        {error && (
          <div className="alert error" role="alert">
            {error}
            <button aria-label="Fechar erro" onClick={() => setError("")}>
              <X size={16} />
            </button>
          </div>
        )}
        {notice && (
          <div className="notice" role="status">
            {notice}
            <button aria-label="Fechar aviso" onClick={() => setNotice("")}>
              <X size={14} />
            </button>
          </div>
        )}
        {(upload !== null || active) && (
          <div className="task-bar" role="status">
            <LoaderCircle className="spin" size={18} />
            <div>
              <strong>
                {upload !== null ? "Importando vídeo" : active?.stage}
              </strong>
              {upload !== null ? (
                <progress value={upload} max={100} />
              ) : (
                active?.progress !== null && (
                  <progress value={active?.progress ?? 0} max={100} />
                )
              )}
            </div>
            <span>
              {upload !== null
                ? upload + "%"
                : active?.progress !== null
                  ? active?.progress + "%"
                  : "Em processamento"}
            </span>
            <button
              onClick={() =>
                upload !== null
                  ? xhr.current?.abort()
                  : run(async () => {
                      await api(`/jobs/${active!.id}/cancel`, {});
                      await refresh();
                    })
              }
            >
              Cancelar
            </button>
          </div>
        )}
        {tab === "settings" ? (
          <section className="settings-page panel">
            <div className="section-title">
              <Settings2 size={19} />
              <h2>Processamento local</h2>
            </div>
            <p>{diagnostics?.recommendation}</p>
            <dl>
              <dt>Dados e projetos</dt>
              <dd>{diagnostics?.data_dir}</dd>
              <dt>Modelos de transcrição</dt>
              <dd>{diagnostics?.model_dir}</dd>
              <dt>Espaço livre</dt>
              <dd>{diagnostics?.free_gb} GB</dd>
            </dl>
            <label>
              Endereço do Ollama (somente loopback)
              <input
                value={ollamaAddress}
                onChange={(e) => setOllamaAddress(e.target.value)}
              />
            </label>
            <button onClick={() => run(detectOllama)}>
              Detectar modelos locais
            </button>
            <p className="muted">
              {ollamaStatus}. Nenhum modelo Ollama é baixado automaticamente. A
              inferência contextual usa CPU para limitar a disputa por VRAM.
            </p>
            <p>
              Encerre com Ctrl+C na janela do aplicativo. Apenas subprocessos
              iniciados por este aplicativo são encerrados.
            </p>
          </section>
        ) : !project ? (
          <section className="welcome panel">
            <div className="welcome-icon">
              <Scissors size={44} />
            </div>
            <div className="eyebrow">DO VÍDEO LONGO AO CORTE CERTO</div>
            <h2>
              Os bons momentos já estão lá.
              <br />
              Vamos encontrá-los.
            </h2>
            <p>
              Importe uma gravação, escolha a faixa de fala e transforme
              <br />o primeiro passe em uma lista para revisar.
            </p>
            <button
              className="primary"
              onClick={() => input.current?.click()}
              disabled={busy}
            >
              <FolderOpen size={18} /> Escolher vídeo local
            </button>
            <small>
              MP4, MKV ou MOV · original preservado · sem upload externo
            </small>
            <div className="steps">
              <span>
                01 <b>Importe</b>
              </span>
              <ChevronRight />
              <span>
                02 <b>Analise</b>
              </span>
              <ChevronRight />
              <span>
                03 <b>Revise e exporte</b>
              </span>
            </div>
          </section>
        ) : (
          <>
            <div className="project-top">
              <span className="file-icon">
                <Film size={19} />
              </span>
              <div>
                <h2>{project.name}</h2>
                <p>
                  {project.meta
                    ? `${project.meta.width} × ${project.meta.height} · ${project.meta.fps?.toFixed(2) ?? 'indeterminado'} fps · ${time(project.meta.duration)} · ${tracks.length} faixa(s) de áudio`
                    : "Inspeção e preparação da prévia local"}
                </p>
              </div>
              <span className="tag">PROJETO LOCAL</span>
            </div>
            {tab === "transcript" ? (
              <section className="panel">
                <div className="section-title">
                  <Captions size={19} />
                  <h2>Transcrição em português</h2>
                  <span className="tag">
                    {project.segments.length} segmentos
                  </span>
                  <a
                    className="button"
                    href={`/api/projects/${key}/transcript.srt`}
                  >
                    Baixar SRT completo
                  </a>
                </div>
                <p className="muted">
                  Clique no tempo para abrir o trecho no estúdio. Edite o texto
                  e saia do campo para salvar a legenda.
                </p>
                {project.segments.length === 0 && (
                  <p>
                    A transcrição aparecerá aqui após o processamento real da
                    faixa de fala.
                  </p>
                )}
                {project.segments.map((s) => (
                  <div className="transcript-row" key={s.id}>
                    <button
                      onClick={() => {
                        setTab("studio");
                        setTimeout(() => seek(s.start), 150);
                      }}
                    >
                      {time(s.start)}
                    </button>
                    <textarea
                      aria-label={`Legenda ${s.id}`}
                      key={`${s.id}-${s.text}`}
                      defaultValue={s.text}
                      disabled={busy}
                      onBlur={(e) => {
                        if (e.target.value !== s.text)
                          run(async () => {
                            await api(
                              `/projects/${key}/segments/${s.id}`,
                              { text: e.target.value },
                              "PATCH",
                            );
                            await loadProject(key);
                          });
                      }}
                    />
                  </div>
                ))}
              </section>
            ) : tab === "exports" ? (
              <section className="panel">
                <div className="section-title">
                  <Download size={20} />
                  <h2>Arquivos exportados</h2>
                </div>
                {!project.exports.length && (
                  <p className="muted">
                    Aprove e selecione cortes no estúdio para exportar.
                  </p>
                )}
                {project.exports.map((e, i) => (
                  <div className="export-result" key={e.job_id}>
                    <h3>Exportação {i + 1}</h3>
                    <div className="download-list">
                      {e.files.map((f) => (
                        <a
                          key={f}
                          href={`/api/projects/${key}/exports/${e.job_id}/${encodeURIComponent(f)}`}
                        >
                          <Download size={14} />
                          {f}
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
                <p className="muted">
                  CSV contém intervalos para consulta. Não foi validado como
                  formato de importação no Premiere.
                </p>
              </section>
            ) : (
              <div className="studio-grid">
                <div className="main-column">
                  <section className="player-panel panel">
                    <div className="section-title">
                      <span className="eyebrow">PRÉVIA DO PROJETO</span>
                      <span className="muted small">
                        {project.preview_track === null
                          ? "Sem áudio"
                          : `Áudio: faixa ${project.preview_track ?? "—"}`}
                      </span>
                      <button
                        className="small"
                        onClick={() => setExportPreview(!exportPreview)}
                      >
                        {exportPreview
                          ? "Ver original"
                          : "Prévia de composição"}
                      </button>
                    </div>
                    <div
                      className={`video-stage ${exportPreview && mode !== "horizontal" ? "vertical-stage" : ""} ${exportPreview && mode === "vertical-crop" ? "crop-stage" : ""}`}
                    >
                      {project.preview ? (
                        <video
                          ref={video}
                          controls
                          src={`/api/projects/${key}/files/${project.preview}`}
                          style={
                            exportPreview && mode === "vertical-crop"
                              ? { objectPosition: `${cropX * 100}% center` }
                              : {}
                          }
                          onError={() =>
                            setError(
                              "Não foi possível reproduzir a prévia. Aguarde a tarefa ou gere a prévia novamente.",
                            )
                          }
                          onTimeUpdate={(e) => {
                            setPlayhead(e.currentTarget.currentTime);
                            if (
                              stopAt.current !== null &&
                              e.currentTarget.currentTime >= stopAt.current
                            ) {
                              e.currentTarget.pause();
                              stopAt.current = null;
                            }
                          }}
                        />
                      ) : (
                        <div className="video-placeholder">
                          <Film size={40} />
                          <p>A prévia será preparada pelo FFmpeg.</p>
                          <small>A importação original está preservada.</small>
                        </div>
                      )}
                    </div>
                    <div className="player-bottom">
                      <span className="mono">
                        {time(playhead)}{" "}
                        <span>/ {time(project.meta?.duration || 0)}</span>
                      </span>
                      <span className="tag">
                        {cut ? "INTERVALO EM REVISÃO" : "VÍDEO COMPLETO"}
                      </span>
                    </div>
                  </section>
                  {cut ? (
                    <CutEditor
                      key={cut.id + "-" + key}
                      cut={cut}
                      busy={busy}
                      duration={project.meta?.duration || 0}
                      playhead={playhead}
                      onPlay={() => playCut(cut)}
                      onSeek={seek}
                      onSave={(c) => run(() => saveCut(c))}
                    />
                  ) : (
                    <section className="panel review-empty">
                      <Scissors size={20} />
                      <span>
                        Selecione uma sugestão para revisar os pontos de entrada
                        e saída.
                      </span>
                    </section>
                  )}
                  <section className="panel">
                    <div className="section-title">
                      <AudioLines size={19} />
                      <h2>Faixas de áudio</h2>
                      <span className="tag">ESCOLHA PELO CONTEÚDO</span>
                    </div>
                    <p className="muted small">
                      Ouça as faixas antes de atribuir funções. O número da
                      faixa não identifica microfone, jogo ou Discord.
                    </p>
                    <div className="two-col">
                      <label>
                        Fala para transcrição
                        {trackSelect(
                          speech,
                          setSpeech,
                          "Selecione a faixa de fala",
                        )}
                      </label>
                      <label>
                        Única faixa da exportação
                        {trackSelect(output, setOutput, "Sem áudio na saída")}
                      </label>
                    </div>
                    <div className="inline-actions">
                      <button
                        disabled={busy || speech === null}
                        onClick={() =>
                          run(() =>
                            enqueue("media/sample", {
                              track: speech,
                              start: scopeStart,
                            }),
                          )
                        }
                      >
                        <Play size={14} /> Amostra de 20 s da fala
                      </button>
                      <button
                        disabled={busy || !project.meta}
                        onClick={() =>
                          run(() => enqueue("media/preview", { track: output }))
                        }
                      >
                        Gerar prévia com áudio de saída
                      </button>
                    </div>
                    {project.sample && (
                      <div className="audio-sample">
                        <span className="small">
                          Amostra · faixa {project.sample_track}
                        </span>
                        <audio
                          controls
                          src={`/api/projects/${key}/files/${project.sample}`}
                        />
                      </div>
                    )}
                    <fieldset>
                      <legend>Faixas auxiliares para energia (opcional)</legend>
                      {tracks.length ? (
                        tracks.map((t) => (
                          <label className="check" key={t.index}>
                            <input
                              type="checkbox"
                              checked={aux.includes(t.index)}
                              onChange={(e) =>
                                setAux(
                                  e.target.checked
                                    ? [...aux, t.index]
                                    : aux.filter((n) => n !== t.index),
                                )
                              }
                            />
                            {trackName(t)}
                          </label>
                        ))
                      ) : (
                        <p className="muted small">
                          Vídeo sem áudio: transcrição indisponível. Nenhuma
                          fala será simulada.
                        </p>
                      )}
                    </fieldset>
                    <p className="muted small">
                      As faixas auxiliares geram sinais separados. Não são
                      somadas ao áudio exportado.
                    </p>
                  </section>
                  <section className="panel">
                    <div className="section-title">
                      <Captions size={19} />
                      <h2>Transcrever e analisar</h2>
                      <span className="number-badge">01</span>
                    </div>
                    <div className="two-col">
                      <label>
                        Processar a partir de (s)
                        <input
                          type="number"
                          min={0}
                          step="0.1"
                          value={scopeStart}
                          onChange={(e) => setScopeStart(+e.target.value)}
                        />
                      </label>
                      <label>
                        Até (s)
                        <input
                          type="number"
                          step="0.1"
                          value={scopeEnd}
                          onChange={(e) => setScopeEnd(+e.target.value)}
                        />
                      </label>
                    </div>
                    <div className="two-col">
                      <label>
                        Modelo multilíngue
                        <select
                          value={model}
                          onChange={(e) => setModel(e.target.value)}
                        >
                          {["tiny", "base", "small", "medium", "large-v3"].map(
                            (m) => (
                              <option key={m}>{m}</option>
                            ),
                          )}
                        </select>
                      </label>
                      <label>
                        Dispositivo
                        <select
                          value={device}
                          onChange={(e) => setDevice(e.target.value)}
                        >
                          <option value="auto">
                            Automático · usa GPU após validação real
                          </option>
                          <option value="cpu">CPU · int8</option>
                          <option
                            value="cuda"
                            disabled={!diagnostics?.hardware?.cuda_validated}
                          >
                            GPU NVIDIA ·{" "}
                            {diagnostics?.hardware?.cuda_validated
                              ? "inferência validada"
                              : "aguarda teste em Configurações"}
                          </option>
                        </select>
                      </label>
                    </div>
                    <div className="download-notice">
                      <strong>Primeiro uso do modelo</strong>
                      <p>
                        Whisper será baixado do Hugging Face para{" "}
                        <code>{diagnostics?.model_dir || "data/models"}</code>.
                        Tamanhos aproximados: tiny 75 MB, base 145 MB, small 485
                        MB, medium 1,5 GB, large-v3 3 GB. Depois funciona com
                        cache local.
                      </p>
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={download}
                          onChange={(e) => setDownload(e.target.checked)}
                        />{" "}
                        Autorizo o download do modelo selecionado, se
                        necessário.
                      </label>
                    </div>
                    <button
                      className="primary"
                      disabled={busy || speech === null || !project.meta}
                      onClick={() =>
                        run(() =>
                          enqueue("transcribe", {
                            speech_track: speech,
                            model,
                            device,
                            allow_download: download,
                            scope_start: scopeStart,
                            scope_end: scopeEnd,
                          }),
                        )
                      }
                    >
                      <Captions size={16} /> Transcrever faixa de fala
                    </button>
                    {project.transcription_note && (
                      <p className="muted small">
                        {project.transcription_note}
                      </p>
                    )}
                    <p className="muted small">
                      {project.segments.length} segmentos salvos. Tempos
                      permanecem na linha do tempo original.
                    </p>
                    <hr />
                    <div className="section-title">
                      <Scissors size={19} />
                      <h2>Critérios de seleção</h2>
                      <span className="number-badge">02</span>
                    </div>
                    <div className="two-col">
                      <label>
                        Perfil
                        <select
                          value={profile}
                          onChange={(e) => setProfile(e.target.value)}
                        >
                          {["Gameplay", "Comentário", "Geral"].map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Até quantos cortes
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={count}
                          onChange={(e) => setCount(+e.target.value)}
                        />
                      </label>
                    </div>
                    <div className="three-col">
                      {[
                        ["Mínimo (s)", minimum, setMinimum],
                        ["Alvo (s)", target, setTarget],
                        ["Máximo (s)", maximum, setMaximum],
                      ].map(([label, value, setter]) => (
                        <label key={String(label)}>
                          {String(label)}
                          <input
                            type="number"
                            min={2}
                            max={600}
                            value={Number(value)}
                            onChange={(e) =>
                              (setter as (n: number) => void)(+e.target.value)
                            }
                          />
                        </label>
                      ))}
                    </div>
                    <label>
                      O que vale um corte?
                      <textarea
                        value={instruction}
                        onChange={(e) => setInstruction(e.target.value)}
                        rows={3}
                      />
                    </label>
                    <label>
                      Avaliação contextual
                      <select
                        value={ollamaModel}
                        onChange={(e) => setOllamaModel(e.target.value)}
                      >
                        <option value="">Somente sinais de fala / áudio</option>
                        {models.map((m) => (
                          <option key={m}>{m}</option>
                        ))}
                      </select>
                    </label>
                    <div className="muted small">
                      {ollamaStatus}. A instrução livre é interpretada somente
                      no modo contextual.
                    </div>
                    <button
                      className="primary full"
                      disabled={busy || !project.meta}
                      onClick={() =>
                        run(() =>
                          enqueue("analyze", {
                            profile,
                            minimum,
                            target,
                            maximum,
                            count,
                            instruction,
                            scope_start: scopeStart,
                            scope_end: scopeEnd,
                            aux_tracks: aux,
                            ollama_address: ollamaAddress,
                            ollama_model: ollamaModel,
                            ollama_device:
                              localStorage.getItem("leonida-ollama-device") ??
                              "auto",
                          }),
                        )
                      }
                    >
                      <Scissors size={16} /> Gerar sugestões reais
                    </button>
                  </section>
                  <section className="panel">
                    <div className="section-title">
                      <Download size={19} />
                      <h2>Exportar selecionados</h2>
                      <span className="number-badge">03</span>
                    </div>
                    {approved.length ? (
                      approved.map((c) => (
                        <label className="check export-check" key={c.id}>
                          <input
                            type="checkbox"
                            checked={exportIds.includes(c.id)}
                            onChange={(e) =>
                              setExportIds(
                                e.target.checked
                                  ? [...exportIds, c.id]
                                  : exportIds.filter((n) => n !== c.id),
                              )
                            }
                          />
                          {c.title}{" "}
                          <span className="mono">
                            {(c.end - c.start).toFixed(1)}s
                          </span>
                        </label>
                      ))
                    ) : (
                      <p className="muted">
                        Aprove um corte após revisar para habilitar a
                        exportação.
                      </p>
                    )}
                    <label>
                      Composição
                      <select
                        value={mode}
                        onChange={(e) => {
                          setMode(e.target.value);
                          setExportPreview(true);
                        }}
                      >
                        <option value="horizontal">
                          Horizontal · quadro original
                        </option>
                        <option value="vertical-fit">
                          Vertical 1080 × 1920 · quadro completo com fundo
                        </option>
                        <option value="vertical-crop">
                          Vertical 1080 × 1920 · recorte ajustável
                        </option>
                      </select>
                    </label>
                    {mode === "vertical-crop" && (
                      <label>
                        Posição horizontal do recorte: {Math.round(cropX * 100)}
                        %
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={cropX}
                          onChange={(e) => {
                            setCropX(+e.target.value);
                            setExportPreview(true);
                          }}
                        />
                      </label>
                    )}
                    <p className="muted small">
                      Confira a composição no player acima. Recorte central pode
                      excluir HUD; ajuste antes de exportar. Não há detecção
                      automática de webcam.
                    </p>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={burn}
                        onChange={(e) => setBurn(e.target.checked)}
                      />{" "}
                      Incorporar legendas (requer FFmpeg com libass)
                    </label>
                    <p className="muted small">
                      Cada corte gera MP4 H.264/AAC e SRT separado, mais JSON e
                      CSV. Saída:{" "}
                      {output === null
                        ? "sem áudio"
                        : `somente faixa ${output}`}
                      .
                    </p>
                    <button
                      className="primary"
                      disabled={
                        busy ||
                        !exportIds.some((id) =>
                          approved.some((c) => c.id === id),
                        )
                      }
                      onClick={() =>
                        run(() =>
                          enqueue("export", {
                            ids: exportIds.filter((id) =>
                              approved.some((c) => c.id === id),
                            ),
                            output_track: output,
                            mode,
                            crop_x: cropX,
                            burn_subtitles: burn,
                          }),
                        )
                      }
                    >
                      <Download size={16} /> Exportar cortes selecionados
                    </button>
                    {project.exports.length > 0 && (
                      <button onClick={() => setTab("exports")}>
                        Ver arquivos exportados <ChevronRight size={14} />
                      </button>
                    )}
                  </section>
                </div>
                <aside className="suggestions">
                  <div className="suggestions-head">
                    <div>
                      <div className="eyebrow">SUA FILA DE REVISÃO</div>
                      <h2>
                        Sugestões{" "}
                        <span>
                          {project.suggestions.length
                            .toString()
                            .padStart(2, "0")}
                        </span>
                      </h2>
                    </div>
                    <Scissors size={21} />
                  </div>
                  <div className="filter-tabs">
                    {[
                      ["all", "Todas"],
                      ["pending", "Pendentes"],
                      ["approved", "Aprovadas"],
                      ["discarded", "Descartadas"],
                    ].map(([v, l]) => (
                      <button
                        key={v}
                        className={filter === v ? "selected" : ""}
                        onClick={() => setFilter(v)}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                  <p className="analysis-note">
                    {project.analysis_note ||
                      "Transcreva uma faixa e gere sugestões. Os resultados serão baseados no conteúdo real do arquivo."}
                  </p>
                  {filtered.length ? (
                    filtered.map((c, i) => (
                      <button
                        key={c.id}
                        className={`cut-card ${selected === c.id ? "chosen" : ""}`}
                        onClick={() => {
                          setSelected(c.id);
                          seek(c.start);
                        }}
                      >
                        <div className="cut-card-top">
                          <span className="cut-index">
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <span
                            className={
                              "method " +
                              (c.method === "ollama" ? "context" : "")
                            }
                          >
                            {c.method === "ollama"
                              ? "CONTEXTO LOCAL"
                              : "FALA / ÁUDIO"}
                          </span>
                          <span className="duration">
                            {(c.end - c.start).toFixed(1)}s
                          </span>
                        </div>
                        <h3>{c.title}</h3>
                        <div className="cut-time mono">
                          {time(c.start)} → {time(c.end)}
                        </div>
                        <p>{c.rationale}</p>
                        {c.excerpt && (
                          <blockquote>
                            “{c.excerpt.slice(0, 180)}
                            {c.excerpt.length > 180 ? "…" : ""}”
                          </blockquote>
                        )}
                        <div className="cut-bottom">
                          <span title={c.criteria}>
                            Prioridade <b>{c.score.toFixed(0)}</b>
                            <small>/100</small>
                          </span>
                          <span className="status">
                            {c.status === "approved"
                              ? "✓ Aprovada"
                              : c.status === "discarded"
                                ? "× Descartada"
                                : "◷ Para revisar"}
                          </span>
                        </div>
                      </button>
                    ))
                  ) : (
                    <div className="no-cuts">
                      <Scissors size={32} />
                      <h3>Ainda sem cortes aqui.</h3>
                      <p>
                        {project.suggestions.length
                          ? "Nenhuma sugestão neste filtro."
                          : "Escolha as faixas e faça o primeiro processamento. Você decide o que merece sair."}
                      </p>
                    </div>
                  )}
                  <div className="editorial-note">
                    <span>REVISÃO HUMANA, SEMPRE</span>
                    <p>
                      A pontuação organiza sua revisão. Não mede chance de
                      viralizar e não reconhece eliminações ou vitórias.
                    </p>
                  </div>
                </aside>
              </div>
            )}
            <details className="job-history">
              <summary>
                Histórico de tarefas deste projeto ({projectJobs.length})
              </summary>
              {projectJobs.map((j) => (
                <div key={j.id}>
                  <span>
                    <b>{j.kind}</b> · {j.stage}
                    {j.error && <small className="job-error">{j.error}</small>}
                  </span>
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
                      <RotateCcw size={13} /> Retomar / reprocessar
                    </button>
                  )}
                </div>
              ))}
            </details>
            <div className="workspace-path">
              <FolderOpen size={13} />
              {project.workspace}
            </div>
          </>
        )}
        <footer>
          LEONIDA CLIP STUDIO <span>Protótipo local · 0.1</span>
          <span>Importar. Encontrar. Revisar. Exportar.</span>
        </footer>
      </main>
    </div>
  );
}

function CutEditor({
  cut,
  busy,
  duration,
  playhead,
  onPlay,
  onSeek,
  onSave,
}: {
  cut: Cut;
  busy: boolean;
  duration: number;
  playhead: number;
  onPlay: () => void;
  onSeek: (s: number) => void;
  onSave: (c: Cut) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState(cut),
    [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) setDraft(cut);
  }, [cut, dirty]);
  const change = (patch: Partial<Cut>) => {
    setDraft({ ...draft, ...patch });
    setDirty(true);
  };
  const valid =
    Number.isFinite(draft.start) &&
    Number.isFinite(draft.end) &&
    draft.start >= 0 &&
    draft.end > draft.start &&
    draft.end <= duration;
  async function save(status = draft.status) {
    if (await onSave({ ...draft, status })) setDirty(false);
  }
  return (
    <section className="panel cut-editor">
      <div className="section-title">
        <Scissors size={19} />
        <h2>Revisar corte</h2>
        <span className="tag">
          {(draft.end - draft.start).toFixed(1)} SEGUNDOS
        </span>
      </div>
      <label>
        Título
        <input
          value={draft.title}
          maxLength={160}
          onChange={(e) => change({ title: e.target.value })}
        />
      </label>
      <div className="two-col">
        <label>
          Entrada (segundos)
          <input
            type="number"
            min={0}
            max={duration}
            step={0.1}
            value={draft.start}
            onChange={(e) => change({ start: +e.target.value })}
          />
          <input
            aria-label="Ajustar entrada"
            type="range"
            min={0}
            max={duration}
            step={0.1}
            value={draft.start}
            onChange={(e) => change({ start: +e.target.value })}
          />
          <button
            className="small"
            onClick={() => change({ start: Math.round(playhead * 100) / 100 })}
          >
            Usar posição do player
          </button>
        </label>
        <label>
          Saída (segundos)
          <input
            type="number"
            min={0}
            max={duration}
            step={0.1}
            value={draft.end}
            onChange={(e) => change({ end: +e.target.value })}
          />
          <input
            aria-label="Ajustar saída"
            type="range"
            min={0}
            max={duration}
            step={0.1}
            value={draft.end}
            onChange={(e) => change({ end: +e.target.value })}
          />
          <button
            className="small"
            onClick={() => change({ end: Math.round(playhead * 100) / 100 })}
          >
            Usar posição do player
          </button>
        </label>
      </div>
      <p className="muted small">{draft.criteria}</p>
      <div className="inline-actions">
        <button disabled={dirty} onClick={onPlay}>
          <Play size={14} /> Reproduzir intervalo salvo
        </button>
        <button disabled={busy || !valid} onClick={() => save()}>
          Salvar ajustes{dirty ? " *" : ""}
        </button>
        <button
          disabled={busy || !valid}
          className="approve"
          onClick={() => save("approved")}
        >
          <Check size={15} /> Aprovar
        </button>
        {draft.status === "discarded" ? (
          <button disabled={busy || !valid} onClick={() => save("pending")}>
            <RotateCcw size={14} /> Restaurar
          </button>
        ) : (
          <button disabled={busy || !valid} onClick={() => save("discarded")}>
            <X size={14} /> Descartar
          </button>
        )}
        <button onClick={() => onSeek(draft.start)}>Ir à entrada</button>
      </div>
      {!valid && (
        <p className="warning">
          Use 0 ≤ entrada &lt; saída ≤ duração do vídeo.
        </p>
      )}
    </section>
  );
}

export { App as LegacyStudio };
