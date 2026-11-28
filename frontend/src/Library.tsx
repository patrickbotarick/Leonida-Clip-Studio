import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, Project, stamp } from "./domain";
import { useNotifications } from "./Notifications";

export type ProjectSummary = Pick<
  Project,
  "id" | "name" | "status" | "meta" | "thumbnail" | "source_kind"
> & {
  organization: "active" | "archived" | "trash";
  editorial: string;
  processing: string;
  description: string;
  tags: string[];
  created?: number;
  updated?: number;
  trashed_at?: number;
  cut_count: number;
  export_count: number;
  processing_error?: string;
  deletion_error?: string[];
};
const labels: Record<string, string> = {
  active: "Ativo",
  archived: "Arquivado",
  trash: "Na lixeira",
  pending: "Pendente",
  in_review: "Em revisão",
  completed: "Concluída",
  importing: "Importando",
  processing: "Processando",
  ready: "Pronto",
  interrupted: "Interrompido",
  failed: "Com falha",
};
const date = (n?: number) =>
  n ? new Date(n * 1000).toLocaleString("pt-BR") : "Não registrada";
const bytes = (n: number) =>
  `${(n / 1024 ** 2).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MiB`;
type Storage = {
  categories: Record<string, number>;
  total_bytes: number;
  reclaimable_bytes: number;
  shared_bytes: number;
  cache_bytes: number;
  managed_original_removed: boolean;
};
type Original = {
  available: boolean;
  name: string;
  bytes: number;
  width: number;
  height: number;
  source_kind: string;
};

export function ProjectActions({
  id,
  refresh,
  onGone,
}: {
  id: string;
  refresh: () => Promise<unknown> | void;
  onGone?: () => void;
}) {
  const { notify } = useNotifications();
  const [open, setOpen] = useState(false),
    [p, setP] = useState<(Project & ProjectSummary) | null>(null),
    [storage, setStorage] = useState<Storage | null>(null),
    [original, setOriginal] = useState<Original | null>(null);
  const [name, setName] = useState(""),
    [description, setDescription] = useState(""),
    [tags, setTags] = useState(""),
    [error, setError] = useState(""),
    [waiting, setWaiting] = useState(false),
    [deleting, setDeleting] = useState(false),
    [confirmName, setConfirmName] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  async function load() {
    const [p, s, o] = await Promise.all([
      api<Project & ProjectSummary>(`/projects/${id}`),
      api<Storage>(`/projects/${id}/storage`),
      api<Original>(`/projects/${id}/original-info`),
    ]);
    setP(p);
    setName(p.name);
    setDescription(p.description);
    setTags(p.tags.join(", "));
    setStorage(s);
    setOriginal(o);
  }
  async function run(fn: () => Promise<unknown>) {
    setWaiting(true);
    setError("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWaiting(false);
    }
  }
  async function lifecycle(action: string) {
    const pid = id;
    await api(`/projects/${id}/lifecycle`, { action });
    setOpen(false);
    onGone?.();
    notify(
      action === "trash"
        ? "Projeto movido para a lixeira"
        : action === "archive"
          ? "Projeto arquivado"
          : "Projeto restaurado",
      action === "trash"
        ? {
            actionLabel: "Desfazer",
            action: async () => {
              await api(`/projects/${pid}/lifecycle`, { action: "restore" });
              await refresh();
            },
          }
        : undefined,
    );
  }
  return (
    <>
      <button
        aria-label="Ações do projeto"
        title="Ações do projeto"
        onClick={() => {
          setP(null);
          setStorage(null);
          setOriginal(null);
          setError("");
          setOpen(true);
          setDeleting(false);
          setConfirmName("");
          void load().catch((e) => setError(e.message));
        }}
      >
        ⋯ <span>Ações</span>
      </button>
      {open &&
        createPortal(
          <dialog
            ref={dialog}
            className="project-dialog"
            onCancel={() => setOpen(false)}
            onClose={() => setOpen(false)}
          >
            <header>
              <h2>
                {deleting ? "Excluir permanentemente" : "Administrar projeto"}
              </h2>
              <button aria-label="Fechar ações" onClick={() => setOpen(false)}>
                Fechar
              </button>
            </header>
            {error && (
              <p role="alert" className="alert error">
                {error}
              </p>
            )}
            {p && !deleting && (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(async () => {
                      await api(
                        `/projects/${id}/info`,
                        { name, description, tags: tags.split(",") },
                        "PATCH",
                      );
                      notify("Informações salvas");
                      await load();
                    });
                  }}
                >
                  <label>
                    Nome
                    <input
                      autoFocus
                      required
                      maxLength={240}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  <label>
                    Descrição / observações
                    <textarea
                      maxLength={10000}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </label>
                  <label>
                    Tags (separadas por vírgula)
                    <input
                      value={tags}
                      onChange={(e) => setTags(e.target.value)}
                    />
                  </label>
                  <button className="primary" disabled={waiting}>
                    Salvar informações
                  </button>
                </form>
                <p>
                  Organização: {labels[p.organization]} · Revisão:{" "}
                  {labels[p.editorial]}
                </p>
                <div className="inline-actions">
                  <button
                    disabled={waiting}
                    onClick={() =>
                      void run(async () => {
                        await api(
                          `/projects/${id}/info`,
                          {
                            editorial:
                              p.editorial === "completed"
                                ? "in_review"
                                : "completed",
                          },
                          "PATCH",
                        );
                        await load();
                      })
                    }
                  >
                    {p.editorial === "completed"
                      ? "Reabrir revisão"
                      : "Marcar como concluído"}
                  </button>
                  {p.organization === "active" ? (
                    <button
                      disabled={waiting}
                      onClick={() => void run(() => lifecycle("archive"))}
                    >
                      Arquivar
                    </button>
                  ) : (
                    <button
                      disabled={waiting}
                      onClick={() => void run(() => lifecycle("restore"))}
                    >
                      Restaurar{" "}
                      {p.organization === "trash" ? "da lixeira" : "do arquivo"}
                    </button>
                  )}
                </div>
                <details>
                  <summary>Origem e informações técnicas</summary>
                  <p>Arquivo: {original?.name ?? "Não registrado"}</p>
                  <p>
                    Criação: {date(p.created)} · Última edição:{" "}
                    {date(p.updated)}
                  </p>
                  <p>
                    {p.source_kind === "youtube" ? "YouTube" : "Arquivo local"}{" "}
                    ·{" "}
                    {p.meta
                      ? `${p.meta.width} × ${p.meta.height} · ${stamp(p.meta.duration)}`
                      : "Metadados ainda indisponíveis"}
                  </p>
                  <p>{p.youtube_info?.url}</p>
                  {p.organization === "trash" && (
                    <p>Removido em: {date(p.trashed_at)}</p>
                  )}
                </details>
                <section>
                  <h3>Vídeo original gerenciado</h3>
                  {original?.available ? (
                    <>
                      <p>
                        {original.name} · {bytes(original.bytes)} ·{" "}
                        {original.width} × {original.height}
                      </p>
                      <div className="inline-actions">
                        <a
                          className="button"
                          href={`/api/projects/${id}/original`}
                        >
                          Baixar vídeo original
                        </a>
                        <a
                          href={`/api/projects/${id}/original?download=false`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Reproduzir arquivo armazenado
                        </a>
                      </div>
                    </>
                  ) : (
                    <div>
                      <p className="warning">
                        Arquivo gerenciado indisponível. Nenhum download foi
                        iniciado.
                      </p>
                      {p.source_kind === "youtube" && (
                        <button
                          disabled={waiting}
                          onClick={() => {
                            if (
                              confirm(
                                "Reimportar este vídeo do YouTube na qualidade anterior? O download requer rede e espaço. A fonte só será substituída se duração, dimensões e faixas forem compatíveis; as edições serão preservadas.",
                              )
                            )
                              void run(async () => {
                                await api(`/projects/${id}/restore-source`, {
                                  confirmed: true,
                                });
                                notify(
                                  "Reimportação na fila; compatibilidade será validada antes de substituir a fonte.",
                                );
                              });
                          }}
                        >
                          Reimportar fonte YouTube…
                        </button>
                      )}
                    </div>
                  )}
                </section>
                {storage && (
                  <section>
                    <h3>Armazenamento estimado</h3>
                    <dl className="storage-list">
                      {Object.entries(storage.categories).map(([k, v]) => (
                        <React.Fragment key={k}>
                          <dt>
                            {
                              {
                                original: "Vídeo original gerenciado",
                                assets: "Assets adicionais",
                                cache: "Prévias/cache",
                                exports: "Exportações",
                                other: "Outros dados",
                              }[k]
                            }
                          </dt>
                          <dd>{bytes(v)}</dd>
                        </React.Fragment>
                      ))}
                    </dl>
                    <p>
                      Total: {bytes(storage.total_bytes)} · Compartilhados
                      preservados: {bytes(storage.shared_bytes)}
                    </p>
                    <button
                      disabled={waiting || !storage.cache_bytes}
                      onClick={() => {
                        if (
                          confirm(
                            "Remover apenas prévias/cache regeneráveis? Originais, edições e exportações serão preservados. Gere a prévia de saída novamente em Preparar e analisar para reproduzir no editor.",
                          )
                        )
                          void run(async () => {
                            const result = await api<{ errors: string[] }>(
                              `/projects/${id}/clean-cache`,
                              {},
                            );
                            if (result.errors.length)
                              throw Error(result.errors.join("; "));
                            await load();
                            notify("Cache regenerável removido");
                          });
                      }}
                    >
                      Limpar prévias/cache regeneráveis
                    </button>
                  </section>
                )}
                <hr />
                {p.organization === "trash" ? (
                  <button
                    className="danger"
                    disabled={waiting}
                    onClick={() => {
                      setDeleting(true);
                      setConfirmName("");
                    }}
                  >
                    Excluir permanentemente…
                  </button>
                ) : (
                  <button
                    className="danger"
                    disabled={waiting}
                    onClick={() => void run(() => lifecycle("trash"))}
                  >
                    Mover para a lixeira
                  </button>
                )}
                {p.deletion_error && (
                  <p role="alert">
                    Exclusão anterior parcial: {p.deletion_error.join("; ")}.
                    Tente novamente pela lixeira.
                  </p>
                )}
              </>
            )}
            {p && deleting && storage && (
              <>
                <p>
                  Projeto: <strong>{p.name}</strong>
                </p>
                <p>
                  Serão removidos os dados gerenciados exclusivos deste projeto:
                  cortes, edições, histórico, assets, prévias e exportações.
                  Arquivos externos e referências de outros projetos serão
                  preservados.
                </p>
                <p>
                  Espaço estimado a liberar: {bytes(storage.reclaimable_bytes)}.
                  Vídeo original gerenciado:{" "}
                  {storage.managed_original_removed
                    ? "será removido"
                    : "ausente ou compartilhado; preservado"}
                  .
                </p>
                <label>
                  Digite o nome do projeto para confirmar
                  <input
                    value={confirmName}
                    onChange={(e) => setConfirmName(e.target.value)}
                  />
                </label>
                <div className="inline-actions">
                  <button onClick={() => setDeleting(false)}>Voltar</button>
                  <button
                    className="danger"
                    disabled={waiting || confirmName !== p.name}
                    onClick={() =>
                      void run(async () => {
                        const r = await api<{
                          deleted: boolean;
                          released_bytes: number;
                          errors: string[];
                        }>(`/projects/${id}/delete-permanently`, {
                          confirmed: true,
                          name: confirmName,
                        });
                        if (!r.deleted) {
                          await load();
                          throw Error(
                            "Exclusão parcial. " + r.errors.join("; "),
                          );
                        }
                        notify(
                          `Projeto excluído. Removidos ${bytes(r.released_bytes)} de arquivos confirmados.`,
                        );
                        setOpen(false);
                        onGone?.();
                      })
                    }
                  >
                    Confirmar exclusão permanente
                  </button>
                </div>
              </>
            )}
          </dialog>,
          document.body,
        )}
    </>
  );
}

export function Library({
  projects,
  open,
  refresh,
  newVideo,
  onGone,
}: {
  projects: ProjectSummary[];
  open: (id: string) => void;
  refresh: () => Promise<unknown>;
  newVideo: () => void;
  onGone: (id: string) => void;
}) {
  const [state, setState] = useState(() => {
    try {
      return (
        JSON.parse(sessionStorage.getItem("leonida-library") ?? "null") ?? {
          query: "",
          organization: "active",
          processing: "all",
          editorial: "all",
          sort: "updated",
          view: "grid",
          page: 0,
        }
      );
    } catch {
      return {
        query: "",
        organization: "active",
        processing: "all",
        editorial: "all",
        sort: "updated",
        view: "grid",
        page: 0,
      };
    }
  });
  useEffect(() => {
    if (projects.length)
      requestAnimationFrame(() =>
        window.scrollTo(
          0,
          Number(sessionStorage.getItem("leonida-library-scroll") ?? 0),
        ),
      );
  }, [projects.length]);
  const patch = (p: Record<string, unknown>) =>
    setState((s: typeof state) => ({ ...s, ...p, page: p.page ?? 0 }));
  useEffect(
    () => sessionStorage.setItem("leonida-library", JSON.stringify(state)),
    [state],
  );
  const filtered = projects
    .filter(
      (p) =>
        p.organization === state.organization &&
        (state.processing === "all" || p.processing === state.processing) &&
        (state.editorial === "all" || p.editorial === state.editorial) &&
        `${p.name} ${p.description} ${p.tags.join(" ")}`
          .toLocaleLowerCase()
          .includes(state.query.toLocaleLowerCase()),
    )
    .sort((a, b) =>
      state.sort === "name"
        ? a.name.localeCompare(b.name, "pt-BR")
        : (b[state.sort as "updated" | "created"] ?? 0) -
          (a[state.sort as "updated" | "created"] ?? 0),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / 12)),
    page = Math.min(state.page, pages - 1);
  return (
    <section className="project-library">
      <header>
        <div className="eyebrow">SUA BIBLIOTECA LOCAL</div>
        <h2>Meus projetos</h2>
        <p>Organize seus vídeos e continue de onde parou.</p>
      </header>
      <div className="library-tabs" role="group" aria-label="Organização">
        {["active", "archived", "trash"].map((k) => (
          <button
            key={k}
            aria-pressed={state.organization === k}
            onClick={() => patch({ organization: k })}
          >
            {labels[k]} ({projects.filter((p) => p.organization === k).length})
          </button>
        ))}
      </div>
      <div className="library-toolbar">
        <label>
          Buscar projetos
          <input
            placeholder="Nome, observação ou tag"
            value={state.query}
            onChange={(e) => patch({ query: e.target.value })}
          />
        </label>
        <label>
          Ordenar
          <select
            value={state.sort}
            onChange={(e) => patch({ sort: e.target.value })}
          >
            <option value="updated">Última edição</option>
            <option value="created">Criação</option>
            <option value="name">Nome</option>
          </select>
        </label>
        <label>
          Processamento
          <select
            value={state.processing}
            onChange={(e) => patch({ processing: e.target.value })}
          >
            <option value="all">Todos</option>
            {[
              "pending",
              "importing",
              "ready",
              "processing",
              "interrupted",
              "failed",
            ].map((k) => (
              <option key={k} value={k}>
                {labels[k]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Revisão
          <select
            value={state.editorial}
            onChange={(e) => patch({ editorial: e.target.value })}
          >
            <option value="all">Todas</option>
            {["pending", "in_review", "completed"].map((k) => (
              <option key={k} value={k}>
                {labels[k]}
              </option>
            ))}
          </select>
        </label>
        <button
          aria-label="Alternar grade e lista"
          onClick={() =>
            patch({ view: state.view === "grid" ? "list" : "grid" })
          }
        >
          {state.view === "grid" ? "Mostrar lista" : "Mostrar grade"}
        </button>
      </div>
      <div className={`library-${state.view}`}>
        {filtered.slice(page * 12, page * 12 + 12).map((p) => (
          <article className="library-card panel" key={p.id}>
            {p.thumbnail ? (
              <img
                className="library-poster"
                loading="lazy"
                src={`/api/projects/${p.id}/assets/${p.thumbnail}`}
                alt=""
              />
            ) : (
              <div className="library-poster placeholder">
                LEONIDA
                <br />
                <small>
                  {p.source_kind === "youtube" ? "YouTube" : "Vídeo local"}
                </small>
              </div>
            )}
            <div className="library-info">
              <h3>{p.name}</h3>
              <p>
                {p.source_kind === "youtube" ? "YouTube" : "Arquivo"} ·{" "}
                {p.meta ? stamp(p.meta.duration) : "Duração pendente"}
              </p>
              <p>
                {p.cut_count} cortes · {p.export_count} exportações
              </p>
              <p className="small">
                Última edição: {date(p.updated)}
                {p.organization === "trash"
                  ? ` · Lixeira: ${date(p.trashed_at)}`
                  : ""}
              </p>
              <div className="library-badges">
                <span className="tag">{labels[p.processing]}</span>
                <span className="tag">Revisão: {labels[p.editorial]}</span>
              </div>
              {p.processing_error &&
                ["failed", "interrupted"].includes(p.processing) && (
                  <p role="status" className="warning">
                    {p.processing_error}
                  </p>
                )}
            </div>
            <div className="library-card-actions">
              {p.organization !== "trash" && (
                <button
                  className="primary"
                  onClick={() => {
                    sessionStorage.setItem(
                      "leonida-library-scroll",
                      String(window.scrollY),
                    );
                    open(p.id);
                  }}
                >
                  Abrir projeto
                </button>
              )}
              <ProjectActions
                id={p.id}
                refresh={refresh}
                onGone={() => onGone(p.id)}
              />
            </div>
          </article>
        ))}
      </div>
      {!filtered.length && (
        <div className="empty-state">
          <h3>
            {state.query
              ? "Nenhum projeto encontrado"
              : "Nenhum projeto nesta seção"}
          </h3>
          <button onClick={newVideo}>Novo vídeo · arquivo ou YouTube</button>
        </div>
      )}
      <nav className="pagination" aria-label="Páginas de projetos">
        <button disabled={!page} onClick={() => patch({ page: page - 1 })}>
          Anterior
        </button>
        <span>
          {filtered.length} projetos · Página {page + 1} de {pages}
        </span>
        <button
          disabled={page + 1 >= pages}
          onClick={() => patch({ page: page + 1 })}
        >
          Próxima
        </button>
      </nav>
    </section>
  );
}
