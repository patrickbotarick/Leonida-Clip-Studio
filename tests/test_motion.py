import copy
import pytest
from backend import editing, motion
from backend.store import put, get


def document():
    d=editing.Edit().model_dump()
    d['layout']['kind']='fill'
    return d


def point(at, x, transition=1, easing='smooth'):
    layout=document()['layout'];layout['pan_x']=x
    return dict(id=f'p{at}'.replace('.','-'),at=at,transition=transition,easing=easing,label='Câmera',layout=layout)


def test_motion_holds_interpolates_and_returns_without_changing_source():
    d=document();d['camera']=[point(3,1),point(5,.5)]
    original=copy.deepcopy(d)
    assert motion.layout_at(d,1)['pan_x']==.5
    assert motion.layout_at(d,2.5)['pan_x']==.75
    assert motion.layout_at(d,3)['pan_x']==1
    assert motion.layout_at(d,4.5)['pan_x']==.75
    assert motion.layout_at(d,7)['pan_x']==.5
    assert d==original


def test_layout_switch_is_direct_and_duplicate_times_rejected():
    d=document();p=point(3,1);p['layout']['kind']='webcam-top';d['camera']=[p]
    assert motion.layout_at(d,2.8)['kind']=='fill'
    assert motion.layout_at(d,3)['kind']=='webcam-top'
    d['camera'].append({**p,'id':'other'})
    with pytest.raises(ValueError,match='momentos diferentes'):editing.Edit.model_validate(d)


def test_camera_persistence_undo_and_legacy_compatibility():
    p=dict(id='motion',created=1,meta=dict(duration=20),segments=[],suggestions=[dict(id='cut',title='Original',start=0,end=10,status='pending')])
    put('projects',p);d=editing.document(p,p['suggestions'][0]);assert d['camera']==[]
    d['camera']=[point(3,1),point(5,.5)]
    editing.mutate('motion','cut',d,expected=0)
    saved=get('projects','motion')['suggestions'][0];assert saved['edit']['camera']==d['camera']
    editing.mutate('motion','cut',action='undo',expected=1)
    assert get('projects','motion')['suggestions'][0]['edit']['camera']==[]
    editing.mutate('motion','cut',action='redo',expected=2)
    assert len(get('projects','motion')['suggestions'][0]['edit']['camera'])==2
    d['camera'][0]['at']=21
    with pytest.raises(ValueError,match='fora da duração'):editing.validate_edit(d,d,p['suggestions'][0],20)


def test_motion_preview_and_python_agree():
    import json, subprocess
    from backend.store import ROOT
    d=document();d['camera']=[point(3,1),point(5,.5)]
    times=[0,2,2.25,2.5,2.75,3,4.5,5,7]
    module=(ROOT/'frontend/src/motion.ts').as_uri()
    script=f"import {{layoutAt}} from '{module}'; console.log(JSON.stringify({json.dumps(times)}.map(t=>layoutAt({json.dumps(d)},t))));"
    actual=json.loads(subprocess.check_output(['node','--experimental-strip-types','--input-type=module','-e',script],text=True))
    assert actual==[motion.layout_at(d,t) for t in times]


def test_real_camera_render_changes_pixels_and_keeps_audio(tmp_path):
    import numpy as np
    from backend import media, rendering
    source=tmp_path/'original.mp4'
    media.ffmpeg(['-f','lavfi','-i','color=red:s=320x180:r=10:d=4,drawbox=x=160:y=0:w=160:h=180:c=blue:t=fill','-f','lavfi','-i','sine=frequency=440:duration=4','-c:v','libx264','-c:a','aac',source])
    p=dict(id='motion-real',source=str(source),meta=media.probe(source),audio_settings=dict(output_track=1))
    d=document();d['layout']['pan_x']=0
    d['camera']=[point(2,1,1,'linear'),point(3.5,0,1,'linear')]
    cut=dict(start=0,end=4)
    target=tmp_path/'motion.mp4'
    meta=rendering.render(p,cut,d,target)
    assert (meta['width'],meta['height'])==(1080,1920)
    assert len(meta['audio'])==1 and abs(meta['duration']-4)<.12
    def pixel(at):
        raw=media.run([media.binary('ffmpeg'),'-ss',str(at),'-i',str(target),'-frames:v','1','-vf','scale=18:32','-pix_fmt','rgb24','-f','rawvideo','-'])
        return np.frombuffer(raw,dtype=np.uint8).reshape(32,18,3)[16,9]
    assert pixel(.2)[0]>200 and pixel(.2)[2]<40
    assert pixel(2.2)[2]>200 and pixel(2.2)[0]<40
    assert pixel(1.8)[2]>200  # intermediate movement, not a cut at the target
    assert pixel(3.7)[0]>200 and pixel(3.7)[2]<40
    # Short preview starting inside the motion uses original time, not zero.
    short=tmp_path/'preview.mp4';rendering.render(p,cut,d,short,short=True,offset=2,burn=False)
    assert media.probe(short)['duration']<2.2
    samples=np.frombuffer(media.run([media.binary('ffmpeg'),'-i',str(target),'-map','0:a:0','-ac','1','-ar','8000','-f','f32le','-']),dtype=np.float32)
    assert min(float(np.sqrt(np.mean(c*c))) for c in np.array_split(samples[800:-800],20))>.03
    media.ffmpeg(['-xerror','-i',target,'-f','null','-'])


def test_real_zoom_and_composition_switch(tmp_path):
    import numpy as np
    from backend import media, rendering
    source=tmp_path/'original.mp4'
    media.ffmpeg(['-f','lavfi','-i','color=red:s=320x180:r=10:d=3,drawbox=x=140:y=0:w=40:h=180:c=blue:t=fill','-c:v','libx264',source])
    p=dict(id='zoom-real',source=str(source),meta=media.probe(source),audio_settings=dict(output_track=None))
    d=document();zoom=point(1,.5);zoom['layout']['zoom']=2
    split=point(2,.5,0,'cut');split['layout'].update(kind='webcam-top',split=.29,webcam=dict(x=.4375,y=0,w=.125,h=1,fit='cover'))
    d['camera']=[zoom,split]
    target=tmp_path/'zoom.mp4';result=rendering.render(p,dict(start=0,end=3),d,target,burn=False)
    assert abs(result['duration']-3)<.12,result
    def pixel(at,y,x):
        raw=media.run([media.binary('ffmpeg'),'-ss',str(at),'-i',str(target),'-frames:v','1','-vf','scale=40:72','-pix_fmt','rgb24','-f','rawvideo','-'])
        return np.frombuffer(raw,dtype=np.uint8).reshape(72,40,3)[y,x]
    assert pixel(0,36,10)[0]>180
    assert pixel(1.2,36,10)[2]>180
    assert pixel(2.2,5,10)[2]>180
