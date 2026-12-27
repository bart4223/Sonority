import { test } from "node:test";
import assert from "node:assert/strict";
import { compileCurve, PRESETS, sample, toEnvelope, toWave } from "../src/core/curve.ts";
import { curve } from "../src/core/modules/curve.ts";
import { nearest, quantizer, SCALES } from "../src/core/modules/quantizer.ts";
import { Patch } from "../src/core/patch.ts";
import { checkPatch, stringify, toFile } from "../src/core/patchfile.ts";
import { execute } from "../src/core/console.ts";

const RATE = 48000;

test("formulas are written as in Curves", () => {
  assert.equal(compileCurve("y = 2x^2 + 1").run({ x: 3 }), 19);
  assert.throws(() => compileCurve("sin(x"), /not closed/);
  assert.throws(() => compileCurve("k*x"), /"k" has no knob/);
  const table = new Float32Array(1024);
  for (const preset of PRESETS) {
    sample(compileCurve(preset.formula), preset.factors ?? [1, 1, 0, 0], table);
    assert.ok(Math.max(...table) > Math.min(...table), preset.name);
  }
});

test("a curve is scaled to a wave of ±1 or an envelope of 0 to 1", () => {
  const table = Float32Array.of(10, 20, 30, 20);
  const out = new Float32Array(4);
  toWave(table, out);
  assert.deepEqual([...out], [-1, 0, 1, 0]);
  toEnvelope(table, out);
  assert.deepEqual([...out], [0, 0.5, 1, 0.5]);
  toWave(Float32Array.of(3, 3, 3, 3), out);
  assert.deepEqual([...out], [0, 0, 0, 0]);
});

/** params: freq, length, a, b, c, d */
function run(formula: string, params: number[], length: number, gate: (i: number) => number = () => 0) {
  const process = curve.create(RATE);
  process.load!(formula);
  const out = new Float64Array(2);
  const wave = new Float64Array(length);
  const env = new Float64Array(length);
  for (let i = 0; i < length; i++) {
    process(Float64Array.of(0, gate(i)), Float64Array.from(params), out, new Int8Array());
    wave[i] = out[0];
    env[i] = out[1];
  }
  return { wave, env };
}

test("as a waveform sin(x) is a sine at freq", () => {
  const { wave } = run("sin(x)", [480, 1, 1, 1, 0, 0], 100);
  assert.ok(Math.abs(wave[25] - 5) < 0.01 && Math.abs(wave[75] + 5) < 0.01);
});

test("as an envelope it runs once, holds its end while the gate is open and goes back to 0", () => {
  const { env } = run("x", [100, 0.1, 1, 1, 0, 0], 20000, (i) => (i < 10000 ? 5 : 0));
  assert.ok(Math.abs(env[2400] - 2.5) < 0.1);
  assert.ok(env[9999] > 4.9);
  assert.ok(env[19999] < 0.01);
  const tap = run("x", [100, 0.1, 1, 1, 0, 0], 4000, (i) => (i < 10 ? 5 : 0));
  assert.ok(tap.env[3999] > 3.5); // a short gate still runs through the curve
});

test("the quantizer snaps to the scale and reports new notes", () => {
  const major = SCALES[1].notes;
  assert.equal(nearest(3.4, major, 0), 4);
  assert.equal(nearest(-0.8, major, 0), -1);
  assert.equal(nearest(0.1, major, 2), 1); // D major has C sharp instead of C
  const process = quantizer.create(RATE);
  const out = new Float64Array(2);
  const step = (volts: number, n = 1) => {
    for (let i = 0; i < n; i++) process(Float64Array.of(volts), Float64Array.of(1, 0), out, new Int8Array());
    return [out[0] * 12, out[1]];
  };
  assert.deepEqual(step(0.02), [0, 5]);
  assert.deepEqual(step(0.02, 1000), [0, 0]);
  assert.deepEqual(step(1.05 / 12), [0, 0]); // barely closer to D: stays
  assert.deepEqual(step(2 / 12), [2, 5]);
});

test("formulas are kept in files and can be typed in the console", async () => {
  const patch = new Patch(RATE);
  patch.apply({ op: "add", type: "curve", id: "curve1" });
  patch.apply({ op: "add", type: "quant", id: "quant1" });
  const host = { patch, run: (c: never) => patch.apply(c) } as never;
  assert.equal((await execute("formula curve1 x + sin(3x)", host)).ok, true);
  assert.match((await execute("formula curve1 q*x", host)).lines[0], /no knob/);
  assert.equal(patch.modules()[0].text, "x + sin(3x)");
  assert.equal((await execute("set quant1.scale blues", host)).ok, true);
  assert.equal((await execute("set quant1.root f#", host)).ok, true);
  assert.equal((await execute("set curve1.a -2.5", host)).ok, true);
  const text = stringify(toFile(patch, "x"));
  assert.deepEqual(checkPatch(text).file!.modules[0].formula, "x + sin(3x)");
  assert.match(checkPatch(text.replace("x + sin(3x)", "sin(")).errors[0], /curve1: /);
  const copy = new Patch(RATE);
  patch.commands().forEach((c) => copy.apply(c));
  assert.equal(copy.modules()[0].text, "x + sin(3x)");
});
