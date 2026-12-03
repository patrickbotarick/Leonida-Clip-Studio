import React from 'react';
import {Project,stamp} from './domain';
export function EpisodeMap({project,open}:{project:Project;open:(id:string)=>void}){
 const duration=project.meta?.duration||1;
 return <section className="episode-map panel" aria-label="Mapa dos cortes no vídeo original"><h3>Mapa do episódio</h3><p className="small muted">Posição no original · clique para revisar. Verde aprovado, cinza descartado e dourado pendente.</p>
 <div className="episode-ruler"><span>00:00</span><span>{stamp(duration)}</span></div>
 <div className="episode-bars">{project.suggestions.map(c=><div className="episode-lane" key={c.id}><button className={`episode-cut ${c.status}`} style={{marginLeft:`${c.start/duration*100}%`,width:`${Math.max(.6,(c.end-c.start)/duration*100)}%`}} title={`${c.title} · ${stamp(c.start)} → ${stamp(c.end)}`} aria-label={`Revisar ${c.title}`} onClick={()=>open(c.id)}/></div>)}</div></section>;
}
