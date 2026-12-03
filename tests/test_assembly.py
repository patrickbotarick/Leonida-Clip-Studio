import copy
import numpy as np
from backend import editing,assembly,rendering,media,caption_layout
from backend.store import put,get


def test_remapping_reorders_captions_without_mutating_source():
    cut=dict(start=0,end=8);edit=dict(assembly=[dict(id='later',start=5,end=7),dict(id='early',start=1,end=3)])
    blocks=[dict(id='a',start=1,end=2,text='Primeiro',words=[]),dict(id='b',start=5,end=6,text='Depois',words=[])]
    original=copy.deepcopy(blocks);mapped=assembly.subtitles(blocks,edit,cut)
    assert [p['text'] for p in mapped]==['Depois','Primeiro']
    assert [p['start'] for p in mapped]==[0,2]
    assert assembly.duration(edit,cut)==4 and blocks==original


def test_multiple_texts_have_independent_plans_and_undo():
    p=dict(id='texts',created=1,meta=dict(duration=8),segments=[],suggestions=[dict(id='c',title='Original',start=0,end=8,status='pending')]);put('projects',p)
    d=editing.document(p,p['suggestions'][0])
    d['texts']=[editing.TextLayer(id='a',text='Primeiro texto',enabled=True,start=0,end=2,y=.3).model_dump(),editing.TextLayer(id='b',text='Segundo texto',enabled=True,start=2,end=4,y=.7,color='#FFC857').model_dump()]
    plan=caption_layout.plan(p,d)
    assert {p['block_id'] for p in plan['text_pages']}=={'text:a','text:b'}
    ass=rendering.ass_document(d,0,8,p);assert 'Primeiro texto' in ass and 'Segundo texto' in ass
    editing.mutate('texts','c',d,expected=0);assert len(get('projects','texts')['suggestions'][0]['edit']['texts'])==2
    editing.mutate('texts','c',action='undo',expected=1);assert get('projects','texts')['suggestions'][0]['edit']['texts']==[]


def test_real_assembly_removes_middle_reorders_audio_and_layers(tmp_path):
    source=tmp_path/'source.mp4'
    media.ffmpeg(['-f','lavfi','-i',"color=red:s=320x180:r=10:d=4,drawbox=x=0:y=0:w=320:h=180:c=blue:t=fill:enable='gte(t,2)'",'-f','lavfi','-i','sine=frequency=440:duration=4','-c:v','libx264','-c:a','aac',source])
    p=dict(id='assemblyreal',source=str(source),meta=media.probe(source),audio_settings=dict(output_track=1))
    d=editing.Edit().model_dump();d['layout']['kind']='fill'
    d['assembly']=[dict(id='late',start=2.5,end=3.5),dict(id='early',start=0,end=1)]
    d['texts']=[editing.TextLayer(id='text',text='Camada preservada',enabled=True,start=0,end=1).model_dump()]
    target=tmp_path/'assembly.mp4';meta=rendering.render(p,dict(start=0,end=4),d,target)
    assert abs(meta['duration']-2)<.12 and len(meta['audio'])==1
    def pixel(at):
        raw=media.run([media.binary('ffmpeg'),'-ss',str(at),'-i',str(target),'-frames:v','1','-vf','scale=18:32','-pix_fmt','rgb24','-f','rawvideo','-'])
        return np.frombuffer(raw,dtype=np.uint8).reshape(32,18,3)[3,9]
    assert pixel(.3)[2]>200 and pixel(1.4)[0]>200
    media.ffmpeg(['-xerror','-i',target,'-f','null','-'])
    # The preview validator must use assembled duration, not source-envelope duration.
    from backend.store import make_job,project_dir
    from backend.worker import execute
    p.update(name='Fixture',created=1,suggestions=[dict(id='cut',title='Teste',start=0,end=4,status='pending',edit=d)])
    put('projects',p)
    job=make_job(p['id'],'clip-preview',dict(cut_id='cut',offset=2.5))
    execute(job['id'])
    saved=get('projects',p['id'])['suggestions'][0]
    assert abs(media.probe(project_dir(p['id'])/saved['render_preview'])['duration']-2)<.12


def test_derivatives_do_not_replace_concurrent_saved_edit():
    from backend.store import merge_derived,make_job
    from fastapi.testclient import TestClient
    from backend.main import app
    p=dict(id='derived',created=1,meta=dict(duration=8),segments=[],suggestions=[dict(id='c',title='Original',start=0,end=8,status='pending')])
    put('projects',p); stale=copy.deepcopy(p)
    make_job('derived','filmstrip',dict(cut_id='c'))
    doc=editing.document(p,p['suggestions'][0])
    response=TestClient(app).put('/api/projects/derived/clips/c',json=dict(edit=doc,start=0,end=8,title='Salvo durante frames'))
    assert response.status_code==200
    stale['suggestions'][0]['filmstrip']=[dict(at=0,file='frame.jpg')]
    merge_derived(stale,'filmstrip')
    saved=get('projects','derived')['suggestions'][0]
    assert saved['title']=='Salvo durante frames' and saved['edit']['version']==1
    assert saved['filmstrip'][0]['file']=='frame.jpg'
