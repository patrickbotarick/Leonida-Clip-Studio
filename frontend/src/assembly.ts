import type {Edit,SourceSpan} from './domain';
export function sourceSpans(edit:Edit,start:number,end:number):SourceSpan[] {
  return (edit.assembly?.length?edit.assembly:[{id:'whole',start,end}]).map(p=>({...p,start:Math.max(start,p.start),end:Math.min(end,p.end)})).filter(p=>p.end-p.start>=.049);
}
export const assemblyDuration=(parts:SourceSpan[])=>parts.reduce((n,p)=>n+p.end-p.start,0);
export function splitSource(edit:Edit,start:number,end:number,at:number): SourceSpan[]|null {
  const parts=sourceSpans(edit,start,end),i=parts.findIndex(p=>p.start+.05<at&&at<p.end-.05);
  if(i<0)return null;
  const p=parts[i];return [...parts.slice(0,i),{...p,end:at},{...p,id:crypto.randomUUID(),start:at},...parts.slice(i+1)];
}
export function outputTime(parts:SourceSpan[],at:number) {
  let clock=0;
  for(const p of parts){if(at>=p.start&&at<p.end)return clock+at-p.start;clock+=p.end-p.start;}
  return clock;
}
export function sourceTime(parts:SourceSpan[],at:number) {
  let clock=0;
  for(const p of parts){const length=p.end-p.start;if(at<clock+length)return p.start+Math.max(0,at-clock);clock+=length;}
  return parts.at(-1)?.end||0;
}
