import type { Edit, Layout } from "./domain";

const compositionKey = (l:Layout) => JSON.stringify([l.kind,l.split,l.background,l.webcam?.fit??null,l.gameplay.fit]);

function mix(a: any, b: any, u: number): any {
  if (typeof a === "number" && typeof b === "number") return a + (b-a)*u;
  if (a && b && typeof a === "object" && typeof b === "object")
    return Object.fromEntries(Object.entries(b).map(([k,v]) => [k,mix(a[k],v,u)]));
  return structuredClone(u >= 1 ? b : a);
}
export function layoutAt(edit: Edit, at: number): Layout {
  let previous = edit.layout, previousAt = 0;
  for (const point of [...(edit.camera || [])].sort((a,b) => a.at-b.at)) {
    if (at >= point.at) { previous=point.layout; previousAt=point.at; continue; }
    const start=Math.max(previousAt,point.at-point.transition);
    if (at <= start || point.easing === "cut" || compositionKey(previous) !== compositionKey(point.layout)) return structuredClone(previous);
    let u=Math.min(1,Math.max(0,(at-start)/Math.max(.001,point.at-start)));
    if (point.easing === "smooth") u=u*u*(3-2*u);
    return mix(previous,point.layout,u);
  }
  return structuredClone(previous);
}
