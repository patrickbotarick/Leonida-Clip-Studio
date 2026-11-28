from types import SimpleNamespace

import pytest

from backend.analysis import (
    candidates,
    deduplicate,
    local_ollama,
    safe_bounds,
    validate_review,
)
from backend.exporting import srt, video_filter
from backend.media import validate_track
from backend.store import get, make_job, put, recover
from backend.transcription import shifted_segment


def config():
    return dict(
        scope_start=0,
        scope_end=180,
        minimum=30,
        target=60,
        maximum=90,
        count=4,
        instruction="Evitar lobby",
        profile="Gameplay",
    )


def segments():
    return [
        dict(
            id=i,
            start=i * 10.0,
            end=i * 10.0 + 9,
            text=f"Esta é a fala número {i}.",
            words=[],
        )
        for i in range(18)
    ]


def test_transcription_offsets_include_words():
    segment = SimpleNamespace(
        start=1.25,
        end=3.0,
        text=" Olá ",
        words=[SimpleNamespace(start=1.25, end=1.8, word=" Olá", probability=0.9)],
    )
    shifted = shifted_segment(segment, 123.5, 0)
    assert shifted["start"] == 124.75
    assert shifted["words"][0]["end"] == 125.3


def test_candidates_bounds_and_deduplication():
    pool = deduplicate(candidates(segments(), [], config()), config()["count"])
    assert pool
    for cut in pool:
        assert 0 <= cut["start"] < cut["end"] <= 180
        assert 30 <= cut["end"] - cut["start"] <= 90
    from backend.analysis import overlap

    assert all(overlap(a, b) < 0.5 for i, a in enumerate(pool) for b in pool[i + 1 :])


def test_no_random_or_equidistant_fill():
    assert candidates([], [], config()) == []
    assert candidates([], [dict(time=t, rms=0) for t in range(180)], config()) == []


def test_silent_speech_can_still_generate_candidate():
    assert candidates(segments(), [], config())


def test_audio_event_without_speech_is_not_dropped():
    levels = [dict(time=t, rms=0.5 if t == 50 else 0.001) for t in range(180)]
    assert candidates([], levels, config())


def test_word_boundaries():
    start, end = safe_bounds(
        1.4,
        3.2,
        [dict(words=[dict(start=1.0, end=2.0), dict(start=3.0, end=4.0)])],
        0,
        5,
    )
    assert start < 1 and end > 4


def good_review():
    return dict(
        candidate_id="c1",
        first_id=0,
        last_id=5,
        title="Desfecho",
        reason="Fala completa",
        evidence="Esta é a fala",
        hook=4,
        clarity=4,
        resolution=3,
        relevance=5,
        novelty=4,
    )


def pool():
    return [
        dict(id="c1", start=0, end=60, segment_ids=list(range(6)), status="pending")
    ]


def test_context_uses_real_ids_not_invented_timestamps():
    r = good_review() | dict(start=9000, end=9999)
    result = validate_review(r, pool(), segments(), config(), 180)
    assert result["start"] == 0 and result["end"] == 59.2
    assert result["score"] == 80


@pytest.mark.parametrize(
    "patch",
    [
        dict(first_id=999),
        dict(last_id=-1),
        dict(first_id=4, last_id=1),
        dict(last_id=12),
        dict(evidence="Texto inventado"),
        dict(hook=100),
        dict(first_id=True),
        dict(last_id=1),
    ],
)
def test_invalid_context_rejected(patch):
    with pytest.raises(ValueError):
        validate_review(good_review() | patch, pool(), segments(), config(), 180)


def test_srt_is_clamped_relative_to_cut_and_uses_edited_text():
    text = srt(
        [
            dict(start=9.0, end=12.0, text="Corrigido", edited=True),
            dict(start=14.0, end=18.0, text="Fim"),
        ],
        10,
        16,
    )
    assert "00:00:00,000 --> 00:00:02,000" in text
    assert "00:00:04,000 --> 00:00:06,000" in text
    assert "Corrigido" in text


def test_srt_excludes_unspoken_words_at_edges():
    text = srt(
        [
            dict(
                start=0,
                end=4,
                text="antes depois",
                words=[
                    dict(start=0, end=1, word="antes"),
                    dict(start=3, end=4, word=" depois"),
                ],
            )
        ],
        2,
        4,
    )
    assert "antes" not in text and "depois" in text


def test_persistence_and_interrupted_job_recovery():
    put("projects", dict(id="project", name="salvo", created=1))
    job = make_job("project", "analyze", {"x": 1})
    job["status"] = "running"
    put("jobs", job)
    recover()
    assert get("projects", "project")["name"] == "salvo"
    assert get("jobs", job["id"])["status"] == "interrupted"
    assert get("jobs", job["id"])["config"] == {"x": 1}


def test_cancel_flag_cannot_be_lost_by_progress_update():
    put("projects", {"id": "project"})
    job = make_job("project", "analyze", {})
    old = dict(job)
    job["cancel"] = True
    put("jobs", job)
    put("jobs", old)
    assert get("jobs", job["id"])["cancel"]


def test_track_mapping_validates_stream_index_without_role_inference():
    meta = dict(audio=[dict(index=2), dict(index=5)])
    validate_track(meta, 5)
    with pytest.raises(ValueError):
        validate_track(meta, 1)
    validate_track(meta, None, optional=True)


@pytest.mark.parametrize(
    "address",
    [
        "https://example.com",
        "http://192.168.1.4:11434",
        "http://localhost:11434/api",
        "http://u:p@localhost:11434",
    ],
)
def test_remote_model_hosts_are_not_allowed(address):
    with pytest.raises(ValueError):
        local_ollama(address)


def test_vertical_filter_has_preserving_fit_and_adjustable_crop():
    assert "pad=1080:1920" in video_filter("vertical-fit")
    assert "(iw-ow)*0.2" in video_filter("vertical-crop", 0.2)
