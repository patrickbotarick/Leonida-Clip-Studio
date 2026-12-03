"""Non-destructive ordered source spans. Source clocks remain stable for all layers."""
import copy


def spans(edit,cut):
    source=edit.get('assembly') or [dict(id='whole',start=cut['start'],end=cut['end'])]
    result=[]
    for span in source:
        a,b=max(cut['start'],span['start']),min(cut['end'],span['end'])
        if b-a>=.049:result.append(dict(span,start=a,end=b))
    if not result:raise ValueError('A montagem precisa manter pelo menos um trecho dentro do corte.')
    return result


def duration(edit,cut):
    return sum(p['end']-p['start'] for p in spans(edit,cut))


def source_to_output(parts,at):
    clock=0
    for p in parts:
        if p['start']<=at<p['end']:return clock+at-p['start']
        clock+=p['end']-p['start']
    return clock


def subtitles(blocks,edit,cut):
    output=[];clock=0
    for part in spans(edit,cut):
        for block in blocks:
            a,b=max(part['start'],block['start']),min(part['end'],block['end'])
            if a<b:
                value=copy.deepcopy(block)
                value.update(start=clock+a-part['start'],end=clock+b-part['start'],words=[])
                if block.get('words') and not block.get('edited'):
                    value['text']=''.join(w['word'] for w in block['words'] if w['start']<b and w['end']>a).strip()
                output.append(value)
        clock+=part['end']-part['start']
    return sorted(output,key=lambda b:b['start'])


def render(project,cut,edit,path,job_id,short,burn,offset,horizontal):
    from pathlib import Path
    from . import rendering,media
    path=Path(path)
    intermediate=path.with_name(path.stem+'.assembly-source.mp4')
    clean=copy.deepcopy(edit);clean['assembly']=[]
    try:
        parts=spans(edit,cut)
        selected=[];clock=0
        begin=source_to_output(parts,cut['start']+offset) if short else 0
        finish=min(duration(edit,cut),begin+5) if short else duration(edit,cut)
        for p in parts:
            length=p['end']-p['start'];a,b=max(clock,begin),min(clock+length,finish)
            if a<b:selected.append((p['start']-cut['start']+a-clock,p['start']-cut['start']+b-clock))
            clock+=length
        if not selected:raise ValueError('Posicione o cursor sobre um trecho mantido para gerar a prévia.')
        origin=min(a for a,b in selected)
        stop=max(b for a,b in selected)
        meta=rendering.render(project,cut,clean,intermediate,job_id,burn=burn,horizontal=horizontal,
            source_window=(cut['start']+origin,cut['start']+stop))
        filters=[];audio=bool(meta['audio'])
        for i,(a,b) in enumerate(selected):
            a,b=a-origin,b-origin
            filters.append(f'[0:v]trim=start={a:.9f}:end={b:.9f},setpts=PTS-STARTPTS[v{i}]')
            if audio:filters.append(f'[0:a]atrim=start={a:.9f}:end={b:.9f},asetpts=PTS-STARTPTS[a{i}]')
        filters.append(''.join(f'[v{i}]'+(f'[a{i}]' if audio else '') for i in range(len(selected)))+f"concat=n={len(selected)}:v=1:a={int(audio)}[v]"+('[a]' if audio else ''))
        script=path.with_suffix('.assembly.filters');script.write_text(';'.join(filters),encoding='utf8')
        args=['-i',intermediate,'-filter_complex_script',script,'-map','[v]']
        args+=['-map','[a]','-c:a','aac','-b:a','192k'] if audio else ['-an']
        media.ffmpeg([*args,'-c:v','libx264','-preset','veryfast' if short else 'fast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',path],job_id,finish-begin,'Montando trechos revisados')
        if intermediate.with_suffix('.ass').exists():
            # Preserve original-clock styled captions beside the assembly manifest.
            intermediate.with_suffix('.ass').replace(path.with_suffix('.ass'))
        return media.probe(path)
    finally:
        intermediate.unlink(missing_ok=True)
        intermediate.with_suffix('.ass').unlink(missing_ok=True)
        intermediate.with_suffix('.filters').unlink(missing_ok=True)
        path.with_suffix('.assembly.filters').unlink(missing_ok=True)
