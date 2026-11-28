import React, { useState } from "react";
import { ExportReview } from "./Dialogs";
import { api, Project, stamp, Job } from "./domain";

export function ExportResults({
  project,
  refresh,
  jobs = [],
}: {
  project: Project;
  refresh: () => void;
  jobs?: Job[];
}) {
  const [message, setMessage] = useState(""),
    [reviewing, setReviewing] = useState<{ src: string; title: string } | null>(
      null,
    );
  return (
    <section>
      {reviewing && (
        <ExportReview {...reviewing} close={() => setReviewing(null)} />
      )}
      <h2>{project.name}</h2>
      {message && <p role="status">{message}</p>}
      {!project.exports.length && (
        <p>Nenhuma exportação. Escolha um corte e exporte pelo editor.</p>
      )}
      {[...project.exports].reverse().map((ex) => {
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
        const title = cuts[0]?.title ?? ex.errors?.[0]?.title ?? project.name;
        return (
          <article className="panel export-entry" key={ex.job_id}>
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
                <h4>{c.title}</h4>
                <video
                  controls
                  preload="metadata"
                  aria-label={`Reproduzir resultado ${c.title}`}
                  src={base + c.mp4 + "?download=false"}
                  style={{ maxHeight: 340, maxWidth: "100%" }}
                />
                <p>
                  {c.mp4} ·{" "}
                  {c.bytes ? (c.bytes / 1048576).toFixed(2) + " MiB" : ""} ·{" "}
                  {stamp(c.duration)} · {c.width} × {c.height}
                </p>
                <div className="download-list">
                  <button
                    onClick={() =>
                      setReviewing({
                        src: base + c.mp4 + "?download=false",
                        title: c.title,
                      })
                    }
                  >
                    Reproduzir
                  </button>
                  <a href={base + c.mp4} download>
                    Baixar MP4
                  </a>
                  <button
                    onClick={() =>
                      void api<{ message: string }>(
                        base.replace("/api", "") + c.mp4 + "/reveal",
                        {},
                      )
                        .then((r) => setMessage(r.message))
                        .catch((e) => setMessage(e.message))
                    }
                  >
                    Mostrar na pasta
                  </button>
                  <a href={base + c.srt} download>
                    Baixar SRT
                  </a>
                </div>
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
                  .filter((f) => !f.endsWith(".mp4") && !f.includes(".partial"))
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
    </section>
  );
}
