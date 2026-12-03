"""Deterministic camera evaluation shared in semantics with frontend/motion.ts.

Times use the original source clock. A point is reached at `at`; its transition
occupies the preceding seconds, bounded by the previous point. Layout switches
are cuts; geometry changes within one layout may interpolate smoothly.
"""
import copy


def composition_key(layout):
    return (layout['kind'],layout['split'],layout['background'],
            (layout.get('webcam') or {}).get('fit'),layout['gameplay']['fit'])


def mix(a, b, u):
    if isinstance(a, (int,float)) and isinstance(b, (int,float)):
        return a + (b-a)*u
    if isinstance(a, dict) and isinstance(b, dict):
        return {k: mix(a.get(k), v, u) for k,v in b.items()}
    return copy.deepcopy(b if u >= 1 else a)


def layout_at(edit, at):
    previous = edit["layout"]
    previous_at = 0
    for point in sorted(edit.get("camera", []), key=lambda p:p["at"]):
        target = point["layout"]
        if at >= point["at"]:
            previous, previous_at = target, point["at"]
            continue
        start = max(previous_at, point["at"]-point["transition"])
        if at <= start or point["easing"] == "cut" or composition_key(previous) != composition_key(target):
            return copy.deepcopy(previous)
        u = min(1, max(0, (at-start)/max(0.001,point["at"]-start)))
        if point["easing"] == "smooth":
            u = u*u*(3-2*u)
        return mix(previous, target, u)
    return copy.deepcopy(previous)
