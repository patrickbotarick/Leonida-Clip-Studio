import React, { useEffect, useState } from "react";
import { api, CaptionStyle, Edit, Project, clamp } from "./domain";
import { FontPicker, useProjectFont } from "./MediaTools";
import { useCaptionPlan } from "./CaptionLayout";

export function CaptionAppearance({
  project,
  edit,
  change,
  refresh,
  title = false,
}: {
  title?: boolean;
  project: Project;
  edit: Edit;
  change: (p: Partial<Edit>) => void;
  refresh: () => void;
}) {
  const style = (title ? edit.title_layer : edit.caption_style) as CaptionStyle,
    [group, setGroup] = useState("type"),
    [presets, setPresets] = useState<
      { id: string; name: string; style: CaptionStyle }[]
    >([]),
    [presetName, setPresetName] = useState(""),
    [error, setError] = useState(""),
    [faces, setFaces] = useState<{ bold: boolean; italic: boolean }[]>([]);
  const { plan, error: layoutError } = useCaptionPlan(project, edit),
    fontError = useProjectFont(project, style.font, style.bold, style.italic);
  const patch = (p: Partial<CaptionStyle>) =>
    title
      ? change({
          title_layer: {
            ...edit.title_layer,
            ...p,
            enabled: edit.title_layer.enabled,
            text: edit.title_layer.text,
            start: edit.title_layer.start,
            end: edit.title_layer.end,
          },
        })
      : change({ caption_style: { ...style, ...p } });
  const load = () =>
    void api<typeof presets>(title ? "/title-presets" : "/caption-presets")
      .then(setPresets)
      .catch((e) => setError(e.message));
  useEffect(load, []);
  useEffect(() => {
    api<typeof faces>(
      `/projects/${project.id}/font-options?family=${encodeURIComponent(style.font)}`,
    )
      .then(setFaces)
      .catch((e) => setError(e.message));
  }, [style.font, project.id]);
  const number = (
    key: keyof CaptionStyle,
    label: string,
    min: number,
    max: number,
    step = 0.01,
    fallback = 0,
  ) => (
    <label key={key}>
      {label}
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={Number(style[key] ?? fallback)}
        onChange={(e) => patch({ [key]: clamp(+e.target.value, min, max) })}
      />
    </label>
  );
  const color = (key: keyof CaptionStyle, label: string, fallback: string) => (
    <label key={key}>
      {label}
      <input
        type="color"
        value={String(style[key] ?? fallback)}
        onChange={(e) => patch({ [key]: e.target.value })}
      />
    </label>
  );
  return (
    <>
      <p className="small muted">
        Escopo: corte inteiro. Palavras e tempos permanecem iguais. O estilo de
        outros cortes não é alterado.
      </p>
      <nav className="caption-tabs">
        {[
          ["type", "Tipografia"],
          ["colors", "Cores e fundo"],
          ["position", "Posição e quebra"],
          ["animation", "Animação"],
          ["presets", "Presets"],
        ].map(([k, n]) => (
          <button
            key={k}
            aria-pressed={group === k}
            onClick={() => setGroup(k)}
          >
            {n}
          </button>
        ))}
      </nav>
      {(error || layoutError || fontError) && (
        <p role="alert" className="warning">
          {error || layoutError || fontError}
        </p>
      )}
      {plan?.warnings.map((w) => (
        <p className="warning" role="alert" key={w}>
          {w}
        </p>
      ))}
      {plan && (
        <p className="small">
          {title ? plan.title_pages?.length : plan.pages.length}{" "}
          {title ? "plano completo do título" : "páginas"} ·{" "}
          {title
            ? "texto integral no intervalo definido"
            : plan.pages.some((p) => p.approximate)
              ? "há temporização aproximada editável por bloco"
              : "páginas com tempos reais das palavras"}
        </p>
      )}
      {group === "type" && (
        <>
          <FontPicker
            project={project}
            value={style.font}
            onChange={(font) => patch({ font, bold: false, italic: false })}
            refresh={refresh}
          />
          {number("size", "Tamanho", 20, 100, 1, 54)}
          <label className="check">
            <input
              type="checkbox"
              checked={style.bold ?? false}
              disabled={
                !faces.some(
                  (f) => f.bold === !style.bold && f.italic === !!style.italic,
                )
              }
              onChange={(e) => patch({ bold: e.target.checked })}
            />
            Negrito · face real
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={style.italic ?? false}
              disabled={
                !faces.some(
                  (f) => f.italic === !style.italic && f.bold === !!style.bold,
                )
              }
              onChange={(e) => patch({ italic: e.target.checked })}
            />
            Itálico · face real
          </label>
          <p className="small muted">
            Opções indisponíveis estão desativadas; não simulamos peso ausente.
          </p>
          {number(
            "letter_spacing",
            "Espaçamento entre letras (px)",
            -2,
            12,
            0.1,
          )}
          {number(
            "line_spacing",
            "Espaçamento entre linhas",
            0.9,
            2,
            0.05,
            1.2,
          )}
          <label>
            Alinhamento
            <select
              value={style.align ?? "center"}
              onChange={(e) =>
                patch({ align: e.target.value as "left" | "center" | "right" })
              }
            >
              <option value="left">Esquerda</option>
              <option value="center">Centro</option>
              <option value="right">Direita</option>
            </select>
          </label>
        </>
      )}
      {group === "colors" && (
        <>
          {number("opacity", "Opacidade do texto", 0, 1, 0.01, 1)}
          {color("color", "Texto", "#FFFFFF")}
          {color("highlight", "Palavra destacada", "#FFC857")}
          {color("outline_color", "Contorno das letras", "#10131A")}
          {number("outline", "Espessura do contorno das letras", 0, 8, 1, 3)}
          <label>
            Fundo
            <select
              value={style.box_kind ?? "none"}
              onChange={(e) =>
                patch({
                  box_kind: e.target.value as CaptionStyle["box_kind"],
                  background: e.target.value !== "none",
                })
              }
            >
              <option value="none">Sem fundo</option>
              <option value="rectangle">Caixa retangular</option>
              <option value="rounded">Caixa com cantos arredondados</option>
              <option value="band">Faixa contínua</option>
            </select>
          </label>
          {style.box_kind !== "none" && (
            <>
              {color("box_color", "Preenchimento da caixa", "#10131A")}
              {number(
                "background_opacity",
                "Opacidade do fundo",
                0,
                1,
                0.05,
                1,
              )}
              {color("box_border_color", "Borda da caixa", "#F4F0E8")}
              {number(
                "box_border",
                "Espessura da borda da caixa (px)",
                0,
                12,
                1,
              )}
              {number("padding_x", "Padding horizontal (px)", 0, 80, 1, 14)}
              {number("padding_y", "Padding vertical (px)", 0, 80, 1, 10)}
              {style.box_kind === "rounded" &&
                number("radius", "Raio dos cantos (px)", 0, 80, 1, 18)}
            </>
          )}
        </>
      )}
      {group === "position" && (
        <>
          <label>
            Linhas
            <select
              value={style.lines}
              onChange={(e) => patch({ lines: +e.target.value })}
            >
              <option value="1">Uma linha</option>
              <option value="2">Duas linhas</option>
            </select>
          </label>
          {number("width", "Largura da caixa (0–1)", 0.2, 0.9, 0.01, 0.8)}
          {number("x", "Posição X (0–1)", 0.1, 0.9, 0.01, 0.5)}
          {number("y", "Posição Y (0–1)", 0.1, 0.9, 0.01, 0.82)}
          {number("margin", "Margens (0–1)", 0.02, 0.15, 0.01, 0.05)}
          <label className="check">
            <input
              type="checkbox"
              checked={style.auto_size ?? true}
              onChange={(e) => patch({ auto_size: e.target.checked })}
            />
            {title
              ? "Ajustar título completo ao limite de linhas"
              : "Ajustar automaticamente somente palavras que não cabem"}
          </label>
          {title && number("lines", "Limite de linhas do título", 1, 12, 1, 4)}
          {number("min_size", "Limite mínimo do ajuste (px)", 12, 100, 1, 24)}
          <p className="small muted">
            Não partimos palavras. O limite de tamanho e avisos são respeitados
            no render; ajuste a caixa quando necessário.
          </p>
        </>
      )}
      {group === "animation" && (
        <>
          {(["animation_in", "animation_out"] as const).map((key) => (
            <label key={key}>
              {key === "animation_in" ? "Entrada" : "Saída"}
              <select
                value={style[key] ?? "none"}
                onChange={(e) =>
                  patch({
                    [key]: e.target.value,
                    animation: "none",
                    karaoke: false,
                  })
                }
              >
                {[
                  ["none", "Sem animação"],
                  ["slide-left", "Deslizar da esquerda"],
                  ["slide-right", "Deslizar da direita"],
                  ["mask-left", "Máscara da esquerda"],
                  ["mask-right", "Máscara da direita"],
                ].map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {number(
            "animation_distance",
            "Distância do deslocamento (px)",
            0,
            1080,
            1,
            100,
          )}
          <p>
            Entradas e saídas laterais animam texto e caixa como uma unidade.
            Duração limitada à metade do intervalo.
          </p>
          <label>
            Preset de animação
            <select
              value={style.animation ?? "none"}
              onChange={(e) =>
                patch({
                  animation: e.target.value as CaptionStyle["animation"],
                  animation_in: "none",
                  animation_out: "none",
                })
              }
            >
              <option value="none">Sem animação</option>
              <option value="fade">Fade de entrada/saída</option>
              <option value="pop">Pop discreto</option>
              <option value="rise">Subida curta</option>
            </select>
          </label>
          {number("animation_duration", "Duração (s)", 0.05, 0.6, 0.01, 0.18)}
          {number("animation_intensity", "Intensidade", 0, 1, 0.05, 0.5)}
          <label className="check">
            <input
              type="checkbox"
              checked={style.karaoke}
              onChange={(e) => patch({ karaoke: e.target.checked })}
            />
            Destacar palavra com alinhamento válido
          </label>
          <p className="small muted">
            Destaque por palavra é suportado com Sem animação; outros presets
            animam o texto por página, com caixa estável (fade também anima a
            caixa). Render fiel é a referência.
          </p>
        </>
      )}
      {group === "presets" && (
        <>
          <div className="caption-preset-grid">
            {presets.map((p) => (
              <button key={p.id} onClick={() => patch(p.style)}>
                <span
                  style={{
                    fontFamily: p.style.font,
                    fontWeight: p.style.bold ? 700 : 400,
                    fontStyle: p.style.italic ? "italic" : "normal",
                    fontSize: 18,
                    color: p.style.color,
                    background:
                      p.style.box_kind !== "none"
                        ? p.style.box_color
                        : "transparent",
                    borderRadius: p.style.box_kind === "rounded" ? 12 : 0,
                    padding: 10,
                    display: "block",
                  }}
                >
                  Seu momento. Seu{" "}
                  <span
                    style={{
                      color: p.style.karaoke
                        ? p.style.highlight
                        : p.style.color,
                    }}
                  >
                    corte.
                  </span>
                </span>
                {p.name}
                <small>
                  {" "}
                  {p.style.font} · {p.style.lines} linha(s) ·{" "}
                  {p.style.animation ?? "none"}
                </small>
              </button>
            ))}
          </div>
          <label>
            Nome do preset
            <input
              maxLength={80}
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
            />
          </label>
          <button
            disabled={!presetName.trim()}
            onClick={() =>
              void api(title ? "/title-presets" : "/caption-presets", {
                name: presetName,
                style,
              })
                .then(() => {
                  load();
                  setPresetName("");
                })
                .catch((e) => setError(e.message))
            }
          >
            {title ? "Salvar preset de título" : "Salvar preset de legenda"}
          </button>
        </>
      )}
    </>
  );
}
