import React,{useEffect,useState} from 'react';
import {api} from './domain';
export function McpSettings(){
  const [value,setValue]=useState<{config:string;tools:string[]} | null>(null),[message,setMessage]=useState('');
  useEffect(()=>{api<{config:string;tools:string[]}>('/mcp/config').then(setValue).catch(e=>setMessage(e.message));},[]);
  return <section className="panel settings-content"><h2>Assistência pelo Codex · MCP local</h2>
    <p>Abra o Leonida pelo inicializador e habilite o servidor no Codex. O assistente poderá consultar falas, editar cortes com histórico e pedir prévias. A renderização continua neste computador.</p>
    <p className="small muted">O MCP conecta ferramentas; ele não inclui um modelo no aplicativo. Ao pedir análise ao Codex, o conteúdo consultado entra no contexto desse serviço. Não há envio automático ao abrir o Leonida.</p>
    {value&&<><details><summary>Configuração para o Codex</summary><pre>{value.config}</pre><p>Adicione este bloco ao arquivo de configuração MCP do Codex e recarregue a conexão. A porta é descoberta pelo inicializador.</p></details>
      <button onClick={()=>{void navigator.clipboard.writeText(value.config).then(()=>setMessage('Configuração copiada.')).catch(()=>setMessage('Selecione e copie o bloco acima.'));}}>Copiar configuração MCP</button>
      <p className="small muted">{value.tools.length} ferramentas disponíveis · edição com versão, desfazer e refazer · exportação apenas de cortes aprovados.</p></>}
    {message&&<p role="status">{message}</p>}
  </section>;
}
