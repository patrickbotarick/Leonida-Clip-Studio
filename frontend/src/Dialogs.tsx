import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, Cut, Edit, Project, stamp } from "./domain";
import { Composition } from "./Composition";
import { PlayerControls } from "./PlayerControls";
import { PreviewMixer } from "./MediaTools";
import {sourceSpans,assemblyDuration,outputTime,sourceTime} from './assembly';

export function Dialog({
  title,
  close,
  children,
  className = "",
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    document.querySelectorAll<HTMLMediaElement>("video,audio").forEach((m) => {
      if (!ref.current?.contains(m)) m.pause();
    });
    ref.current?.showModal();
    const dialog = ref.current;
    return () => {
      dialog
        ?.querySelectorAll<HTMLMediaElement>("video,audio")
        .forEach((m) => m.pause());
      previous?.focus();
    };
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      className={`work-dialog ${className}`}
      aria-label={title}
      onCancel={close}
    >
      <header>
        <h2>{title}</h2>
        <button onClick={close} aria-label="Fechar diálogo">
          Fechar
        </button>
      </header>
      {children}
    </dialog>,
    document.body,
  );
}

export function ClipReview({
  project,
  cuts: initialCuts,
  id,
  close,
  openEditor,
  review,
}: {
  project: Project;
  cuts: Cut[];
  id: string;
  close: () => void;
  openEditor: (c: Cut) => void;
  review: (c: Cut, status: string) => Promise<unknown>;
}) {
  // Keep the review queue stable when approving removes a card from a filtered gallery.
  const queue = useRef(initialCuts);
  const cuts = queue.current.map(
    (c) => project.suggestions.find((latest) => latest.id === c.id) ?? c,
  );
  const [current, setCurrent] = useState(id),
    [edit, setEdit] = useState<Edit | null>(null),
    [at, setAt] = useState(0),
    [playing, setPlaying] = useState(false),
    [error, setError] = useState(""),
    [monitor, setMonitor] = useState(1);
  const video = useRef<HTMLVideoElement>(null),
    extra = useRef<HTMLVideoElement>(null),
    media = useRef<Record<string, HTMLVideoElement | HTMLImageElement>>({});
  const spanIndex=useRef(0);
  const cut = cuts.find((c) => c.id === current) ?? cuts[0],
    index = cuts.findIndex((c) => c.id === cut.id);
  useEffect(() => {
    let gone = false;
    setEdit(null);
    setPlaying(false);
    api<{ edit: Edit }>(`/projects/${project.id}/clips/${cut.id}`)
      .then((d) => {
        if (!gone) {
          setEdit(d.edit);
          const first=sourceSpans(d.edit,cut.start,cut.end)[0]?.start??cut.start;
          spanIndex.current=0;setAt(first);
          if (video.current && video.current.readyState >= 1)
            video.current.currentTime = first;
        }
      })
      .catch((e) => setError(e.message));
    return () => {
      gone = true;
      video.current?.pause();
    };
  }, [current]);
  const seek = (t: number) => {
    if (video.current) {
      video.current.currentTime = Math.max(cut.start, Math.min(cut.end, t));
      setAt(video.current.currentTime);
      if(edit)spanIndex.current=Math.max(0,sourceSpans(edit,cut.start,cut.end).findIndex(p=>t>=p.start&&t<p.end));
    }
  };
  useEffect(()=>{
    if(!playing||!edit?.assembly?.length)return;
    let frame=0;const tick=()=>{
      const v=video.current,parts=sourceSpans(edit,cut.start,cut.end),p=parts[spanIndex.current];
      if(v&&!v.paused&&p&&v.currentTime>=p.end-.015){
        const next=parts[++spanIndex.current];
        if(next){v.currentTime=next.start;setAt(next.start);}else{v.pause();v.currentTime=p.end;setAt(p.end);return;}
      }
      frame=requestAnimationFrame(tick);
    };frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
  },[playing,edit,current]);
  const parts=edit?sourceSpans(edit,cut.start,cut.end):[];
  const assembled=!!edit?.assembly?.length;
  return (
    <Dialog
      title="Revisão ampliada do corte"
      close={close}
      className="review-dialog"
    >
      <div
        className="review-grid"
        onKeyDown={(e) => {
          if (
            (e.target as HTMLElement).closest(
              "input,textarea,select,[contenteditable]",
            )
          )
            return;
          if (e.key === "ArrowRight" && index < cuts.length - 1) {
            e.preventDefault();
            setCurrent(cuts[index + 1].id);
          }
          if (e.key === "ArrowLeft" && index > 0) {
            e.preventDefault();
            setCurrent(cuts[index - 1].id);
          }
        }}
      >
        <section className="review-media">
          {edit && (
            <>
              <Composition
                project={project}
                edit={edit}
                video={video.current}
                at={at}
                cutStart={cut.start}
                elementMedia={media.current}
              />
              <PreviewMixer
                project={project}
                edit={edit}
                cutStart={cut.start}
                at={at}
                playing={playing}
                monitor={monitor}
                source={video.current}
                extraRef={extra}
                elementMedia={media}
              />
            </>
          )}
          <video
            key={cut.id}
            ref={video}
            className="source-audio"
            src={`/api/projects/${project.id}/files/${project.preview}`}
            onLoadedMetadata={() => seek(parts[0]?.start??cut.start)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={e=>{const next=parts[spanIndex.current+1];if(assembled&&next){spanIndex.current++;e.currentTarget.currentTime=next.start;void e.currentTarget.play().catch(err=>setError(err.message));}}}
            onTimeUpdate={(e) => {
              setAt(e.currentTarget.currentTime);
              if (!assembled && e.currentTarget.currentTime >= cut.end) {
                e.currentTarget.pause();
                seek(cut.end);
              }
            }}
          />
          <PlayerControls
            key={cut.id}
            media={video}
            at={assembled?outputTime(parts,at):at}
            start={assembled?0:cut.start}
            end={assembled?assemblyDuration(parts):cut.end}
            seek={assembled?t=>seek(sourceTime(parts,t)):seek}
            monitor={monitor}
            setMonitor={setMonitor}
          />
          <small>
            Prévia aproximada do navegador · confira efeitos no render fiel ou
            na exportação final.
          </small>
        </section>
        <section className="review-information">
          <h3>{cut.title}</h3>
          {error && <p role="alert">{error}</p>}
          <p>{cut.rationale}</p>
          <p>
            Método efetivo:{" "}
            {cut.method === "ollama"
              ? "Avaliação contextual local"
              : "Sinais de fala/áudio"}
          </p>
          <h4>Prioridade de revisão: {cut.score.toFixed(0)}/100</h4>
          <details>
            <summary>Critérios detalhados</summary>
            <p>{cut.criteria}</p>
          </details>
          <p>
            Duração {stamp(cut.end - cut.start)} · Original {stamp(cut.start)} →{" "}
            {stamp(cut.end)}
          </p>
          <details>
            <summary>Transcrição e contexto do trecho</summary>
            <p>{edit?.captions.map((b) => b.text).join(" ") || cut.excerpt}</p>
          </details>
          <div className="inline-actions">
            <button
              onClick={() =>
                void review(cut, "approved").catch((e) => setError(e.message))
              }
            >
              Aprovar
            </button>
            <button
              onClick={() =>
                void review(cut, "discarded").catch((e) => setError(e.message))
              }
            >
              Descartar
            </button>
            <button
              className="primary"
              onClick={() => {
                close();
                openEditor(cut);
              }}
            >
              Abrir editor
            </button>
          </div>
          <nav>
            <button
              disabled={index === 0}
              onClick={() => setCurrent(cuts[index - 1].id)}
            >
              Corte anterior
            </button>
            <span>
              {index + 1}/{cuts.length}
            </span>
            <button
              disabled={index === cuts.length - 1}
              onClick={() => setCurrent(cuts[index + 1].id)}
            >
              Próximo corte
            </button>
          </nav>
        </section>
      </div>
    </Dialog>
  );
}

export function ExportReview({
  src,
  title,
  close,
  information,
}: {
  information?: React.ReactNode;
  src: string;
  title: string;
  close: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [at, setAt] = useState(0),
    [duration, setDuration] = useState(0),
    [monitor, setMonitor] = useState(1);
  return (
    <Dialog
      title={`Exportação final · ${title}`}
      close={close}
      className="export-review"
    >
      <div className="export-view-grid">
        <div className="export-media">
          <video
            ref={video}
            src={src}
            playsInline
            preload="metadata"
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
            onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
          />
          <PlayerControls
            media={video}
            at={at}
            start={0}
            end={duration}
            seek={(t) => {
              if (video.current) video.current.currentTime = t;
              setAt(t);
            }}
            monitor={monitor}
            setMonitor={(v) => {
              setMonitor(v);
              if (video.current) video.current.volume = v;
            }}
          />
        </div>
        <section className="review-information">
          <h3>{title}</h3>
          {information}
          <p>Arquivo MP4 exportado, sem aproximação da composição.</p>
        </section>
      </div>
    </Dialog>
  );
}

export function TitleTools({
  project,
  ids,
  refresh,
}: {
  project: Project;
  ids: string[];
  refresh: () => void;
}) {
  const [open, setOpen] = useState(false),
    [models, setModels] = useState<string[]>([]),
    [model, setModel] = useState(""),
    [error, setError] = useState("");
  return (
    <>
      <button
        disabled={!ids.length}
        onClick={() => {
          setOpen(true);
          api<{ models: string[] }>("/ollama")
            .then((r) => {
              setModels(r.models);
              setModel(r.models[0] ?? "");
            })
            .catch((e) => setError(e.message));
        }}
      >
        Gerar títulos {ids.length === 1 ? "deste corte" : "dos cortes"}
      </button>
      {open && (
        <Dialog
          title="Títulos descritivos por Ollama"
          close={() => setOpen(false)}
        >
          <p>
            Usa somente o texto dos cortes. Não retranscreve, não altera falas
            nem adiciona texto ao vídeo. Títulos manuais são preservados; a nova
            sugestão fica disponível para copiar/escolher.
          </p>
          {error && <p role="alert">{error}</p>}
          <label>
            Modelo local
            <select value={model} onChange={(e) => setModel(e.target.value)}>
              {models.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <button
            className="primary"
            disabled={!model}
            onClick={() => {
              void api(`/projects/${project.id}/titles`, {
                ids,
                model,
                device: localStorage.getItem("leonida-ollama-device") ?? "cpu",
              })
                .then(() => {
                  setOpen(false);
                  refresh();
                })
                .catch((e) => setError(e.message));
            }}
          >
            Gerar sem substituir títulos manuais
          </button>
        </Dialog>
      )}
    </>
  );
}
