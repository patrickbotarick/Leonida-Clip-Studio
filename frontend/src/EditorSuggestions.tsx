import React from 'react';
import {Captions,Type,Scissors,Scan,Film,Volume2,Move,LayoutTemplate} from 'lucide-react';
import {Edit,stamp} from './domain';
import {sourceSpans,assemblyDuration} from './assembly';

export function EditorSuggestions({edit,start,end,open}:{edit:Edit;start:number;end:number;open:(name:string)=>void}) {
  const parts=sourceSpans(edit,start,end),duration=assemblyDuration(parts);
  const suggestions: {name:string;title:string;detail:string;icon:typeof Type}[]=[
    {name:'Estilo da legenda',title:'Mudar a legenda',detail:'Fonte, contraste, posição e animação.',icon:Captions},
    {name:'Corrigir texto',title:edit.captions.length?'Corrigir uma palavra':'Adicionar ou revisar legendas',detail:'Ajuste o texto e os tempos sem alterar o original.',icon:Type},
    {name:'Início e fim',title:'Mudar começo e fim',detail:'Inclua contexto ou deixe o corte mais direto.',icon:Scissors},
    {name:'Enquadramento',title:'Escolher o que aparece',detail:edit.layout.webcam?'Ajuste as regiões de webcam e gameplay.':'Defina a webcam e a área de gameplay no original.',icon:Scan},
    {name:'Movimento',title:edit.camera?.length?'Ajustar foco e movimento':'Criar foco, zoom e retorno',detail:'Mova a câmera dentro do mesmo clipe.',icon:Move},
    {name:'Montagem',title:'Cortar uma parte do meio',detail:'Divida, remova e organize trechos na mesma montagem.',icon:Film},
    {name:'História',title:'Fechar a história',detail:'Ouça o contexto e revise os limites da fala.',icon:Film},
    {name:'Publicação',title:'Preparar para publicar',detail:'Título, gancho, descrição e hashtags na exportação.',icon:Type},
    {name:'Textos',title:'Colocar texto no vídeo',detail:'Crie chamadas independentes com início, fim e aparência.',icon:Type},
    {name:'Vídeo adicional',title:'Adicionar imagem ou vídeo',detail:'Posicione mídias locais e formas em várias faixas.',icon:LayoutTemplate},
    {name:'Áudio',title:'Ajustar áudio e música',detail:'Volume, entrada, duração e fades.',icon:Volume2},
  ];
  return <section className="editor-suggestions"><div className="suggestions-intro"><div className="eyebrow">REVISÃO GUIADA</div><h3>O que você quer fazer?</h3><p>Escolha uma ação para abrir os controles. A reprodução continua disponível enquanto você ajusta.</p></div>
    {!edit.layout.webcam&&<p className="suggestion-note">Para um layout com câmera, comece definindo a região da webcam.</p>}
    {duration>90&&<p className="suggestion-note">Este corte tem mais de 90 segundos. Revise se o início e o desfecho sustentam essa duração.</p>}
    <div className="suggestion-cards">{suggestions.map(({name,title,detail,icon:Icon})=><button key={name} onClick={()=>open(name)}><span className="suggestion-icon"><Icon size={20}/></span><span><strong>{title}</strong><small>{detail}</small></span><span aria-hidden="true">→</span></button>)}</div>
    <details className="cut-facts"><summary>Detalhes do corte</summary><dl><dt>Duração final</dt><dd>{stamp(duration)}</dd><dt>Intervalo original</dt><dd>{stamp(start)} → {stamp(end)}</dd><dt>Trechos mantidos</dt><dd>{parts.length}</dd><dt>Blocos de legenda</dt><dd>{edit.captions.length}</dd><dt>Palavras nas legendas</dt><dd>{edit.captions.reduce((n,b)=>n+b.text.trim().split(/\s+/).filter(Boolean).length,0)}</dd><dt>Pontos de câmera</dt><dd>{edit.camera?.length||0}</dd><dt>Textos adicionais</dt><dd>{edit.texts?.length||0}</dd></dl></details>
    <p className="suggestions-help">Clique numa legenda na timeline para corrigir. Arraste suas bordas para ajustar o tempo. <kbd>Ctrl</kbd> + <kbd>Z</kbd> desfaz a última alteração salva.</p>
  </section>;
}
