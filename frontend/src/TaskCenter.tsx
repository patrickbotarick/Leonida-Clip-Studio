import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api, Job, stamp } from "./domain";
export function TaskCenter({
  jobs,
  projects,
  refresh,
  open,
  upload,
  cancelUpload,
}: {
  upload: number | null;
  cancelUpload: () => void;
  jobs: Job[];
  projects: { id: string; name: string }[];
  refresh: () => Promise<void>;
  open: (id: string, kind: string) => unknown;
}) {
  const [collapsed, setCollapsed] = useState(true),
    [limit, setLimit] = useState(3),
    [target, setTarget] = useState<Element>(document.body),
    [hidden, setHidden] = useState<string[]>([]),
    [error, setError] = useState(""),
    [cancelling, setCancelling] = useState<string[]>([]),
    [now, setNow] = useState(Date.now() / 1000);
  useEffect(() => {
    const update = () =>
      setTarget(document.querySelector("dialog[open]") ?? document.body);
    const observer = new MutationObserver(update);
    observer.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ["open"],
      childList: true,
    });
    update();
    const tick = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => {
      observer.disconnect();
      clearInterval(tick);
    };
  }, []);
  const activeSignature = jobs
    .filter((j) => ["queued", "running"].includes(j.status))
    .map((j) => j.id)
    .join(":");
  useEffect(() => {
    if (activeSignature) setCollapsed(false);
  }, [activeSignature]);
  const items = jobs
    .filter(
      (j) =>
        !hidden.includes(j.id) &&
        (["queued", "running"].includes(j.status) || now - j.created < 3600),
    )
    .sort(
      (a, b) =>
        Number(["queued", "running"].includes(b.status)) -
          Number(["queued", "running"].includes(a.status)) ||
        b.created - a.created,
    );
  const names: Record<string, string> = {
    titles: "Gerando título",
    transcribe: "Transcrevendo",
    analyze: "Analisando",
    contextual: "Avaliando contexto",
    export: "Renderizando exportação",
    "clip-preview": "Renderizando prévia",
    inspect: "Preparando vídeo",
    benchmark: "Testando CPU / GPU",
  };
  async function action(j: Job, kind: string) {
    try {
      if (kind === "cancel") setCancelling((ids) => [...ids, j.id]);
      await api(`/jobs/${j.id}/${kind}`, {});
      await refresh();
      setError("");
    } catch (e) {
      setCancelling((ids) => ids.filter((id) => id !== j.id));
      setError((e as Error).message);
    }
  }
  if (!items.length && upload === null) return null;
  return createPortal(
    <aside className="task-center" aria-label="Central de tarefas">
      <button
        onClick={() => setCollapsed(!collapsed)}
        aria-expanded={!collapsed}
      >
        {items.length + (upload !== null ? 1 : 0)} tarefas ·{" "}
        {collapsed ? "Expandir" : "Recolher"}
      </button>
      {!collapsed && upload !== null && (
        <article>
          <strong>Importando arquivo</strong>
          <progress max={100} value={upload} />
          <button onClick={cancelUpload}>Cancelar importação</button>
        </article>
      )}
      {!collapsed &&
        items.slice(0, limit).map((j) => (
          <article key={j.id}>
            <strong>
              {projects.find((p) => p.id === j.project_id)?.name ?? "Projeto"}
            </strong>
            <p>{j.cut_titles?.join(" · ")}</p>
            <p>
              {names[j.kind] ?? j.kind} ·{" "}
              {{
                queued: "Na fila",
                running: "Em execução",
                done: "Concluído",
                error: "Falha",
                partial: "Parcial",
                cancelled: "Cancelado",
              }[j.status] ?? j.status}
            </p>
            <small>
              {j.stage} ·{" "}
              {stamp(
                Math.max(
                  0,
                  (["queued", "running"].includes(j.status) ? now : j.updated) -
                    j.created,
                ),
              )}
            </small>
            {["queued", "running"].includes(j.status) &&
              (j.progress !== null ? (
                <progress max={100} value={j.progress} />
              ) : (
                <span className="task-spinner" aria-label="Em execução">
                  ◌
                </span>
              ))}
            {["queued", "running"].includes(j.status) ? (
              <button
                disabled={cancelling.includes(j.id)}
                onClick={() => void action(j, "cancel")}
              >
                {cancelling.includes(j.id)
                  ? "Cancelamento solicitado…"
                  : "Cancelar"}
              </button>
            ) : (
              <>
                <button onClick={() => open(j.project_id, j.kind)}>
                  Ver resultado / projeto
                </button>
                <button onClick={() => setHidden([...hidden, j.id])}>
                  Dispensar
                </button>
              </>
            )}
            {j.error && (
              <details>
                <summary>Detalhes da falha</summary>
                <p>{j.error}</p>
                <button onClick={() => void action(j, "resume")}>
                  Tentar retomar
                </button>
              </details>
            )}
          </article>
        ))}
      {!collapsed && items.length > limit && (
        <button onClick={() => setLimit(items.length)}>
          Ver mais {items.length - limit} tarefas
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </aside>,
    target,
  );
}
