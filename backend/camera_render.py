"""Fixed-size per-frame projection, preserving timestamps and original audio."""
from pathlib import Path
from . import editing, motion


def signature(layout):
    return motion.composition_key(layout)


def expression(edit,path,left,right,t):
    def read(layout):
        for key in path:
            if layout is None:return 1.0 if path[-1] in ('w','h') else 0.0
            layout=layout[key]
        return float(layout)
    prior=edit['layout'];prior_at=0;result=f'{read(prior):.10f}'
    for point in sorted(edit.get('camera',[]),key=lambda p:p['at']):
        target=point['layout'];at=point['at'];begin=max(prior_at,at-point['transition'])
        old,new=read(prior),read(target)
        if at<=left:
            result=f'{new:.10f}'
        elif begin<right:
            if point['easing']=='cut' or signature(prior)!=signature(target) or at<=begin:
                result=f'if(lt({t},{at:.8f}),{result},{new:.10f})'
            elif old!=new:
                u=f'clip(({t}-{begin:.8f})/{at-begin:.8f},0,1)'
                if point['easing']=='smooth':u=f'({u}*{u}*(3-2*{u}))'
                result=f'if(lt({t},{begin:.8f}),{result},({old:.10f}+({new-old:.10f})*{u}))'
        prior,prior_at=target,at
    return result


def viewport(layout, name, sw, sh, fw, fh):
    r=layout.get(name)
    if r is None:
        raise ValueError('Defina a região da webcam antes de renderizar.')
    rw,rh=r['w']*sw,r['h']*sh
    factor=max(fw/rw,fh/rh)*(layout['zoom'] if layout['kind']=='fill' else 1)
    w,h=max(2,round(fw/factor)),max(2,round(fh/factor))
    w,h=min(sw,w),min(sh,h)
    px=layout['pan_x'] if layout['kind']=='fill' else .5
    py=layout['pan_y'] if layout['kind']=='fill' else .5
    x=max(0,min(sw-w,round(r['x']*sw+(rw-w)*px)))
    y=max(0,min(sh-h,round(r['y']*sh+(rh-h)*py)))
    return w,h,x,y


def compose(project, edit, start, end, width, height, directory):
    sw,sh=project['meta']['width'],project['meta']['height']
    fps=project['meta'].get('fps') or 30
    fps=max(1,min(240,float(fps)))
    # Align composition switches to the output frame grid, without splitting audio.
    boundaries=[start]
    prior=edit['layout']
    for point in sorted(edit.get('camera',[]),key=lambda p:p['at']):
        if start < point['at'] < end and signature(prior)!=signature(point['layout']):
            edge=start+round((point['at']-start)*fps)/fps
            if start < edge < end:boundaries.append(edge)
        prior=point['layout']
    boundaries=sorted(set(boundaries+[end]))
    count=len(boundaries)-1
    filters=[f"[0:{project['meta']['video_index']}]fps={fps},split={count}"+''.join(f'[caminput{i}]' for i in range(count))]
    directory=Path(directory);directory.mkdir(parents=True,exist_ok=True)
    for s,(left,right) in enumerate(zip(boundaries,boundaries[1:])):
        layout=motion.layout_at(edit,left+0.00001)
        boxes=editing.frames(layout)
        filters.append(f'[caminput{s}]trim=start={left-start:.8f}:end={right-start:.8f},setpts=PTS-STARTPTS,split={len(boxes)}'+''.join(f'[cam{s}src{i}]' for i in range(len(boxes))))
        for i,(name,box) in enumerate(boxes):
            fw=max(2,round(box['w']*width)//2*2)
            fh=max(2,round(box['h']*height)//2*2)
            fit='cover' if layout['kind']=='fill' else 'contain' if layout['kind'] in ('fit','title') else layout[name]['fit']
            target=f'crop@cam{s}_{i}'
            if fit=='cover':
                def value(*path):
                    return expression(edit,path,left,right,f"({left:.8f}+on/{fps:.8f})")
                rx,ry=f"({value(name,'x')}*{sw})",f"({value(name,'y')}*{sh})"
                rw,rh=f"({value(name,'w')}*{sw})",f"({value(name,'h')}*{sh})"
                zoom=value('zoom') if layout['kind']=='fill' else '1'
                px=value('pan_x') if layout['kind']=='fill' else '.5'
                py=value('pan_y') if layout['kind']=='fill' else '.5'
                factor=f"(max({fw}/{rw},{fh}/{rh})*{zoom})"
                w,h=f"({fw}/{factor})",f"({fh}/{factor})"
                x,y=f"({rx}+({rw}-{w})*{px})",f"({ry}+({rh}-{h})*{py})"
                transform=(f"perspective=x0='{x}':y0='{y}':x1='{x}+{w}':y1='{y}':"
                           f"x2='{x}':y2='{y}+{h}':x3='{x}+{w}':y3='{y}+{h}':"
                           f"sense=source:eval=frame:interpolation=linear,scale={fw}:{fh}")
            else:
                r=layout[name]
                if r is None:raise ValueError('Defina a região da webcam.')
                w,h=max(2,round(r['w']*sw)),max(2,round(r['h']*sh))
                x,y=round(r['x']*sw),round(r['y']*sh)
                transform=f"crop={w}:{h}:{x}:{y},scale={fw}:{fh}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad={fw}:{fh}:(ow-iw)/2:(oh-ih)/2:color=0x{layout['background'][1:]}"
            filters.append(f'[cam{s}src{i}]{transform},setsar=1,format=yuv420p[cam{s}r{i}]')
        if len(boxes)>1:
            filters.append(''.join(f'[cam{s}r{i}]' for i in range(len(boxes)))+f'vstack=inputs={len(boxes)},scale={width}:{height},setsar=1[camout{s}]')
        elif layout['kind']=='title':
            filters.append(f"[cam{s}r0]pad={width}:{height}:0:{round(boxes[0][1]['y']*height)}:color=0x{layout['background'][1:]}[camout{s}]")
        else:
            filters.append(f'[cam{s}r0]null[camout{s}]')
    filters.append(''.join(f'[camout{i}]' for i in range(count))+f'concat=n={count}:v=1:a=0[composed]')
    return filters
