import { test } from "node:test";
import assert from "node:assert/strict";
import { GAP, arrange, flowOrder, freeSpot } from "../src/core/layout.ts";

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
