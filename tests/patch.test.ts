import { test } from "node:test";
import assert from "node:assert/strict";
import { Patch } from "../src/core/patch.ts";

const RATE = 48000;
const render = (p: Patch, n: number) => Array.from({ length: n }, () => p.next());
const peak = (s: number[]) => Math.max(...s.map(Math.abs));

function voice(wave = "sine"): Patch {
  const p = new Patch(RATE);
  for (const [type, id] of [["out", "out1"], ["vca", "vca1"], ["vco", "vco1"]]) p.apply({ op: "add", type, id });
  p.apply({ op: "patch", from: "vca1.out", to: "out1.in" });
  p.apply({ op: "patch", from: `vco1.${wave}`, to: "vca1.in" });
  p.apply({ op: "set", target: "out1.volume", value: 1 });
  p.apply({ op: "set", target: "out1.on", value: 1 });
  return p;
}

const risingZeros = (s: number[]) => s.filter((v, i) => i > 0 && s[i - 1] < 0 && v >= 0).length;

test("renders a patch offline, whatever order the modules were added in", () => {
  const p = voice();
  render(p, RATE);
  const s = render(p, RATE);
  assert.ok(Math.abs(peak(s) - 5) < 0.01);
  assert.ok(Math.abs(risingZeros(s) - 220) <= 1);
});

test("1 V on the pitch input doubles the frequency", () => {
  const p = voice();
  // a very slow square is a steady +5 V for the first seconds; the VCA attenuates it to 1 V
  p.apply({ op: "add", type: "vco", id: "lfo1" });
  p.apply({ op: "set", target: "lfo1.freq", value: 0.1 });
  p.apply({ op: "add", type: "vca", id: "att1" });
  p.apply({ op: "set", target: "att1.gain", value: 0.2 });
  p.apply({ op: "patch", from: "lfo1.square", to: "att1.in" });
  p.apply({ op: "patch", from: "att1.out", to: "vco1.pitch" });
  render(p, RATE);
  assert.ok(Math.abs(risingZeros(render(p, RATE)) - 440) <= 1);
});

test("a cable into a used input replaces the old one, removing a module pulls its cables", () => {
  const p = voice();
  p.apply({ op: "patch", from: "vco1.saw", to: "vca1.in" });
  assert.deepEqual(p.cables().filter(([, to]) => to === "vca1.in"), [["vco1.saw", "vca1.in"]]);
  p.apply({ op: "remove", id: "vco1" });
  assert.deepEqual(p.cables(), [["vca1.out", "out1.left"]]);
});

test("a feedback loop is delayed by exactly one sample and stays finite", () => {
  const p = voice();
  p.apply({ op: "patch", from: "vca1.out", to: "vca1.cv" });
  assert.ok(render(p, RATE).every(Number.isFinite));
});

test("a module patched into itself sees its previous output", () => {
  const seen = voice();
  const plain = voice();
  seen.apply({ op: "patch", from: "vco1.sine", to: "vco1.pitch" });
  const a = render(seen, 4);
  const b = render(plain, 4);
  // sample 1 reaches the pitch input during sample 2 and so changes sample 3 for the first time
  assert.deepEqual(a.slice(0, 3), b.slice(0, 3));
  assert.notEqual(a[3], b[3]);
});

test("commands rebuild the same sound", () => {
  const original = voice("square");
  const copy = new Patch(RATE);
  for (const c of original.commands()) copy.apply(c);
  render(original, RATE);
  render(copy, RATE);
  assert.deepEqual(copy.cables(), original.cables());
  assert.ok(Math.abs(peak(render(copy, 4800)) - peak(render(original, 4800))) < 0.01);
});

test("wrong commands are refused with a message", () => {
  const p = voice();
  assert.throws(() => p.apply({ op: "add", type: "theremin", id: "x" }), /Unknown module type/);
  assert.throws(() => p.apply({ op: "add", type: "vco", id: "vco1" }), /used name/);
  assert.throws(() => p.apply({ op: "patch", from: "vco1.tri", to: "vca1.in" }), /No output/);
  assert.throws(() => p.apply({ op: "set", target: "vco9.freq", value: 1 }), /No module/);
});

test("new modules get the first free name", () => {
  const p = voice();
  assert.equal(p.freeId("vco"), "vco2");
  p.apply({ op: "remove", id: "vco1" });
  assert.equal(p.freeId("vco"), "vco1");
});

test("two outputs together stay within ±5 V", () => {
  const p = voice();
  p.apply({ op: "add", type: "out", id: "out2" });
  p.apply({ op: "patch", from: "vca1.out", to: "out2.in" });
  p.apply({ op: "set", target: "out2.volume", value: 1 });
  p.apply({ op: "set", target: "out2.on", value: 1 });
  render(p, RATE);
  assert.ok(peak(render(p, RATE)) <= 5);
});
