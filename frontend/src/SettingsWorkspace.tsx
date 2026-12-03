import React, { useState } from "react";
import {McpSettings} from './McpSettings';
type Check = {
  name: string;
  state: string;
  result: string;
  detail: string;
  action: string;
  tested_at: number;
};
type SettingsDiagnostic = {
  checks?: Check[];
  gpu?: string;
  hardware?: unknown;
  free_gb?: number;
};
export function SettingsWorkspace({
  diagnostic,
  refresh,
  children,
}: {
  diagnostic: SettingsDiagnostic | null;
  refresh: () => void;
  children: React.ReactNode;
}) {
  const [tab, setTab] = useState("overview");
  const categories = [
    ["overview", "Visão geral"],
    ["speech", "Transcrição e GPU"],
    ["ollama", "Ollama e análise"],
    ["media", "Mídia e fontes"],
    ["storage", "Armazenamento"],
    ["mcp", "Codex e MCP"],
    ["advanced", "Diagnóstico avançado"],
  ];
  const checks = diagnostic?.checks ?? [];
  const patterns: Record<string, RegExp> = {
    speech: /cpu|gpu|cuda|whisper|transcri/i,
    ollama: /ollama|modelo|context/i,
    media: /ffmpeg|ffprobe|fonte|font|mídia|media/i,
    storage: /espaço|disco|armazen|disk|storage/i,
  };
  if (!diagnostic)
    return (
      <section>
        <h2>Configurações globais</h2>
        <p role="status">Carregando diagnóstico local…</p>
      </section>
    );
  return (
    <section className="settings-workspace">
      <h2>Configurações globais</h2>
      <nav>
        {categories.map(([v, l]) => (
          <button key={v} aria-pressed={tab === v} onClick={() => setTab(v)}>
            {l}
          </button>
        ))}
      </nav>
      <div className="inline-actions">
        <button onClick={refresh}>Atualizar diagnóstico</button>
        <button
          onClick={() =>
            void navigator.clipboard.writeText(
              JSON.stringify(diagnostic, null, 2),
            )
          }
        >
          Copiar relatório técnico
        </button>
      </div>
      {tab === "overview" ? (
        <>
          <p>
            Detecção é diferente de validação por inferência. Nenhum teste ou
            download é iniciado ao abrir esta página.
          </p>
          <p>
            {
              checks.filter((c) => ["attention", "failed"].includes(c.state))
                .length
            }{" "}
            itens precisam de atenção ·{" "}
            {checks.filter((c) => c.state === "not_tested").length} não testados
          </p>
          <div className="diagnostic-checks">
            {checks
              .filter((c) => /CPU|CUDA|Armazenamento/.test(c.name))
              .map((c) => (
                <article key={c.name}>
                  <strong>{c.name}</strong>
                  <p>
                    {c.state === "not_tested"
                      ? "Não testado"
                      : c.state === "detected"
                        ? "Detectado"
                        : c.state === "validated"
                          ? "Validado"
                          : c.state === "failed"
                            ? "Falha"
                            : c.state === "attention"
                              ? "Atenção"
                              : "Opcional indisponível"}
                  </p>
                  <small>{c.result.slice(0, 160)}</small>
                  <time>
                    {new Date(c.tested_at * 1000).toLocaleString("pt-BR")}
                  </time>
                </article>
              ))}
          </div>
          <p>
            <strong>GPU detectada:</strong>{" "}
            {String(diagnostic.gpu ?? "Não disponível").split(",")[0]}
          </p>
          <p>
            VRAM total:{" "}
            {String(diagnostic.gpu ?? "").split(",")[1] || "Não informada"} ·
            Livre na leitura:{" "}
            {String(diagnostic.gpu ?? "").split(",")[2] || "Não informada"}
          </p>
          <p>Espaço disponível: {diagnostic?.free_gb ?? "—"} GB</p>
          <details>
            <summary>CPU / RAM e GPU / VRAM detectadas</summary>
            <pre>{JSON.stringify(diagnostic?.hardware, null, 2)}</pre>
          </details>
        </>
      ) : tab === 'mcp' ? <McpSettings/> : tab === "advanced" ? (
        children
      ) : (
        <div className="diagnostic-checks">
          {checks
            .filter((c) => patterns[tab]?.test(c.name + " " + c.result))
            .map((c) => (
              <article key={c.name}>
                <h3>{c.name}</h3>
                <p>
                  {{
                    detected: "Detectado",
                    validated: "Validado",
                    not_tested: "Não testado",
                    failed: "Falha",
                    attention: "Atenção",
                    optional_unavailable: "Opcional indisponível",
                  }[c.state as string] ?? c.state}{" "}
                  ·{" "}
                  {/ffmpeg|ffprobe/i.test(c.name)
                    ? "Ferramenta disponível"
                    : c.result}
                </p>
                <p>{c.action}</p>
                <details>
                  <summary>Detalhes e última verificação</summary>
                  <time>
                    {new Date(c.tested_at * 1000).toLocaleString("pt-BR")}
                  </time>
                  <pre>
                    {c.result}
                    {"\n"}
                    {c.detail}
                  </pre>
                </details>
              </article>
            ))}
          <p>
            Os testes de inferência e controles locais estão em Diagnóstico
            avançado, com descrição do que executam.
          </p>
        </div>
      )}
    </section>
  );
}
