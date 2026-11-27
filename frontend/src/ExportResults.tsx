import React, { useState } from "react";
import { api, Project, stamp } from "./domain";

export function ExportResults({
  project,
  refresh,
}: {
  project: Project;
  refresh: () => void;
}) {
  const [message, setMessage] = useState("");
  return (
    <section>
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
        return (
          <article className="panel export-entry" key={ex.job_id}>
            <h3>
              {legacy
                ? "Exportação antiga · validação pendente"
                : names[outcome]}
            </h3>
            <small>Tentativa {ex.job_id}</small>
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
                  <a href={base + c.mp4} download>
                    Baixar MP4
                  </a>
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
