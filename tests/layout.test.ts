import { test } from "node:test";
import assert from "node:assert/strict";
import { GAP, ZOOM, arrange, boundsScale, fitScale, flowOrder, freeSpot, spread } from "../src/core/layout.ts";

test("arrange follows the signal flow", () => {
  const order = flowOrder(["out1", "vca1", "vco1", "vco2"], [
    ["vco1.sine", "vca1.in"],
    ["vco2.sine", "vca1.cv"],
    ["vca1.out", "out1.in"],
  ]);
  assert.deepEqual(order, ["vco1", "vco2", "vca1", "out1"]);
});

test("feedback loops do not stop the ordering", () => {
  const order = flowOrder(["vca1", "vco1"], [["vco1.sine", "vca1.in"], ["vca1.out", "vco1.pitch"], ["vca1.out", "vca1.cv"]]);
  assert.equal(order.length, 2);
});

test("panels wrap into rows below the tallest one", () => {
  const p = arrange([
    { id: "a", width: 100, height: 200 },
    { id: "b", width: 100, height: 50 },
    { id: "c", width: 100, height: 50 },
  ], 240);
  assert.deepEqual([...p.values()], [{ x: 8, y: 8 }, { x: 116, y: 8 }, { x: 8, y: 216 }]);
});

test("a new panel takes the first free place", () => {
  const first = { x: GAP, y: GAP, width: 100, height: 100 };
  const third = { x: 224, y: GAP, width: 100, height: 100 };
  assert.deepEqual(freeSpot([first, third], 100, 100, 400), { x: 116, y: 8 });
  assert.deepEqual(freeSpot([first], 100, 100, 150), { x: 8, y: 116 });
  assert.deepEqual(freeSpot([], 500, 100, 300), { x: 8, y: 8 });
});

test("modules without cables go to the end", () => {
  assert.deepEqual(flowOrder(["vca2", "vco1", "out1"], [["vco1.sine", "out1.in"]]), ["vco1", "out1", "vca2"]);
});

test("the zoom is as large as the view allows", () => {
  const sizes = [{ id: "a", width: 100, height: 100 }, { id: "b", width: 100, height: 100 }];
  assert.ok(Math.abs(fitScale(sizes, 448, 400, 0) - 2) < 0.001); // side by side, limited by the width
  assert.ok(Math.abs(fitScale(sizes, 232, 448, 0) - 2) < 0.001); // one above the other
  assert.equal(fitScale(sizes, 5000, 5000, 0), ZOOM.max);
  assert.equal(fitScale(sizes, 50, 50, 0), ZOOM.min);
});

test("placed panels are zoomed to their bounds", () => {
  const rects = [{ x: 8, y: 8, width: 384, height: 84 }];
  assert.equal(boundsScale(rects, 600, 900, 8), 1.5);
  assert.equal(boundsScale([], 600, 900, 8), 1);
});

test("spread leaves the same space between the panels and the rows", () => {
  const sizes = ["a", "b", "c"].map((id) => ({ id, width: 100, height: 100 }));
  assert.deepEqual([...spread(sizes, 500, 900, 0).values()], [{ x: 50, y: 50 }, { x: 200, y: 50 }, { x: 350, y: 50 }]);
  // two rows: the fuller one decides the space, the other one is centered
  assert.deepEqual([...spread(sizes, 260, 900, 0).values()], [{ x: 20, y: 20 }, { x: 140, y: 20 }, { x: 80, y: 140 }]);
  // no spare height: rows stay close
  assert.equal(spread(sizes, 260, 200, 0).get("c")!.y, 116);
});
