"""Real Ollama check only; no simulated provider or application data edits."""

import json
import time

from backend.analysis import contextualize
from backend.store import DATA


def main():
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--device", choices=("auto", "cpu"), default="auto")
    args = parser.parse_args()
    texts = [
        "Eu achei que essa partida estava perdida. So tinha uma chance de escapar.",
        "O adversario veio correndo pelo corredor e eu fiquei escondido atras da parede.",
        "Esperei ele passar, fechei a porta e sai pela janela no ultimo segundo.",
        "Meu coracao disparou. Eu nunca tinha conseguido escapar dessa forma!",
        "O melhor foi ouvir meu amigo dizendo que eu ja estava eliminado.",
        "Agora ele esta rindo porque percebeu que eu sobrevivi. Que susto engraçado!",
        "Na proxima partida vou tentar essa estrategia outra vez.",
        "A partida terminou e voltamos ao menu para configurar o controle.",
    ]
    segments = [
        dict(id=i, start=i * 8.0, end=(i + 1) * 8.0 - 0.3, text=t, words=[])
        for i, t in enumerate(texts)
    ]
    config = dict(
        profile="Gameplay",
        minimum=20,
        target=45,
        maximum=64,
        count=2,
        instruction="Priorize a fuga e a reacao engracada. Evite menu.",
        scope_start=0,
        scope_end=64,
        ollama_address="http://127.0.0.1:11434",
        ollama_model="llama3.2:latest",
        ollama_device=args.device,
    )
    pool = [
        dict(
            id="controlled",
            start=0,
            end=64,
            title="Fuga e reacao",
            rationale="Candidato de teste",
            excerpt=" ".join(texts),
            segment_ids=list(range(8)),
            method="signals",
            score=1,
            status="pending",
        )
    ]
    audit = []
    report = dict(
        model=config["ollama_model"],
        requested_device=args.device,
        controlled_transcript=True,
        simulated_provider=False,
    )
    started = time.monotonic()
    try:
        report["reviews"] = contextualize(pool, segments, config, audit=audit)
        report["validated"] = bool(report["reviews"])
    except Exception as exc:
        report.update(validated=False, error=str(exc))
    report["seconds"] = round(time.monotonic() - started, 2)
    report["tested_at"] = time.time()
    report["audit"] = audit
    target = DATA / "validation"
    target.mkdir(exist_ok=True)
    (target / "context.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps(report, ensure_ascii=False, indent=2), flush=True)
    return 0 if report["validated"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
