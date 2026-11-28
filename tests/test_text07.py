from backend import editing, caption_layout, rendering


def test_title_uses_independent_full_plan_and_keeps_words():
    edit = editing.Edit().model_dump()
    edit["captions"] = [
        dict(
            id="c",
            start=0,
            end=3,
            text="Legenda preservada",
            words=[],
            word_valid=False,
        )
    ]
    previous = caption_layout.plan({}, edit)
    baseline = previous["pages"]
    edit["title_layer"].update(
        enabled=True,
        text="Título completo\ncom palavras e acentos",
        font="Georgia",
        lines=6,
        start=0,
        end=3,
        box_kind="rounded",
        box_border=4,
        animation_in="mask-left",
        animation_out="slide-right",
    )
    plan = caption_layout.plan({}, edit)
    assert plan["pages"] == baseline
    assert plan["key"] != previous["key"]
    assert len(plan["title_pages"]) == 1
    page = plan["title_pages"][0]
    assert page["start"] == 0 and page["end"] == 3
    assert (
        " ".join(line["text"] for line in page["lines"])
        == "Título completo com palavras e acentos"
    )
    ass = rendering.ass_document(edit, 0, 3)
    assert "\\clip(" in ass and "\\move(" in ass and "\\fnGeorgia" in ass


def test_title_overflow_warns_without_hidden_pages():
    edit = editing.Edit().model_dump()
    edit["title_layer"].update(
        enabled=True, text="\n".join(["Linha completa"] * 8), lines=1, auto_size=False
    )
    plan = caption_layout.plan({}, edit)
    assert plan["warnings"] and len(plan["title_pages"]) == 1
    assert len(plan["title_pages"][0]["lines"]) == 8


def test_short_title_animation_phases_keep_full_text():
    for effect in ("slide-left", "slide-right", "mask-left", "mask-right"):
        edit = editing.Edit().model_dump()
        edit["title_layer"].update(
            enabled=True,
            text="AÇÃO COMPLETA",
            start=0,
            end=0.08,
            animation_in=effect,
            animation_out=effect,
            animation_duration=0.6,
        )
        plan = caption_layout.plan({}, edit)
        assert len(plan["title_pages"]) == 1 and not plan["warnings"]
        ass = rendering.ass_document(edit, 0, 0.08)
        assert ("\\clip(" if effect.startswith("mask") else "\\move(") in ass
        assert ass.count("AÇÃO COMPLETA") == 2
