import React, { useState } from "react";
import { Template } from "./domain";
import { Dialog } from "./Dialogs";
export function TemplatePreview({ template }: { template: Template }) {
  const id =
    template.id === "builtin-clean"
      ? "clean"
      : template.id === "builtin-neon"
        ? "neon"
        : template.layout.kind;
  const [large, setLarge] = useState(false),
    [favorite, setFavorite] = useState(
      () => localStorage.getItem(`leonida-fav-${template.id}`) === "true",
    );
  const picture = (expanded = false) => (
    <img
      className={expanded ? "template-static large" : "template-static"}
      src={`/template-previews/${id}.png`}
      alt={`Imagem demonstrativa: ${template.name}`}
      loading="lazy"
    />
  );
  return (
    <>
      <div className="template-demonstration">
        {picture()}
        <span className="tag">Imagem demonstrativa · 9:16</span>
      </div>
      <p className="small muted">
        {id === "fit"
          ? "O exemplo ilustra desfoque; este layout renderiza fundo sólido configurável. "
          : id === "clean"
            ? "A webcam flutuante do exemplo exige composição adicional manual. "
            : id === "neon"
              ? "O layout usa webcam acima; bordas decorativas do exemplo não são inseridas automaticamente. "
              : "Bordas e decoração do exemplo são ilustrativas. "}{" "}
        Aplique suas próprias regiões, textos e assets; a imagem não entra no
        vídeo.{" "}
        {template.id.startsWith("builtin-")
          ? ""
          : "Preset próprio: exemplo do layout base, sem reproduzir suas escolhas individuais."}
      </p>
      <div className="inline-actions">
        <button
          aria-pressed={favorite}
          onClick={() => {
            setFavorite(!favorite);
            localStorage.setItem(
              `leonida-fav-${template.id}`,
              String(!favorite),
            );
          }}
        >
          {favorite ? "★ Favorito" : "☆ Favoritar"}
        </button>
        <button onClick={() => setLarge(true)}>Prévia maior</button>
      </div>
      {large && (
        <Dialog
          title={`Imagem demonstrativa · ${template.name}`}
          close={() => setLarge(false)}
          className="static-template-dialog"
        >
          {picture(true)}
          <p>
            Imagem de referência; enquadramento do usuário é escolhido no
            editor.
          </p>
        </Dialog>
      )}
    </>
  );
}
