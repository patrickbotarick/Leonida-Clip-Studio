import React, { useState } from "react";
import { api, Project } from "./domain";

export function QuickSetup({ project, busy, refresh, complete }: {
  project: Project; busy: boolean; refresh: () => Promise<void>; complete: () => void;
}) {
  const storage = `leonida-quick-${project.id}`;
  const [values, setValues] = useState(() => {
    try { return JSON.parse(localStorage.getItem(storage) || "null") || { track: "", model: "base", profile: "Gameplay", count: 5, target: 60 }; }
    catch { return { track: "", model: "base", profile: "Gameplay", count: 5, target: 60 }; }
  });
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [models,setModels]=useState<string[]>([]),[modelStatus,setModelStatus]=useState('');
  function change(patch: Record<string, unknown>) {
    const next = { ...values, ...patch }; setValues(next); localStorage.setItem(storage, JSON.stringify(next));
  }
  return <section className="quick-setup panel">
    <div className="eyebrow">DO ORIGINAL À PRIMEIRA SELEÇÃO</div>
    <h2>Prepare. Gere. Escolha seus momentos.</h2>
    <p>Configuração rápida com processamento local. A análise básica usa fala e áudio; você revisa o resultado.</p>
    {!project.meta ? <p role="status">Preparando o vídeo… A configuração aparece ao concluir a inspeção.</p> : <>
      <div className="quick-fields">
        <label>Faixa de fala<select value={values.track} onChange={e => change({ track: e.target.value })}>
          <option value="">Escolha após ouvir a prévia</option>
          {project.meta.audio.map(t => <option key={t.index} value={t.index}>Faixa {t.index} · {t.tags.title || t.tags.handler_name || `${t.channels} canais`}</option>)}
        </select></label>
        <label>Modelo local<select value={values.model} onChange={e => change({ model: e.target.value })}>
          {["tiny", "base", "small", "medium", "large-v3"].map(m => <option key={m}>{m}</option>)}
        </select></label>
        <label>Conteúdo<select value={values.profile} onChange={e => change({ profile: e.target.value })}>
          {["Gameplay", "Comentário", "Geral"].map(m => <option key={m}>{m}</option>)}
        </select></label>
        <label>Até quantos cortes<input type="number" min={1} max={20} value={values.count} onChange={e => change({ count: +e.target.value })}/></label>
        <label>Duração alvo<select value={values.target} onChange={e => change({ target: +e.target.value })}>
          {[30, 60, 90, 120].map(n => <option key={n} value={n}>{n} segundos</option>)}
        </select></label>
      </div>
      <details><summary>Avaliação contextual local · opcional</summary><p>Use um modelo já instalado no Ollama para avaliar candidatos pela fala. Sem modelo, a seleção usa sinais de fala e áudio.</p>
      <button disabled={busy||sending} onClick={()=>{setModelStatus('Consultando…');void api<{available:boolean;models:string[];message?:string}>('/ollama').then(r=>{setModels(r.models);setModelStatus(r.available?'Modelos locais consultados.':r.message||'Ollama indisponível.');}).catch(e=>setModelStatus(e.message));}}>Consultar modelos instalados</button>
      <label>Modelo contextual<select value={values.ollama_model||''} onChange={e=>change({ollama_model:e.target.value})}><option value="">Somente sinais</option>{Array.from(new Set([...models,...(values.ollama_model?[values.ollama_model]:[])])).map(m=><option key={m}>{m}</option>)}</select></label><p role="status">{modelStatus}</p></details>
      {project.preview && <audio controls preload="none" src={`/api/projects/${project.id}/files/${project.preview}`} aria-label="Ouvir áudio da prévia"/>}
      <p className="small muted">O modo rápido não baixa modelos. Para instalar um modelo ou configurar contexto com Ollama, abra o modo completo. Transcrição existente será reutilizada.</p>
      {error && <p role="alert" className="alert error">{error}</p>}
      <div className="inline-actions"><button className="primary" disabled={busy || sending} onClick={async () => {
        setSending(true); setError("");
        try { await api(`/projects/${project.id}/quick-start`, { speech_track: values.track === "" ? null : +values.track, model: values.model, profile: values.profile, count: values.count, target: values.target, ollama_model:values.ollama_model||'' }); await refresh(); }
        catch(e) { setError((e as Error).message); } finally { setSending(false); }
      }}>{busy ? "Processando…" : "Preparar e gerar cortes"}</button><button onClick={complete}>Abrir controles completos</button></div>
    </>}
  </section>;
}
