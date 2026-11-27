import React, { useState } from "react";
import { api, Project } from "./domain";
import { useNotifications } from "./Notifications";
export function ContextStatus({
  project,
  busy,
  refresh,
}: {
  project: Project;
  busy: boolean;
  refresh: () => void;
}) {
  const [model, setModel] = useState(
      project.analysis_config?.ollama_model ?? "",
    ),
    [models, setModels] = useState<string[]>([]),
    [error, setError] = useState("");
  const { notify } = useNotifications();
  const diagnostic = project.analysis_diagnostic;
  const labels: Record<string, string> = {
    success: "Contexto concluído",
    unavailable: "Serviço indisponível",
    model_missing: "Modelo ausente",
    timeout: "Tempo esgotado",
    invalid_response: "Resposta inválida",
    validation_rejected: "Rejeitada pela validação",
  };
  const fallback =
    project.analysis_note?.includes("indisponível") ||
    project.analysis_note?.includes("inválida");
  if (!project.analysis_config) return null;
  return (
    <details className="context-status">
      <summary>
        {diagnostic
          ? (labels[diagnostic.kind] ?? "Diagnóstico contextual")
          : fallback
            ? "Seleção por sinais · diagnóstico anterior incompleto"
            : "Método e avaliação contextual"}
      </summary>
      <p>
        {diagnostic?.message ??
          (fallback
            ? "A versão anterior não registrou a causa exata do fallback. Uma nova avaliação registrará o motivo."
            : "Você pode avaliar novamente os candidatos já existentes sem transcrever o vídeo.")}
      </p>
      {diagnostic?.detail && (
        <details>
          <summary>Detalhes técnicos</summary>
          <pre>{diagnostic.detail}</pre>
        </details>
      )}
      <small>
        Modelo configurado: {project.analysis_config.ollama_model || "nenhum"} ·
        não indica execução bem-sucedida.
      </small>
      <label>
        Modelo para reavaliar
        <input
          value={model}
          list={`models-${project.id}`}
          onChange={(ev) => setModel(ev.target.value)}
        />
        <datalist id={`models-${project.id}`}>
          {models.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </datalist>
      </label>
      <button
        disabled={busy}
        onClick={async () => {
          try {
            const d = await api<{
              available: boolean;
              models: string[];
              message?: string;
            }>("/ollama");
            setModels(d.models);
            setError(
              d.available ? "" : (d.message ?? "Ollama não disponível."),
            );
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        Consultar modelos locais
      </button>
      <button
        disabled={busy || !model}
        onClick={async () => {
          try {
            await api(`/projects/${project.id}/contextual`, {
              model,
              device: localStorage.getItem("leonida-ollama-device") ?? "auto",
            });
            setError("");
            notify("Avaliação dos candidatos adicionada à fila.");
            refresh();
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        Reavaliar candidatos existentes
      </button>
      <p className="small muted">
        Mantém transcrição, correções e cortes revisados. A qualidade editorial
        depende do conteúdo e do modelo.
      </p>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
