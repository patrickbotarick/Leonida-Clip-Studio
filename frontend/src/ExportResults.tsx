import React, { useEffect, useState } from "react";
import { useNotifications } from "./Notifications";
import { ExportReview } from "./Dialogs";
import { api, Project, stamp, Job } from "./domain";

export function ExportResults({
  project,
  refresh,
  jobs = [],
  onEdit,
  projects = [],
}: {
  project: Project;
  refresh: () => void;
  jobs?: Job[];
  onEdit?: (id: string, projectId: string) => void;
  projects?: { id: string; name: string }[];
}) {
  const { notify } = useNotifications();
  const [state, setState] = useState("all"),
    [query, setQuery] = useState(""),
    [format, setFormat] = useState("all"),
    [page, setPage] = useState(0),
    [message, setMessage] = useState(""),
    [reviewing, setReviewing] = useState<{
      src: string;
      title: string;
      information?: React.ReactNode;
    } | null>(null);
  const report = (text: string) => {
    setMessage(text);
    notify(text, { key: "export-action:" + text, duration: 0 });
  };
  const [scope, setScope] = useState(project.id),
    [owners, setOwners] = useState<Project[]>([project]);
  useEffect(() => {
    let gone = false;
    if (scope === project.id) {
      setOwners([project]);
      return;
    }
    const ids = scope === "all" ? projects.map((p) => p.id) : [scope];
    Promise.all(ids.map((id) => api<Project>("/projects/" + id)))
      .then((p) => {
        if (!gone) setOwners(p);
      })
      .catch((e) => report(e.message));
    return () => {
      gone = true;
    };
  }, [scope, project, projects.length]);
  const records = owners
    .flatMap((owner) =>
      owner.exports.flatMap((ex) =>
        ex.outcome && ex.cuts?.length
          ? [
              ...ex.cuts.map((c) => ({
                owner,
                ex: { ...ex, cuts: [c], errors: [], outcome: "success" },
              })),
              ...(ex.errors?.length
                ? [{ owner, ex: { ...ex, cuts: [] } }]
                : []),
            ]
          : [{ owner, ex }],
      ),
    )
    .sort(
      (a, b) =>
        (b.ex.created ?? jobs.find((j) => j.id === b.ex.job_id)?.created ?? 0) -
        (a.ex.created ?? jobs.find((j) => j.id === a.ex.job_id)?.created ?? 0),
    )
    .filter(({ ex }) => state === "all" || ex.outcome === state)
    .filter(
      ({ ex }) =>
        (ex.cuts ?? []).some(
          (c) =>
            c.title.toLocaleLowerCase().includes(query.toLocaleLowerCase()) &&
            (format === "all" ||
              (format === "vertical"
                ? c.height > c.width
                : c.width >= c.height)),
        ) ||
        (!query && format === "all"),
    );
  return (
    <section className="exports-workspace">
      {reviewing && (
        <ExportReview {...reviewing} close={() => setReviewing(null)} />
      )}
      <h2>Galeria de exportações</h2>
      <label>
        Projeto de origem
        <select
          value={scope}
          onChange={(e) => {
            setScope(e.target.value);
            setPage(0);
          }}
        >
          <option value="all">Todos os projetos</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {message && <p role="status">{message}</p>}
      {!records.length && (
        <p>Nenhuma exportação. Escolha um corte e exporte pelo editor.</p>
      )}
      <label>
        Estado
        <select
          value={state}
          onChange={(e) => {
            setState(e.target.value);
            setPage(0);
          }}
        >
          <option value="all">Todos</option>
          <option value="success">Sucesso</option>
          <option value="partial">Parcial</option>
          <option value="failed">Falha</option>
        </select>
      </label>
      <label>
        Buscar exportação
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
        />
      </label>
      <label>
        Formato
        <select
          value={format}
          onChange={(e) => {
            setFormat(e.target.value);
            setPage(0);
          }}
        >
          <option value="all">Todos</option>
          <option value="vertical">Vertical</option>
          <option value="horizontal">Horizontal</option>
        </select>
      </label>
      <div className="exports-grid">
        {records
          .slice(page * 12, page * 12 + 12)
          .map(({ ex, owner: project }) => {
            const cuts = ex.cuts ?? [];
            const legacy =
              !ex.outcome &&
              ex.files.some((f) => f.endsWith(".mp4")) &&
              (!cuts.length || cuts.some((c) => c.status !== "success"));
            const outcome =
              ex.outcome ??
              (cuts.length
                ? ex.errors?.length
                  ? "partial"
                  : "success"
                : ex.complete === false
                  ? "running"
                  : "failed");
            const names: Record<string, string> = {
              success: "Todos os cortes exportados",
              partial: "Alguns cortes exportados",
              failed: "Nenhum corte exportado",
              cancelled: "Cancelada",
              interrupted: "Interrompida · resultados concluídos preservados",
              running: "Em processamento",
            };
            const base = `/api/projects/${project.id}/exports/${ex.job_id}/`;
            const created =
              ex.created ?? jobs.find((j) => j.id === ex.job_id)?.created;
            const title =
              cuts[0]?.title ?? ex.errors?.[0]?.title ?? project.name;
            const view = (
              c: NonNullable<Project["exports"][number]["cuts"]>[number],
            ) =>
              setReviewing({
                src: base + c.mp4 + "?download=false",
                title: c.title,
                information: (
                  <>
                    <p>Projeto: {project.name}</p>
                    <p>
                      {created
                        ? new Date(created * 1000).toLocaleString("pt-BR")
                        : "Data não registrada"}
                    </p>
                    <p>
                      {stamp(c.duration)} · {c.width} × {c.height} ·{" "}
                      {(c.bytes / 1048576).toFixed(2)} MiB
                    </p>
                    <p>
                      Revisão renderizada. O editor abre a versão atual do
                      corte.
                    </p>
                    <div className="download-list">
                      <a download href={base + c.mp4}>
                        Baixar MP4
                      </a>
                      <a download href={base + c.srt}>
                        Baixar SRT
                      </a>
                      {c.publication&&<a download href={base+c.publication}>Texto de publicação</a>}
                      {onEdit && (
                        <button onClick={() => onEdit(c.id, project.id)}>
                          Abrir estado atual no editor
                        </button>
                      )}
                      <button
                        onClick={() =>
                          void api(
                            base.replace("/api", "") + c.mp4 + "/reveal",
                            {},
                          ).catch((e) => report(e.message))
                        }
                      >
                        Mostrar na pasta
                      </button>
                    </div>
                  </>
                ),
              });
            return (
              <article
                className="panel export-entry"
                key={ex.job_id + ":" + (cuts[0]?.id ?? "attempt")}
              >
                <h3>
                  {title} ·{" "}
                  {legacy
                    ? "Exportação antiga · validação pendente"
                    : names[outcome]}
                </h3>
                <time>
                  {created
                    ? new Date(created * 1000).toLocaleString("pt-BR")
                    : "Data anterior não registrada"}
                </time>
                <details className="export-technical">
                  <summary>Detalhes técnicos</summary>
                  <code>Tentativa {ex.job_id}</code>
                </details>
                {legacy && (
                  <button
                    onClick={async () => {
                      try {
                        await api(
                          `/projects/${project.id}/exports/${ex.job_id}/validate`,
                          {},
                        );
                        setMessage(
                          "Validação do MP4 antigo adicionada à fila. Os arquivos serão preservados.",
                        );
                        refresh();
                      } catch (e) {
                        setMessage((e as Error).message);
                      }
                    }}
                  >
                    Validar MP4 existente
                  </button>
                )}
                {(legacy ? [] : cuts).map((c) => (
                  <section key={c.id} className="export-result">
                    <p className="small">Projeto: {project.name}</p>
                    {c.edit &&
                      (project.suggestions.find((s) => s.id === c.id)?.edit
                        ?.version ?? 0) > c.edit.version && (
                        <p className="tag">
                          O corte foi editado após esta exportação
                        </p>
                      )}
                    <button
                      className="export-poster"
                      style={{ aspectRatio: `${c.width}/${c.height}` }}
                      onClick={() => view(c)}
                      aria-label={`Visualizar ${c.title}`}
                    >
                      <img
                        loading="lazy"
                        src={base + c.mp4 + "/poster"}
                        alt={`Frame da exportação ${c.title}`}
                      />
                      <span>▶</span>
                      <small>
                        {c.width} × {c.height} · Visualizar MP4 renderizado
                      </small>
                    </button>
                    <p>
                      {c.mp4} ·{" "}
                      {c.bytes ? (c.bytes / 1048576).toFixed(2) + " MiB" : ""} ·{" "}
                      {stamp(c.duration)} · {c.width} × {c.height}
                    </p>
                    <details>
                      <summary>⋯ Ações da exportação</summary>
                      <div className="download-list">
                        {onEdit && (
                          <button onClick={() => onEdit(c.id, project.id)}>
                            Abrir estado atual no editor
                          </button>
                        )}
                        <button onClick={() => view(c)}>Reproduzir</button>
                        <a href={base + c.mp4} download>
                          Baixar MP4
                        </a>
                        <button
                          onClick={() =>
                            void api<{ message: string }>(
                              base.replace("/api", "") + c.mp4 + "/reveal",
                              {},
                            )
                              .then((r) => report(r.message))
                              .catch((e) => report(e.message))
                          }
                        >
                          Mostrar na pasta
                        </button>
                        <a href={base + c.srt} download>
                          Baixar SRT
                        </a>
                        {c.publication&&<a href={base+c.publication} download>Texto de publicação</a>}
                      </div>
                    </details>
                    <details>
                      <summary>Ações e revisão renderizada</summary>
                      <p>
                        Projeto: {project.name}. Esta exportação registra a
                        revisão da data acima; edições posteriores não alteram
                        este MP4.
                      </p>
                      {c.path && (
                        <label>
                          Localização do arquivo
                          <input
                            readOnly
                            value={c.path}
                            onFocus={(ev) => ev.target.select()}
                          />
                        </label>
                      )}
                    </details>
                  </section>
                ))}
                {ex.errors?.length ? (
                  <>
                    <p className="warning">
                      O vídeo de {ex.errors.length} corte(s) não foi concluído.
                      Arquivos auxiliares não significam sucesso de vídeo.
                    </p>
                    <button
                      onClick={async () => {
                        try {
                          await api(
                            `/projects/${project.id}/exports/${ex.job_id}/retry`,
                            {},
                          );
                          setMessage(
                            "Nova tentativa adicionada somente para os cortes com falha.",
                          );
                          refresh();
                        } catch (e) {
                          setMessage((e as Error).message);
                        }
                      }}
                    >
                      Tentar novamente somente os cortes com falha
                    </button>
                  </>
                ) : null}
                {ex.errors?.map((err) => (
                  <details key={err.cut_id}>
                    <summary>Falha: {err.title}</summary>
                    <pre>{err.error}</pre>
                  </details>
                ))}
                <details>
                  <summary>Arquivos auxiliares e manifesto</summary>
                  <div className="download-list">
                    {ex.files
                      .filter(
                        (f) => !f.endsWith(".mp4") && !f.includes(".partial"),
                      )
                      .map((f) => (
                        <a key={f} href={base + encodeURIComponent(f)}>
                          {f}
                        </a>
                      ))}
                  </div>
                </details>
              </article>
            );
          })}
      </div>
      <nav>
        <button disabled={!page} onClick={() => setPage(page - 1)}>
          Anterior
        </button>
        <span>Página {page + 1}</span>
        <button
          disabled={(page + 1) * 12 >= records.length}
          onClick={() => setPage(page + 1)}
        >
          Próxima
        </button>
      </nav>
    </section>
  );
}
