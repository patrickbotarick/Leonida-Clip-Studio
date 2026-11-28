import React, { useRef, useState } from "react";
import { Dialog } from "./Dialogs";
import { RegionPicker } from "./Editor";
import { Edit, Layout, Project, Region, clamp, stamp } from "./domain";
import { Composition } from "./Composition";

export function FrameDialog({
  project,
  edit,
  at,
  close,
  confirm,
}: {
  project: Project;
  edit: Edit;
  at: number;
  close: () => void;
  confirm: (layout: Layout) => void;
}) {
  const [draft, setDraft] = useState(() => structuredClone(edit.layout)),
    [selected, setSelected] = useState<"webcam" | "gameplay">("webcam"),
    [time, setTime] = useState(at),
    [zoom, setZoom] = useState(1);
  const before = useRef(draft),
    region = draft[selected];
  const patch = (r: Region) => setDraft((v) => ({ ...v, [selected]: r }));
  return (
    <Dialog
      title="Selecionar regiões em área ampliada"
      close={close}
      className="frame-dialog"
    >
      <div className="frame-workspace">
        <section>
          <div className="inline-actions">
            <button
              aria-pressed={selected === "webcam"}
              onClick={() => setSelected("webcam")}
            >
              Webcam · ciano
            </button>
            <button
              aria-pressed={selected === "gameplay"}
              onClick={() => setSelected("gameplay")}
            >
              Gameplay · rosa
            </button>
            <label>
              Zoom visual
              <input
                type="range"
                min="1"
                max="3"
                step=".1"
                value={zoom}
                onChange={(e) => setZoom(+e.target.value)}
              />
            </label>
          </div>
          <p className="small muted">
            Arraste para criar/mover; alça para redimensionar. O zoom e a
            rolagem horizontal/vertical só mudam o visualizador.
          </p>
          <div className="region-viewport">
            <div style={{ width: `${zoom * 100}%` }}>
              <RegionPicker
                source={`/api/projects/${project.id}/files/${project.preview}`}
                at={time}
                name={selected}
                region={region}
                other={draft[selected === "webcam" ? "gameplay" : "webcam"]}
                onBegin={() => {
                  before.current = structuredClone(draft);
                }}
                onEnd={() => {}}
                onCancel={() => setDraft(before.current)}
                onChange={patch}
              />
            </div>
          </div>
          <label>
            Frame representativo · {stamp(time)}
            <input
              aria-label="Frame representativo"
              type="range"
              min="0"
              max={project.meta?.duration ?? 0}
              step=".1"
              value={time}
              onChange={(e) => setTime(+e.target.value)}
            />
          </label>
        </section>
        <aside>
          <h3>{selected === "webcam" ? "Webcam" : "Gameplay"}</h3>
          {(["x", "y", "w", "h"] as const).map((k) => (
            <label key={k}>
              {{ x: "Posição X", y: "Posição Y", w: "Largura", h: "Altura" }[k]}{" "}
              (%)
              <input
                type="number"
                min={k === "w" || k === "h" ? 2 : 0}
                max="100"
                step=".1"
                value={Math.round((region?.[k] ?? 0) * 1000) / 10}
                onChange={(e) => {
                  const r = {
                    ...(region ?? {
                      x: 0,
                      y: 0,
                      w: 0.5,
                      h: 0.5,
                      fit: "contain" as const,
                    }),
                    [k]: +e.target.value / 100,
                  };
                  r.w = clamp(r.w, 0.02, 1);
                  r.h = clamp(r.h, 0.02, 1);
                  r.x = clamp(r.x, 0, 1 - r.w);
                  r.y = clamp(r.y, 0, 1 - r.h);
                  patch(r);
                }}
              />
            </label>
          ))}
          <p>
            {region
              ? `${Math.round(region.w * (project.meta?.width ?? 0))} × ${Math.round(region.h * (project.meta?.height ?? 0))} px`
              : "Região ainda não selecionada"}
          </p>
          <button
            onClick={() =>
              setDraft((v) => ({ ...v, [selected]: edit.layout[selected] }))
            }
          >
            Restaurar seleção
          </button>
          <div className="frame-composition">
            <Composition
              project={project}
              edit={{ ...edit, layout: draft }}
              at={time}
              video={null}
            />
          </div>
          <p className="small muted">
            Prévia ilustrativa da composição usa o poster. A seleção usa o frame
            escolhido no vídeo original.
          </p>
        </aside>
      </div>
      <footer>
        <button onClick={close}>Cancelar</button>
        <button
          className="primary"
          onClick={() => {
            confirm(draft);
            close();
          }}
        >
          Confirmar regiões
        </button>
      </footer>
    </Dialog>
  );
}
