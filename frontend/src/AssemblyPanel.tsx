import React,{useState} from 'react';
import {Edit,SourceSpan,stamp} from './domain';
import {sourceSpans,assemblyDuration} from './assembly';

export function AssemblyPanel({edit,start,end,at,change,seek}:{edit:Edit;start:number;end:number;at:number;change:(p:Partial<Edit>)=>void;seek:(at:number)=>void}) {
  const parts=sourceSpans(edit,start,end),[error,setError]=useState('');
  function update(parts:SourceSpan[]){change({assembly:parts});setError('');}
  function split(){
    const i=parts.findIndex(p=>p.start+.05<at && at<p.end-.05);
    if(i<0){setError('Posicione o cursor dentro de um trecho mantido, longe das bordas.');return;}
    const p=parts[i];update([...parts.slice(0,i),{...p,end:at},{...p,id:crypto.randomUUID(),start:at},...parts.slice(i+1)]);
  }
  return <section className="assembly-panel"><h3>Montagem do vídeo principal</h3>
    <p>Divida no cursor e remova partes internas. A ordem abaixo define a saída. Legendas, câmera e camadas acompanham o conteúdo do original.</p>
    <strong>Duração final: {stamp(assemblyDuration(parts))}</strong>
    <div className="inline-actions"><button onClick={split}>Dividir no cursor</button><button onClick={()=>change({assembly:[]})}>Restaurar vídeo inteiro</button></div>
    {error&&<p role="alert">{error}</p>}
    {parts.map((p,i)=><div className="assembly-part" key={p.id}><button onClick={()=>seek(p.start)}>{i+1}. {stamp(p.start-start)} → {stamp(p.end-start)}</button><small>{stamp(p.end-p.start)}</small>
      <div className="inline-actions"><button aria-label={`Mover trecho ${i+1} antes`} disabled={!i} onClick={()=>{const next=[...parts];[next[i-1],next[i]]=[next[i],next[i-1]];update(next);}}>↑</button><button aria-label={`Mover trecho ${i+1} depois`} disabled={i===parts.length-1} onClick={()=>{const next=[...parts];[next[i],next[i+1]]=[next[i+1],next[i]];update(next);}}>↓</button><button disabled={parts.length===1} onClick={()=>update(parts.filter(x=>x.id!==p.id))}>Remover trecho {i+1}</button></div>
    </div>)}
    <p className="small muted">A régua mantém os tempos do original. A reprodução pula partes removidas e segue a ordem da montagem. Movimentos de câmera não exigem dividir o vídeo.</p>
  </section>;
}
