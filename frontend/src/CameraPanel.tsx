import React, { useState } from "react";
import { CameraPoint, Edit, Layout, stamp } from "./domain";
import { layoutAt } from "./motion";

export function CameraPanel({edit,at,start,end,change,seek}:{edit:Edit;at:number;start:number;end:number;change:(patch:Partial<Edit>)=>void;seek:(at:number)=>void}) {
  const points = [...(edit.camera || [])].sort((a,b)=>a.at-b.at);
  const [selected,setSelected] = useState("");
  const point = points.find(p=>p.id===selected);
  const [message,setMessage] = useState("");
  function add(label:string,layout:Layout) {
    const time = Math.max(start,Math.min(end,at));
    if(points.some(p=>Math.abs(p.at-time)<.001)) {setMessage("Já existe um ponto neste momento. Selecione-o para ajustar.");return;}
    const next:CameraPoint={id:crypto.randomUUID(),at:time,transition:.6,easing:"smooth",label,layout:structuredClone(layout)};
    change({camera:[...points,next]});setSelected(next.id);setMessage("");
  }
  function update(patch:Partial<CameraPoint>) {
    if(!point)return;
    if(patch.at !== undefined && points.some(p=>p.id!==point.id && Math.abs(p.at-patch.at!)<.001)) {setMessage("Já existe um ponto nesse momento.");return;}
    change({camera:points.map(p=>p.id===point.id?{...p,...patch}:p)});setMessage("");
  }
  function focus(kind:"webcam"|"gameplay") {
    const region=edit.layout[kind];
    if(!region){setMessage("Defina a região da webcam em Enquadramento antes de focá-la.");return;}
    add(kind==="webcam"?"Foco na webcam":"Foco na gameplay",{...edit.layout,kind:"fill",gameplay:region,zoom:1,pan_x:.5,pan_y:.5});
  }
  return <section className="camera-panel"><h3>Câmera e movimento</h3>
    <p>Posicione o cursor e salve um enquadramento. A transição chega ao ponto no tempo indicado. Trocas de composição são diretas.</p>
    <div className="camera-actions"><button onClick={()=>add("Posição atual",layoutAt(edit,at))}>Adicionar ponto no cursor</button><button onClick={()=>focus("webcam")}>Focar webcam</button><button onClick={()=>focus("gameplay")}>Focar gameplay</button><button onClick={()=>add("Composição original",edit.layout)}>Voltar à composição original</button></div>
    {message && <p role="status">{message}</p>}
    <div className="camera-points">{points.map(p=><button key={p.id} aria-pressed={selected===p.id} onClick={()=>{setSelected(p.id);seek(p.at);}}>{stamp(Math.max(0,p.at-start))} · {p.label}{p.at<start||p.at>end?" · fora do trecho":""}</button>)}</div>
    {point && <><label>Nome<input value={point.label} maxLength={100} onChange={e=>update({label:e.target.value})}/></label>
      <label>Momento no clipe (s)<input type="number" min={0} max={end-start} step={.1} value={+(point.at-start).toFixed(3)} onChange={e=>update({at:Math.max(start,Math.min(end,start+ +e.target.value))})}/></label>
      <label>Transição<select value={point.easing} onChange={e=>update({easing:e.target.value as CameraPoint['easing']})}><option value="smooth">Suave</option><option value="linear">Velocidade constante</option><option value="cut">Troca direta</option></select></label>
      <label>Duração de chegada (s)<input type="number" min={0} max={30} step={.1} value={point.transition} onChange={e=>update({transition:Math.max(0,Math.min(30,+e.target.value))})}/></label>
      {(['zoom','pan_x','pan_y'] as const).map((key,i)=><label key={key}>{['Zoom','Posição horizontal','Posição vertical'][i]}<input type="range" min={key==='zoom'?1:0} max={key==='zoom'?4:1} step={.01} value={point.layout[key]} onChange={e=>update({layout:{...point.layout,[key]:+e.target.value,kind:'fill'}})}/><output>{point.layout[key].toFixed(2)}</output></label>)}
      <button onClick={()=>{change({camera:points.filter(p=>p.id!==point.id)});setSelected("");}}>Remover ponto</button>
    </>}
    {!points.length && <p className="muted">O enquadramento original é mantido até você adicionar movimentos.</p>}
  </section>;
}
