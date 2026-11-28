import React, { useState } from "react";
import { Block, Edit, Project, stamp, uid, clamp } from "./domain";
import { FontPicker } from "./MediaTools";
export function CaptionPanel({
  project,
  cutId,
  start,
  end,
  at,
  edit,
  change,
  selected,
  select,
  seek,
  refresh,
}: {
  project: Project;
  cutId: string;
  start: number;
  end: number;
  at: number;
  edit: Edit;
  change: (v: Partial<Edit>) => void;
  selected: string;
  select: (id: string) => void;
  seek: (t: number) => void;
  refresh: () => void;
}) {
  const [tab, setTab] = useState("text"),
    [find, setFind] = useState(""),
    [replace, setReplace] = useState("");
  const block = edit.captions.find((b) => b.id === selected),
    index = edit.captions.findIndex((b) => b.id === selected),
    style = edit.caption_style;
  const update = (patch: Partial<Block>) =>
    change({
      captions: edit.captions.map((b) =>
        b.id === selected
          ? { ...b, ...patch, words: [], word_valid: false }
          : b,
      ),
    });
  const styled = (patch: Partial<Edit["caption_style"]>) =>
    change({ caption_style: { ...style, ...patch } });
  const add = () => {
    const id = uid(),
      s = clamp(at, start, end - 0.05);
    change({
      captions: [
        ...edit.captions,
        {
          id,
          start: s,
          end: Math.min(end, s + 2),
          text: "Nova legenda",
          words: [],
          word_valid: false,
        },
      ].sort((a, b) => a.start - b.start),
    });
    select(id);
    setTab("text");
  };
  return (
    <div className="caption-panel">
      <div className="segmented">
        <button aria-pressed={tab === "text"} onClick={() => setTab("text")}>
          Texto
        </button>
        <button aria-pressed={tab === "style"} onClick={() => setTab("style")}>
          Estilo
        </button>
      </div>
      {tab === "text" ? (
        <>
          <div className="caption-list" aria-label="Blocos de legenda">
            {edit.captions.map((b, i) => (
              <button
                key={b.id}
                className={`${b.id === selected ? "selected" : ""} ${b.start <= at && at < b.end ? "current" : ""}`}
                aria-label={`Selecionar legenda ${i + 1}`}
                aria-pressed={b.id === selected}
                onClick={() => {
                  select(b.id);
                  seek(b.start);
                }}
              >
                <time>{stamp(b.start - start)}</time>
                <span>{b.text}</span>
              </button>
            ))}
          </div>
          <button onClick={add}>Adicionar no cursor</button>
          {block ? (
            <section className="caption-detail">
              <strong>Legenda {index + 1}</strong>
              <label>
                Texto selecionado
                <textarea
                  rows={3}
                  value={block.text}
                  onChange={(ev) => update({ text: ev.target.value })}
                />
              </label>
              <div className="two-col">
                <label>
                  Entrada no clipe (s)
                  <input
                    type="number"
                    step=".01"
                    value={+(block.start - start).toFixed(3)}
                    onChange={(ev) =>
                      update({
                        start: clamp(
                          start + Number(ev.target.value),
                          0,
                          block.end - 0.01,
                        ),
                      })
                    }
                  />
                </label>
                <label>
                  Saída no clipe (s)
                  <input
                    type="number"
                    step=".01"
                    value={+(block.end - start).toFixed(3)}
                    onChange={(ev) =>
                      update({
                        end: clamp(
                          start + Number(ev.target.value),
                          block.start + 0.01,
                          project.meta!.duration,
                        ),
                      })
                    }
                  />
                </label>
              </div>
              <small>
                Original {stamp(block.start)} → {stamp(block.end)} ·{" "}
                {block.word_valid
                  ? "palavras alinhadas"
                  : "temporização por bloco"}
              </small>
              <div className="inline-actions">
                <button
                  disabled={block.text.length < 2}
                  onClick={() => {
                    const time =
                      block.start < at && at < block.end
                        ? at
                        : (block.start + block.end) / 2;
                    let split = block.text.indexOf(
                      " ",
                      Math.floor(block.text.length / 2),
                    );
                    if (split < 0) split = Math.floor(block.text.length / 2);
                    const id = uid();
                    change({
                      captions: edit.captions.flatMap((b) =>
                        b.id === selected
                          ? [
                              {
                                ...b,
                                end: time,
                                text: b.text.slice(0, split).trimEnd(),
                                words: [],
                                word_valid: false,
                              },
                              {
                                ...b,
                                id,
                                start: time,
                                text: b.text.slice(split).trimStart(),
                                words: [],
                                word_valid: false,
                              },
                            ]
                          : [b],
                      ),
                    });
                  }}
                >
                  Dividir
                </button>
                <button
                  disabled={index >= edit.captions.length - 1}
                  onClick={() => {
                    const next = edit.captions[index + 1];
                    change({
                      captions: edit.captions.flatMap((b, i) =>
                        i === index
                          ? [
                              {
                                ...b,
                                end: Math.max(b.end, next.end),
                                text: b.text + "\n" + next.text,
                                words: [],
                                word_valid: false,
                              },
                            ]
                          : i === index + 1
                            ? []
                            : [b],
                      ),
                    });
                  }}
                >
                  Unir
                </button>
                <button
                  onClick={() => {
                    change({
                      captions: edit.captions.filter((b) => b.id !== selected),
                    });
                    select("");
                  }}
                >
                  Remover
                </button>
              </div>
            </section>
          ) : (
            <p className="muted">
              Selecione um bloco na lista ou na timeline para editar.
            </p>
          )}
          <details>
            <summary>Buscar e substituir</summary>
            <label>
              Buscar texto
              <input value={find} onChange={(ev) => setFind(ev.target.value)} />
            </label>
            <label>
              Substituir por
              <input
                value={replace}
                onChange={(ev) => setReplace(ev.target.value)}
              />
            </label>
            <button
              disabled={!find || !block}
              onClick={() =>
                update({ text: block!.text.split(find).join(replace) })
              }
            >
              Substituir no selecionado
            </button>
            <button
              disabled={!find}
              onClick={() =>
                change({
                  captions: edit.captions.map((b) =>
                    b.text.includes(find)
                      ? {
                          ...b,
                          text: b.text.split(find).join(replace),
                          words: [],
                          word_valid: false,
                        }
                      : b,
                  ),
                })
              }
            >
              Substituir em todos
            </button>
          </details>
          <a href={`/api/projects/${project.id}/clips/${cutId}/captions.srt`}>
            Baixar SRT corrigido salvo
          </a>
        </>
      ) : (
        <>
          <div className="caption-presets">
            {[
              ["Branco", "#FFFFFF"],
              ["Ciano", "#39D7E8"],
              ["Amarelo", "#FFC857"],
            ].map(([name, color]) => (
              <button
                key={name}
                onClick={() =>
                  styled({
                    color: "#FFFFFF",
                    highlight: color,
                    outline: 3,
                    outline_color: "#10131A",
                  })
                }
              >
                {name}
              </button>
            ))}
          </div>
          <FontPicker
            project={project}
            value={style.font}
            onChange={(font) => styled({ font })}
            refresh={refresh}
          />
          <div className="two-col">
            {(["color", "highlight", "outline_color"] as const).map((key) => (
              <label key={key}>
                {
                  {
                    color: "Texto",
                    highlight: "Destaque",
                    outline_color: "Contorno",
                  }[key]
                }
                <input
                  type="color"
                  value={style[key]}
                  onChange={(ev) => styled({ [key]: ev.target.value })}
                />
              </label>
            ))}
          </div>
          {(
            ["size", "x", "y", "width", "lines", "outline", "margin"] as const
          ).map((key) => (
            <label key={key}>
              {
                {
                  size: "Tamanho",
                  x: "Posição X",
                  y: "Posição Y",
                  width: "Largura",
                  lines: "Linhas",
                  outline: "Espessura do contorno",
                  margin: "Margem de guia",
                }[key]
              }
              <input
                type="number"
                min={
                  key === "size"
                    ? 20
                    : key === "lines"
                      ? 1
                      : key === "width"
                        ? 0.2
                        : key === "margin"
                          ? 0.02
                          : key === "x" || key === "y"
                            ? 0.1
                            : 0
                }
                max={
                  key === "size"
                    ? 100
                    : key === "lines"
                      ? 4
                      : key === "outline"
                        ? 8
                        : key === "margin"
                          ? 0.15
                          : 0.9
                }
                step={["size", "lines", "outline"].includes(key) ? 1 : 0.01}
                key={`${key}:${style[key]}`}
                defaultValue={style[key]}
                onBlur={(ev) => {
                  const input = ev.currentTarget;
                  if (input.value !== "" && input.validity.valid)
                    styled({ [key]: +input.value });
                  else input.value = String(style[key]);
                }}
              />
            </label>
          ))}
          <label>
            Fundo
            <select
              value={
                !style.background
                  ? "none"
                  : style.background_opacity === 1
                    ? "solid"
                    : "semi"
              }
              onChange={(ev) =>
                styled({
                  background: ev.target.value !== "none",
                  background_opacity: ev.target.value === "solid" ? 1 : 0.5,
                })
              }
            >
              <option value="none">Sem fundo</option>
              <option value="solid">Sólido</option>
              <option value="semi">Semitransparente</option>
            </select>
          </label>
          {style.background && (
            <label>
              Opacidade do fundo (%)
              <input
                type="range"
                min="0"
                max="100"
                value={style.background_opacity * 100}
                onChange={(ev) =>
                  styled({ background_opacity: +ev.target.value / 100 })
                }
              />
            </label>
          )}
          <fieldset>
            <legend>Animação por bloco</legend>
            <label>
              Preset
              <select
                value={style.animation ?? "none"}
                onChange={(e) =>
                  styled({
                    animation: e.target.value as
                      "none" | "fade" | "pop" | "rise",
                  })
                }
              >
                <option value="none">Sem animação</option>
                <option value="fade">Fade de entrada/saída</option>
                <option value="pop">Pop discreto</option>
                <option value="rise">Subida curta</option>
              </select>
            </label>
            <label>
              Duração (s)
              <input
                type="number"
                min=".05"
                max=".6"
                step=".01"
                value={style.animation_duration ?? 0.18}
                onChange={(e) =>
                  styled({
                    animation_duration: clamp(+e.target.value, 0.05, 0.6),
                  })
                }
              />
            </label>
            <label>
              Intensidade
              <input
                type="range"
                min="0"
                max="1"
                step=".05"
                value={style.animation_intensity ?? 0.5}
                onChange={(e) =>
                  styled({ animation_intensity: +e.target.value })
                }
              />
            </label>
            <p className="small muted">
              Render final por ASS/libass. Navegador aproximado; confira no
              render fiel. Destaque por palavra é usado com Sem animação e
              alinhamento válido.
            </p>
          </fieldset>
          <label className="check">
            <input
              type="checkbox"
              checked={style.karaoke}
              onChange={(ev) => styled({ karaoke: ev.target.checked })}
            />
            Destacar palavra quando alinhamento for válido
          </label>
          <p className="small muted">
            O estilo é deste corte. Editar texto ou tempos invalida o
            alinhamento do bloco; não são inventados tempos por palavra.
          </p>
        </>
      )}
    </div>
  );
}
