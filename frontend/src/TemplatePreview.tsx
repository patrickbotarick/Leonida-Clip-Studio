import React, { useState } from "react";
import { createPortal } from "react-dom";
import { Template } from "./domain";
let current: HTMLVideoElement | null = null;
export function TemplatePreview({ template }: { template: Template }) {
  const id = template.id.startsWith("builtin-")
    ? template.id
    : `builtin-${template.layout.kind}`;
  const [large, setLarge] = useState(false),
    [favorite, setFavorite] = useState(
      () => localStorage.getItem(`leonida-fav-${template.id}`) === "true",
    );
  function play(el: HTMLVideoElement) {
    if (current && current !== el) current.pause();
    current = el;
    void el.play().catch(() => {});
  }
  const media = (bigger = false) => (
    <video
      className={bigger ? "template-video large" : "template-video"}
      poster={`/demos/${id}.jpg`}
      preload="none"
      muted
      loop
      playsInline
      controls={bigger}
      src={`/demos/${id}.mp4`}
      onPlay={(ev) => {
        if (current && current !== ev.currentTarget) current.pause();
        current = ev.currentTarget;
      }}
      onMouseEnter={(ev) => {
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
          play(ev.currentTarget);
      }}
      onMouseLeave={(ev) => ev.currentTarget.pause()}
      onFocus={(ev) => {
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
          play(ev.currentTarget);
      }}
      onBlur={(ev) => ev.currentTarget.pause()}
      tabIndex={0}
    />
  );
  return (
    <>
      <div className="template-demonstration">
        {media()}
        <span className="tag">9:16 · demonstração sintética</span>
      </div>
      <p className="small muted">
        {template.layout.kind.includes("webcam")
          ? "Gameplay e câmera em regiões separadas"
          : template.layout.kind === "fill"
            ? "Imagem preenchendo o vertical"
            : "Composição com proporção preservada"}{" "}
        · legenda {{none:"sem animação",fade:"fade",pop:"pop",rise:"subida"}[template.caption_style.animation ?? "none"]}
      </p>
      <div className="inline-actions">
        <button
          onClick={() => {
            const v = !favorite;
            setFavorite(v);
            localStorage.setItem(`leonida-fav-${template.id}`, String(v));
          }}
          aria-pressed={favorite}
        >
          {favorite ? "★ Favorito" : "☆ Favoritar"}
        </button>
        <button onClick={() => setLarge(true)}>Prévia maior</button>
      </div>
      {large &&
        createPortal(
          <div className="modal-backdrop" onClick={() => setLarge(false)}>
            <section
              className="template-large panel"
              role="dialog"
              aria-modal="true"
              aria-label={`Prévia ${template.name}`}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                if (e.key === "Escape") setLarge(false);
              }}
            >
              {media(true)}
              <button autoFocus onClick={() => setLarge(false)}>
                Fechar prévia
              </button>
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}
