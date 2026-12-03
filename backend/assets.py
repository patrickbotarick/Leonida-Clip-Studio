"""Managed additional media and verified local font files; no external paths in edits."""

import hashlib
import os
from functools import lru_cache
from pathlib import Path
from fontTools.ttLib import TTFont
from .store import project_dir


def font_info(path):
    with TTFont(path, lazy=False) as font:
        if "fvar" in font or not any(table in font for table in ("glyf", "CFF ")):
            raise ValueError(
                "Use fonte TTF/OTF estática com contornos TrueType/CFF; fontes variáveis/coleções não são suportadas nesta versão."
            )
        if not font.getBestCmap():
            raise ValueError("Fonte sem mapeamento Unicode utilizável.")
        family = font["name"].getBestFamilyName()
        if not family or any(c in family for c in ",\r\n{}\\"):
            raise ValueError("Nome de família de fonte inválido.")
        return family


@lru_cache(maxsize=1)
def system_fonts():
    result = {}
    roots = [
        Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts",
        Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft/Windows/Fonts",
    ]
    for root in roots:
        if not root.is_dir():
            continue
        for path in sorted(root.iterdir()):
            if path.suffix.lower() not in (".ttf", ".otf"):
                continue
            try:
                family = font_info(path)
                with TTFont(path, lazy=True) as font:
                    # Select regular faces, identical in browser and ASS (Bold=0).
                    if font["OS/2"].fsSelection & 1 or font["OS/2"].usWeightClass > 500:
                        continue
                result.setdefault(family, path)
            except Exception:
                continue
    return result


def font_catalog(project):
    result = [
        dict(
            id=hashlib.sha256(str(path).encode()).hexdigest()[:24],
            family=family,
            path=str(path),
            imported=False,
        )
        for family, path in system_fonts().items()
        if path.is_file()
    ]
    for a in project.get("assets", []):
        if a["kind"] == "font":
            path = project_dir(project["id"]) / a["file"]
            if path.is_file():
                result.append(
                    dict(
                        id=a["id"],
                        family=a["family"],
                        label=a.get("display_family") or a.get("name") or a["family"],
                        path=str(path),
                        imported=True,
                    )
                )
    return result


def font_file(project, family):
    found = next((f for f in font_catalog(project) if f["family"] == family), None)
    if not found or not Path(found["path"]).is_file():
        raise ValueError(
            f"Fonte ausente: {family}. Importe novamente a fonte ou selecione uma fonte disponível."
        )
    return Path(found["path"])


@lru_cache(maxsize=1)
def font_faces():
    result = {}
    for root in [
        Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts",
        Path(os.environ.get("LOCALAPPDATA", "")) / "Microsoft/Windows/Fonts",
    ]:
        if not root.is_dir():
            continue
        for path in root.iterdir():
            if path.suffix.lower() not in (".ttf", ".otf"):
                continue
            try:
                family = font_info(path)
                with TTFont(path, lazy=True) as f:
                    bold = f["OS/2"].usWeightClass >= 600
                    italic = bool(f["OS/2"].fsSelection & 1)
                result.setdefault((family, bold, italic), path)
            except Exception:
                continue
    return result


def styled_font(project, style):
    regular = font_file(project, style["font"])
    bold, italic = bool(style.get("bold")), bool(style.get("italic"))
    if not bold and not italic:
        return regular
    path = font_faces().get((style["font"], bold, italic))
    if not path:
        # Imported faces are real, never synthesize a weight silently.
        with TTFont(regular, lazy=True) as f:
            if (f["OS/2"].usWeightClass >= 600, bool(f["OS/2"].fsSelection & 1)) == (
                bold,
                italic,
            ):
                return regular
        raise ValueError(
            "Peso/itálico solicitado não disponível nesta família. Escolha outra fonte ou importe a face correspondente."
        )
    return path


def asset(project, asset_id, kind):
    a = next(
        (
            a
            for a in project.get("assets", [])
            if a["id"] == asset_id and a["kind"] == kind
        ),
        None,
    )
    if not a:
        raise ValueError(
            f"Arquivo adicional {kind} ausente no projeto. Importe novamente."
        )
    path = (project_dir(project["id"]) / a["file"]).resolve()
    if path.parent != project_dir(project["id"]) or not path.is_file():
        raise ValueError("Arquivo adicional removido ou inválido. Importe novamente.")
    return a, path


def validate(project, edit, check_font=True):
    for text in edit.get('texts',[]):
        if text['enabled']:styled_font(project,text)
    if check_font:
        styled_font(project, edit["caption_style"])
        if edit["title_layer"]["enabled"]:
            styled_font(project, edit["title_layer"])
    layers = [(edit.get("music"), "music")] + [
        (e, None) for e in edit.get("elements", [])
    ]
    if edit.get("extra_video"):
        layers.append((edit["extra_video"], "video"))
    for layer, kind in layers:
        if not layer:
            continue
        if layer.get("kind", "media") != "media":
            continue
        entry = next(
            (a for a in project.get("assets", []) if a["id"] == layer["asset_id"]), None
        )
        kind = kind or (entry or {}).get("kind")
        if kind not in ("video", "image", "music"):
            raise ValueError("Asset do elemento ausente ou inválido")
        a, _ = asset(project, layer["asset_id"], kind)
        if kind == "image":
            continue
        if layer["source_start"] >= a["meta"]["duration"]:
            raise ValueError("A entrada do arquivo adicional deve preceder seu fim.")
        if (
            not layer.get("loop")
            and layer["duration"] > a["meta"]["duration"] - layer["source_start"] + 0.1
        ):
            raise ValueError(
                "A duração adicional ultrapassa o trecho disponível no arquivo."
            )


def import_font(path, asset_id):
    font_info(path)
    alias = "Leonida " + asset_id
    with TTFont(path) as font:
        for record in list(font["name"].names):
            if record.nameID in (1, 2, 3, 4, 6, 16, 17):
                value = (
                    "Regular"
                    if record.nameID in (2, 17)
                    else alias.replace(" ", "")
                    if record.nameID == 6
                    else alias
                )
                font["name"].setName(
                    value,
                    record.nameID,
                    record.platformID,
                    record.platEncID,
                    record.langID,
                )
        # Saving only the project-owned import avoids ambiguous installed family names.
        font.save(path)
    return font_info(path)


def render_font_directory(project, edit):
    """Resolve both independent text faces into a local, versioned font cache."""
    import shutil
    from .store import DATA

    paths = [styled_font(project, edit["caption_style"])]
    paths += [styled_font(project,t) for t in edit.get('texts',[]) if t['enabled']]
    if edit["title_layer"]["enabled"]:
        paths.append(styled_font(project, edit["title_layer"]))
    signature = hashlib.sha256(
        "|".join(f"{p}:{p.stat().st_mtime_ns}" for p in paths).encode()
    ).hexdigest()[:24]
    folder = DATA / "cache" / "render-fonts" / signature
    folder.mkdir(parents=True, exist_ok=True)
    for i, path in enumerate(paths):
        target = folder / f"font-{i}{path.suffix}"
        if not target.exists():
            shutil.copy2(path, target)
    return folder
