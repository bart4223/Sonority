import { test } from "node:test";
import assert from "node:assert/strict";
import { moduleTypes } from "../src/core/modules/index.ts";
import { formatValue } from "../src/core/scale.ts";
import { samples } from "../src/core/samples.ts";
import { toCommands } from "../src/core/patchfile.ts";
import { Patch } from "../src/core/patch.ts";

const RATE = 48000;

/** Runs one module for "length" samples; input: the voltages of each sample. */
function render(type: string, knobs: Record<string, number>, length: number, input: (i: number) => number[] = () => []) {
  const module = moduleTypes.get(type)!;
  const process = module.create(RATE);
  const inputs = new Float64Array(module.inputs.length);
  const params = Float64Array.from(module.params, (p) => knobs[p.name] ?? p.value);
  const outputs = new Float64Array(module.outputs.length);
  const result = module.outputs.map(() => new Float64Array(length));
  for (let i = 0; i < length; i++) {
    inputs.fill(0);
    input(i).forEach((v, n) => (inputs[n] = v));
    process(inputs, params, outputs, new Int8Array());
    result.forEach((r, n) => (r[i] = outputs[n]));
  }
  return result;
}

const rms = (s: Float64Array, from = 0, to = s.length) => Math.sqrt(s.subarray(from, to).reduce((sum, v) => sum + v * v, 0) / (to - from));
const sine = (freq: number) => (i: number) => [5 * Math.sin((2 * Math.PI * freq * i) / RATE)];

test("the filter passes and stops the right side of the cutoff", () => {
  const knobs = { cutoff: 1000, res: 0 };
  const [lowOfLow, , highOfLow] = render("vcf", knobs, RATE, sine(100));
  const [lowOfHigh, , highOfHigh] = render("vcf", knobs, RATE, sine(10000));
  assert.ok(rms(lowOfLow) > 3 && rms(lowOfHigh) < 0.1);
  assert.ok(rms(highOfHigh) > 3 && rms(highOfLow) < 0.1);
});

test("the filter stays finite with full resonance and a wild cutoff voltage", () => {
  const out = render("vcf", { res: 1, depth: 1, cutoff: 12000 }, RATE, (i) => [i % 200 < 100 ? 5 : -5, i % 977 < 400 ? 8 : -8]);
  for (const signal of out) assert.ok(signal.every((v) => Math.abs(v) <= 10));
});

test("one volt at the cutoff input is one octave", () => {
  const [a] = render("vcf", { cutoff: 2000, res: 0.9, depth: 1 }, RATE, sine(2000));
  const [b] = render("vcf", { cutoff: 1000, res: 0.9, depth: 1 }, RATE, (i) => [sine(2000)(i)[0], 1]);
  assert.ok(Math.abs(rms(a) - rms(b)) < 1e-6);
});

test("LFO: rate, level and waves that start together", () => {
  const [s, tri, saw, square] = render("lfo", { rate: 2, level: 0.5 }, RATE);
  assert.ok(Math.abs(s[RATE / 8] - 2.5) < 0.01 && Math.abs(tri[RATE / 8] - 2.5) < 0.01);
  assert.ok(Math.abs(s[0]) < 1e-9 && Math.abs(tri[0]) < 1e-9);
  assert.equal(saw[0], -2.5);
  assert.equal(square[0], 2.5);
});

test("noise is bounded, centred, and pink has less of the high frequencies", () => {
  const [white, pink] = render("noise", {}, 10 * RATE); // long enough for the slow parts of pink to average out
  const step = (s: Float64Array) => rms(s.map((v, i) => v - (s[i - 1] ?? 0))) / rms(s);
  for (const signal of [white, pink]) {
    assert.ok(signal.every((v) => Math.abs(v) <= 5));
    assert.ok(Math.abs(signal.reduce((a, b) => a + b, 0) / signal.length) < 0.3);
  }
  assert.ok(step(pink) < 0.6 * step(white));
  assert.notDeepEqual(render("noise", {}, 100)[0], render("noise", {}, 100)[0]);
});

test("the mixer adds its inputs with their levels", () => {
  const [out] = render("mixer", { level1: 1, level2: 0.5, level3: 0, level4: 0.25 }, 1, () => [1, 2, 3, 4]);
  assert.equal(out[0], 3);
});

test("the delay repeats a click after its time, quieter by the feedback", () => {
  const [out] = render("delay", { time: 0.1, feedback: 0.5, mix: 1 }, RATE / 2, (i) => [i === 0 ? 4 : 0]);
  assert.ok(Math.abs(out[4800] - 4) < 0.01);
  assert.ok(Math.abs(out[9600] - 2) < 0.01);
  assert.ok(Math.abs(out[7000]) < 1e-9);
});

test("the reverb leaves a tail that fades, longer in a larger room", () => {
  const burst = (i: number) => [i < 2400 ? sine(440)(i)[0] : 0];
  const [small] = render("reverb", { size: 0, mix: 1 }, 2 * RATE, burst);
  const [large] = render("reverb", { size: 1, mix: 1 }, 2 * RATE, burst);
  assert.ok(rms(large, 4800, 9600) > 0.05);
  assert.ok(rms(large, RATE, RATE + 4800) > 3 * rms(small, RATE, RATE + 4800));
  assert.ok(rms(large, RATE + 43200) < rms(large, 4800, 9600));
});

test("delay time reads as time, the scope still in milliseconds", () => {
  const spec = (type: string, name: string) => moduleTypes.get(type)!.params.find((p) => p.name === name)!;
  assert.equal(formatValue(spec("delay", "time"), 0.45), "450 ms");
  assert.equal(formatValue(spec("scope", "time"), 20), "20 ms");
  assert.equal(formatValue(spec("lfo", "rate"), 0.08), "0.08 Hz");
});

test("every sample is audible over two bars and does not run into the limit", () => {
  for (const { id, file } of samples) {
    const patch = new Patch(RATE);
    toCommands(file).forEach((c) => patch.apply(c));
    for (const m of patch.modules()) if (m.type.type === "out") patch.apply({ op: "set", target: `${m.id}.on`, value: 1 });
    for (const m of patch.modules()) if (m.type.type === "keys") patch.apply({ op: "note", id: m.id, note: 0, on: true });
    const out = new Float64Array(4 * RATE);
    for (let i = 0; i < out.length; i++) out[i] = patch.next();
    const clipped = out.filter((v) => Math.abs(v) >= 4.999).length / out.length;
    const peak = out.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
    console.log(`${id.padEnd(9)} rms ${rms(out).toFixed(2)}  peak ${peak.toFixed(2)}  clipped ${(100 * clipped).toFixed(2)}%`);
    assert.ok(rms(out) > 0.05, id);
    assert.ok(clipped < 0.001, id);
  }
});
