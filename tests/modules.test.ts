import { test } from "node:test";
import assert from "node:assert/strict";
import { vco } from "../src/core/modules/vco.ts";
import { fromPosition, toPosition } from "../src/core/scale.ts";

const RATE = 48000;

/** Strength of one frequency in a signal of one second. */
function level(s: number[], freq: number): number {
  let re = 0;
  let im = 0;
  s.forEach((v, i) => {
    re += v * Math.cos((2 * Math.PI * freq * i) / RATE);
    im += v * Math.sin((2 * Math.PI * freq * i) / RATE);
  });
  return (2 * Math.hypot(re, im)) / s.length;
}

test("PolyBLEP lowers aliasing of saw and square", () => {
  const freq = 5000; // the 7th harmonic (35 kHz) folds back to 13 kHz
  const process = vco.create(RATE);
  const inputs = new Float64Array(1);
  const params = Float64Array.of(freq);
  const outputs = new Float64Array(3);
  const saw: number[] = [];
  const square: number[] = [];
  for (let i = 0; i < RATE; i++) {
    process(inputs, params, outputs, new Int8Array());
    saw.push(outputs[1]);
    square.push(outputs[2]);
  }
  const naivePhase = (i: number) => ((i * freq) / RATE) % 1;
  const naiveSaw = Array.from({ length: RATE }, (_, i) => 5 * (2 * naivePhase(i) - 1));
  const naiveSquare = Array.from({ length: RATE }, (_, i) => (naivePhase(i) < 0.5 ? 5 : -5));
  assert.ok(level(saw, 13000) < 0.5 * level(naiveSaw, 13000));
  assert.ok(level(square, 13000) < 0.5 * level(naiveSquare, 13000));
});

test("knob mapping is exponential for frequencies, reversible and clamped", () => {
  const spec = vco.params[0];
  assert.equal(fromPosition(spec, 0), spec.min);
  assert.ok(Math.abs(fromPosition(spec, 1) - spec.max) < 1e-9);
  assert.ok(Math.abs(fromPosition(spec, toPosition(spec, 220)) - 220) < 1e-9);
  assert.equal(fromPosition(spec, Number.NaN), spec.min);
});
