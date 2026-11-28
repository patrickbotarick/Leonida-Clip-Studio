import test from "node:test";
import assert from "node:assert/strict";
import {
  pixelsPerSecond,
  pointerTime,
  dragSeconds,
  moveTimed,
  trimTimed,
  fadeTimed,
  intervalEdit,
  moveRect,
  textRect,
} from "../src/interaction.ts";
import { NotificationBus } from "../src/notificationBus.ts";
const layer = {
  asset_id: "a",
  clip_start: 2,
  source_start: 3,
  duration: 4,
  volume: 1,
};
test("pixel/time inverse includes scroll, original origin and zoom", () => {
  for (const zoom of [1, 2, 8]) {
    const pps = pixelsPerSecond(800, 20, zoom);
    assert.equal(pointerTime(180, 100, 120, pps, 255), 255 + 200 / pps);
    assert.equal(dragSeconds(180, 180, 120, 120, pps), 0);
    assert.equal(dragSeconds(230, 180, 160, 120, pps), 90 / pps);
  }
});
test("moving respects clip bounds without changing source entry", () => {
  assert.deepEqual(moveTimed(layer, 20, 10), { ...layer, clip_start: 6 });
  assert.equal(moveTimed(layer, -9, 10).clip_start, 0);
  assert.equal(moveTimed(layer, 1, 10).source_start, 3);
});
test("left trim moves source entry and keeps end fixed", () => {
  const t = trimTimed(layer, "start", 1, 10, 12);
  assert.equal(t.source_start, 4);
  assert.equal(t.clip_start, 3);
  assert.equal(t.duration, 3);
  assert.equal(t.source_start + t.duration, 7);
});
test("left extension cannot precede source or clip", () => {
  const t = trimTimed(layer, "start", -20, 10, 12);
  assert.equal(t.clip_start, 0);
  assert.equal(t.source_start, 1);
  assert.equal(t.duration, 6);
});
test("right trim respects source and clip; looping only relaxes source duration", () => {
  assert.equal(trimTimed(layer, "end", 30, 20, 9).duration, 6);
  assert.equal(trimTimed(layer, "end", 30, 10, 9, true).duration, 8);
  assert.ok(trimTimed(layer, "end", -30, 10, 9).duration > 0);
});
test("fade handles have direction and duration limits", () => {
  const a = { ...layer, fade_in: 0.5, fade_out: 0.5 };
  assert.equal(fadeTimed(a, "in", 1).fade_in, 1.5);
  assert.equal(fadeTimed(a, "out", 1).fade_out, 0);
  assert.equal(fadeTimed(a, "in", 100).fade_in, 4);
});
const doc = {
  cut: { start: 255, end: 265 },
  edit: {
    captions: [
      {
        id: "b",
        start: 256,
        end: 258,
        text: "Linha um\nlinha dois",
        words: [{ word: "um" }],
        word_valid: true,
      },
    ],
    title_layer: { start: 255, end: 258 },
    music: layer,
    extra_video: null,
  },
};
test("caption gestures preserve absolute times/text and invalidate word timing", () => {
  const next = intervalEdit(doc, "caption:b", "move", 2, 600, 600);
  assert.equal(next.edit.captions[0].start, 258);
  assert.equal(next.edit.captions[0].text, doc.edit.captions[0].text);
  assert.equal(next.edit.captions[0].word_valid, false);
  assert.deepEqual(next.edit.captions[0].words, []);
  assert.equal(doc.edit.captions[0].start, 256);
});
test("main interval trim is bounded by original, not clip-relative zero", () => {
  assert.equal(
    intervalEdit(doc, "composition", "start", -300, 600, 600).cut.start,
    0,
  );
  assert.equal(
    intervalEdit(doc, "composition", "end", 500, 600, 600).cut.end,
    600,
  );
});
test("normalized canvas geometry stays inside output and text margins", () => {
  const r = { x: 0.5, y: 0.4, w: 0.4, h: 0.3 };
  assert.deepEqual(moveRect(r, 1, 1), { ...r, x: 0.6, y: 0.7 });
  assert.equal(moveRect(r, 2, 2, true).w, 0.5);
  const text = textRect({ x: 0, y: 0, width: 0.8, size: 60 }, 0.05);
  assert.ok(text.x >= 0.05 - 1e-9 && text.y >= 0.05 - 1e-9);
});
test("notifications deduplicate, cap stacking and preserve contextual undo action", async () => {
  const bus = new NotificationBus();
  let undid = false;
  const id = bus.publish("Descartado", {
    key: "discard",
    action: () => {
      undid = true;
    },
    actionLabel: "Desfazer",
  });
  assert.equal(bus.publish("Descartado", { key: "discard" }), id);
  assert.equal(bus.items.length, 1);
  await bus.items[0].action();
  assert.equal(undid, true);
  assert.equal(bus.items[0].duration, 0);
  bus.publish("a");
  bus.publish("b");
  bus.publish("c");
  assert.equal(bus.items.length, 3);
  const latest = bus.items.at(-1);
  bus.dismiss(latest.id);
  assert.equal(bus.items.length, 2);
});

test("finite time labels never expose negative, NaN or rounded 60 seconds", async () => {
  const { stamp, clamp } = await import("../src/domain.ts");
  assert.equal(stamp(-0.01), "00:00.0");
  assert.equal(stamp(NaN), "00:00.0");
  assert.equal(stamp(Infinity), "00:00.0");
  assert.equal(stamp(59.999), "01:00.0");
  assert.equal(clamp(NaN, 0, 5), 0);
});
test("trim preserves absolute content anchor for sequential elements and captions", () => {
  const d = structuredClone(doc);
  d.edit.tracks = [{ id: "t", name: "Memes", visible: true }];
  d.edit.elements = [
    {
      ...layer,
      id: "e",
      track_id: "t",
      visible: true,
      clip_start: 4,
      source_start: 1,
      duration: 2,
    },
  ];
  const result = intervalEdit(d, "composition", "start", 2, 300, 10);
  assert.equal(
    result.cut.start + result.edit.elements[0].clip_start,
    d.cut.start + 4,
  );
  assert.equal(result.edit.elements[0].source_start, 1);
  assert.deepEqual(result.edit.captions, d.edit.captions);
});
test("element gestures reject accidental overlap on their own track", () => {
  const d = structuredClone(doc);
  d.edit.tracks = [{ id: "t", name: "Memes", visible: true }];
  d.edit.elements = [
    { ...layer, id: "a", track_id: "t", clip_start: 0, duration: 2 },
    { ...layer, id: "b", track_id: "t", clip_start: 3, duration: 2 },
  ];
  assert.deepEqual(intervalEdit(d, "element:a", "move", 2, 300, 10), d);
  const next = intervalEdit(d, "element:b", "move", 1, 300, 10);
  assert.equal(next.edit.elements[1].clip_start, 4);
  assert.equal(next.edit.elements[1].id, "b");
});
