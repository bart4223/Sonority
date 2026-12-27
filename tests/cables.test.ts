import { test } from "node:test";
import assert from "node:assert/strict";
import { SWING_MS, cableCurve, distanceTo, length, pointAt, pointAtLength, swing } from "../src/core/geometry.ts";
import { Capture, FRAME_SIZE } from "../src/core/capture.ts";
import { Patch } from "../src/core/patch.ts";

const a = { x: 0, y: 0 };
const b = { x: 200, y: 0 };

test("a cable starts and ends in its jacks and sags more when longer", () => {
  const curve = cableCurve(a, b);
  assert.deepEqual(pointAt(curve, 0), a);
  assert.deepEqual(pointAt(curve, 1), b);
  assert.ok(pointAt(curve, 0.5).y > 0);
  assert.ok(pointAt(cableCurve(a, { x: 600, y: 0 }), 0.5).y > pointAt(curve, 0.5).y);
});

test("points by length move at constant speed", () => {
  const curve = cableCurve(a, b);
  const total = length(curve, 400);
  const p = [0, 1, 2, 3, 4].map((i) => pointAtLength(curve, (total * i) / 4, 400));
  const steps = p.slice(1).map((q, i) => Math.hypot(q.x - p[i].x, q.y - p[i].y));
  assert.ok(Math.abs(steps[0] - steps[3]) < 0.5);
  assert.deepEqual(pointAtLength(curve, total * 2), b);
});

test("picking measures the distance to the curve", () => {
  const curve = cableCurve(a, b);
  const middle = pointAt(curve, 0.5);
  assert.ok(distanceTo(curve, middle) < 1);
  assert.ok(Math.abs(distanceTo(curve, { x: middle.x, y: middle.y + 30 }) - 30) < 1);
});

test("the swing starts deeper and settles at 1", () => {
  assert.ok(swing(0) > 1.3);
  assert.equal(swing(SWING_MS), 1);
  assert.ok(Math.abs(swing(SWING_MS - 1) - 1) < 0.001);
});

test("the scope frame starts at a rising zero crossing", () => {
  const capture = new Capture();
  for (let i = 100; i < 2000; i++) capture.push(Math.sin((2 * Math.PI * i) / 200), 1);
  const frame = capture.take()!;
  assert.equal(frame.length, FRAME_SIZE);
  assert.ok(frame[0] >= 0 && frame[0] < 0.1 && frame[10] > frame[0]);
  assert.equal(capture.take(), null);
});

test("the scope also shows a constant signal", () => {
  const capture = new Capture();
  for (let i = 0; i < 1000; i++) capture.push(3, 1);
  assert.equal(capture.take()![0], 3);
});

test("the patch reports levels per output and scope frames", () => {
  const p = new Patch(48000);
  p.apply({ op: "add", type: "vco", id: "vco1" });
  p.apply({ op: "add", type: "scope", id: "scope1" });
  p.apply({ op: "patch", from: "vco1.saw", to: "scope1.in" });
  for (let i = 0; i < 4800; i++) p.next();
  assert.ok(p.readLevels()["vco1.saw"] > 4.9);
  assert.equal(p.readLevels()["vco1.saw"], 0);
  assert.equal(p.readScopes().scope1.length, FRAME_SIZE);
});
