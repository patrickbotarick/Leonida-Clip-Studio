import pytest
from fastapi.testclient import TestClient
from backend.main import app
from backend import editing
from backend.store import get,put
from tests.test_workflow import project

client=TestClient(app)


def prepared():
    p=project()
    p['segments']=[dict(id=1,start=8,end=13,text='Este é o começo.'),
                   dict(id=2,start=13,end=20,text='E este é o desfecho.')]
    p['suggestions']=[dict(id='existing',title='Manual',start=10,end=18,status='approved')]
    put('projects',p)
    return get('projects','workflow')


def test_proposals_preserve_existing_and_require_real_evidence_and_revision():
    p=prepared()
    candidate=dict(title='Outro momento',start=8,end=20,segment_ids=[1,2],rationale='Começo e desfecho transcritos.')
    payload=dict(expected_updated=p['updated'],candidates=[candidate])
    result=client.post('/api/projects/workflow/editorial-proposals',json=payload)
    assert result.status_code==200
    saved=get('projects','workflow')
    assert saved['suggestions'][0]==p['suggestions'][0]
    assert saved['suggestions'][1]['status']=='pending'
    assert client.post('/api/projects/workflow/editorial-proposals',json=payload).status_code==409
    payload['expected_updated']=saved['updated'];candidate['segment_ids']=[999]
    assert client.post('/api/projects/workflow/editorial-proposals',json=payload).status_code==400
    assert len(get('projects','workflow')['suggestions'])==2


def test_story_context_preserves_original_and_returns_mechanical_bounds():
    p=prepared()
    result=client.get('/api/projects/workflow/clips/existing/story-context').json()
    assert result['proposal']['start']==8 and result['proposal']['end']==20
    assert result['method']=='transcript-boundaries'
    assert get('projects','workflow')==p


def test_publication_independent_fields_history_and_legacy():
    p=prepared();c=p['suggestions'][0]
    edit=editing.document(p,c)
    assert edit['publication']['description']==''
    edit['publication'].update(title='Título de publicação',hook='Gancho manual',description='Descrição manual')
    p=editing.mutate('workflow','existing',edit,expected=0)
    assert p['suggestions'][0]['title']=='Manual'
    p=editing.mutate('workflow','existing',action='undo',expected=1)
    assert p['suggestions'][0]['edit']['publication']['hook']==''
