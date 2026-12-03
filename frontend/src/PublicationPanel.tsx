import React from 'react';
import {Edit} from './domain';
export function PublicationPanel({edit,title,change}:{edit:Edit;title:string;change:(p:Partial<Edit>)=>void}){
 const value=edit.publication||{title:'',hook:'',description:'',hashtags:''};
 const patch=(key:string,text:string)=>change({publication:{...value,[key]:text}});
 return <section><h3>Pacote de publicação</h3><p>Prepare o texto para acompanhar o vídeo. Estes campos são salvos com histórico e entregues em um arquivo de publicação na exportação.</p>
 <label>Título de publicação<input value={value.title} placeholder={title} maxLength={160} onChange={e=>patch('title',e.target.value)}/></label>
 <label>Gancho<input value={value.hook} maxLength={300} onChange={e=>patch('hook',e.target.value)}/></label>
 <label>Descrição<textarea value={value.description} maxLength={5000} onChange={e=>patch('description',e.target.value)}/></label>
 <label>Hashtags<input value={value.hashtags} maxLength={1000} onChange={e=>patch('hashtags',e.target.value)}/></label>
 <p className="small muted">O título do corte é usado quando o título de publicação está vazio. Os textos manuais são preservados ao gerar novas sugestões de cortes.</p></section>;
}
