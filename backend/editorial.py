"""Evidence-based, reviewable editorial suggestions; no implicit model calls."""
import json
import time
from pydantic import Field
from . import editing
from .store import connect, identifier


class Candidate(editing.Strict):
    title: str = Field(min_length=1, max_length=160)
    start: float = Field(ge=0)
    end: float = Field(gt=0)
    segment_ids: list[int] = Field(min_length=1, max_length=200)
    rationale: str = Field(min_length=1, max_length=2000)


class Proposal(editing.Strict):
    expected_updated: float
    candidates: list[Candidate] = Field(min_length=1, max_length=20)


def add_proposals(key, data):
    # Add, never replace. The entire batch and evidence validation are atomic.
    with connect() as db:
        db.execute('BEGIN IMMEDIATE')
        row=db.execute('SELECT body FROM projects WHERE id=?',(key,)).fetchone()
        if not row:raise KeyError(key)
        p=json.loads(row[0])
        if p.get('updated') != data.expected_updated:
            raise RuntimeError('O projeto mudou. Releia antes de propor cortes.')
        segments={s['id']:s for s in p.get('segments',[])}
        created=[]
        for candidate in data.candidates:
            c=candidate.model_dump()
            if not c['start'] < c['end'] <= p['meta']['duration']:
                raise ValueError('Proposta fora da duração do original.')
            evidence=[segments.get(i) for i in c['segment_ids']]
            if any(s is None or s['end']<=c['start'] or s['start']>=c['end'] for s in evidence):
                raise ValueError('Todas as evidências devem existir e cruzar o intervalo proposto.')
            c.update(id=identifier(),status='pending',method='assistant',score=0,
                     criteria='Proposta do assistente; requer revisão humana.',
                     excerpt=' '.join(s['text'] for s in evidence)[:2000])
            created.append(c)
        p.setdefault('suggestions',[]).extend(created)
        p.update(updated=time.time(),editorial='in_review')
        db.execute('UPDATE projects SET body=? WHERE id=?',(json.dumps(p,ensure_ascii=False),key))
        return dict(created=created,updated=p['updated'])


def context(project, cut):
    start,end=cut['start'],cut['end']
    segments=[s for s in project.get('segments',[]) if s['end']>max(0,start-12) and s['start']<end+12]
    # Snap to full transcript segments. This is a mechanical option, not a claim
    # that the story is complete. Keep the original if there is no nearby speech.
    first=next((s for s in segments if s['start']<=start<s['end']),None)
    last=next((s for s in segments if s['start']<end<=s['end']),None)
    left=first['start'] if first else start
    right=last['end'] if last else end
    proposal=dict(start=left,end=min(project['meta']['duration'],right),
                  reason='Alinhar os limites aos blocos de fala da transcrição. Confira ouvindo o contexto.')
    blocks=editing.initial_blocks(project,dict(start=left,end=right))
    return dict(segments=segments[:300],proposal=proposal,captions=blocks,
                method='transcript-boundaries')
