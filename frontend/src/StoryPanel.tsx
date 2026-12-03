import React,{useState} from 'react';
import {api,Project,Block,stamp} from './domain';
import {Doc} from './interaction';
type Context={segments:{id:number;start:number;end:number;text:string}[];proposal:{start:number;end:number;reason:string};captions:Block[]};
export function StoryPanel({project,doc,change,seek}:{project:Project;doc:Doc;change:(d:Doc)=>void;seek:(t:number)=>void}){
 const [context,setContext]=useState<Context|null>(null),[error,setError]=useState('');
 return <section><h3>Fechar a história</h3><p>Ouça o que vem antes e depois. Confira se o corte apresenta o assunto e entrega um desfecho.</p>
 <button onClick={()=>{setError('');void api<Context>(`/projects/${project.id}/clips/${doc.cut.id}/story-context`).then(setContext).catch(e=>setError(e.message));}}>Consultar contexto da fala</button>
 {error&&<p role="alert">{error}</p>}{context&&<><p className="small muted">Sugestão mecânica pelos blocos da transcrição. Não é avaliação semântica de IA.</p>
 <div className="story-context">{context.segments.map(s=><button key={s.id} onClick={()=>seek(s.start)} aria-label={`Ouvir fala em ${stamp(s.start)}`}><small>{stamp(s.start)} → {stamp(s.end)}</small><span>{s.text}</span></button>)}</div>
 {context.segments.length>0?<><p>{context.proposal.reason}</p><strong>{stamp(context.proposal.start)} → {stamp(context.proposal.end)}</strong>
 <button disabled={!!doc.edit.assembly?.length} onClick={()=>{const next=structuredClone(doc);next.cut.start=context.proposal.start;next.cut.end=context.proposal.end;next.edit.captions.push(...context.captions.filter(b=>!next.edit.captions.some(old=>old.id===b.id||old.start<b.end&&old.end>b.start)));change(next);}}>Aplicar limites sugeridos</button>
 {!!doc.edit.assembly?.length&&<p>Revise os limites antes de montar trechos internos, ou restaure a montagem para aplicar esta sugestão.</p>}</>:<p>Este projeto não tem fala transcrita nesse intervalo. Ajuste os limites manualmente.</p>}</>}
 </section>;
}
