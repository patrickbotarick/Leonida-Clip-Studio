import React,{useState} from 'react';
import {Edit,Project,stamp,TitleLayer} from './domain';
import {CaptionAppearance} from './CaptionAppearance';

export function TextLayers({project,edit,start,end,at,change,refresh,selected,select}:{project:Project;edit:Edit;start:number;end:number;at:number;change:(p:Partial<Edit>)=>void;refresh:()=>void;selected:string;select:(id:`text:${string}`)=>void}) {
  const texts=edit.texts||[],item=texts.find(t=>`text:${t.id}`===selected);
  const [error,setError]=useState('');
  function patch(value:Partial<TitleLayer>){if(item)change({texts:texts.map(t=>t.id===item.id?{...t,...value}:t)});}
  function add(copy?:TitleLayer) {
    if(texts.length>=100){setError('Limite de 100 textos.');return;}
    const id=crypto.randomUUID(),begin=Math.max(start,Math.min(end-.05,at));
    change({texts:[...texts,{...edit.title_layer,...copy,id,enabled:true,text:copy?.text||'Seu texto',start:begin,end:Math.min(end,begin+3),y:copy?.y??.5,karaoke:false}]});select(`text:${id}`);
  }
  return <section><h3>Textos independentes</h3><button onClick={()=>add()}>Adicionar texto no cursor</button>
    <div className="camera-points">{texts.map(t=><button key={t.id} aria-pressed={item?.id===t.id} onClick={()=>select(`text:${t.id}`)}>{t.text||'Texto'} · {stamp(t.start-start)}–{stamp(t.end-start)}</button>)}</div>
    {item&&<><label>Texto<textarea value={item.text} maxLength={1000} onChange={e=>patch({text:e.target.value})}/></label>
      <label>Entrada no clipe (s)<input type="number" min={0} max={item.end-start-.05} step={.1} value={item.start-start} onChange={e=>patch({start:Math.max(start,Math.min(item.end-.05,start+ +e.target.value))})}/></label>
      <label>Saída no clipe (s)<input type="number" min={item.start-start+.05} max={end-start} step={.1} value={item.end-start} onChange={e=>patch({end:Math.max(item.start+.05,Math.min(end,start+ +e.target.value))})}/></label>
      <label className="check"><input type="checkbox" checked={item.enabled} onChange={e=>patch({enabled:e.target.checked})}/>Mostrar texto</label>
      <CaptionAppearance key={item.id} title project={project} edit={{...edit,title_layer:item}} change={p=>{if(p.title_layer)patch(p.title_layer);}} refresh={refresh}/>
      {error&&<p role="alert">{error}</p>}<div className="inline-actions"><button onClick={()=>{if(texts.length>=100){setError('Limite de 100 textos.');return;}add(item);}}>Duplicar texto</button><button onClick={()=>change({texts:texts.filter(t=>t.id!==item.id)})}>Remover texto</button></div>
    </>}
  </section>;
}
