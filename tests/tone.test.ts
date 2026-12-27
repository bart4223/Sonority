import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_FREQ, MIN_FREQ, Tone, freqToSlider, sliderToFreq } from "../src/core/tone.ts";

const RATE = 48000;
const render = (tone: Tone, n: number) => Array.from({ length: n }, () => tone.next());
const peak = (s: number[]) => Math.max(...s.map(Math.abs));

test("silent until the gate opens", () => {
  assert.equal(peak(render(new Tone(RATE), 1000)), 0);
});

test("full volume swings 5 V", () => {
  const tone = new Tone(RATE);
  tone.setVolume(1);
  tone.setGate(true);
  render(tone, RATE);
  assert.ok(Math.abs(peak(render(tone, RATE)) - 5) < 0.01);
});

test("plays the requested frequency", () => {
  const tone = new Tone(RATE);
  tone.setFreq(440);
  tone.setGate(true);
  render(tone, RATE);
  const s = render(tone, RATE);
  const risingZeros = s.filter((v, i) => i > 0 && s[i - 1] < 0 && v >= 0).length;
  assert.ok(Math.abs(risingZeros - 440) <= 1, String(risingZeros));
});

test("starts and stops without a jump", () => {
  const tone = new Tone(RATE);
  tone.setVolume(1);
  tone.setGate(true);
  const s = render(tone, 2000);
  tone.setGate(false);
  s.push(...render(tone, 4000));
  const step = Math.max(...s.map((v, i) => (i ? Math.abs(v - s[i - 1]) : Math.abs(v))));
  assert.ok(step < 0.2, String(step));
  assert.ok(Math.abs(s.at(-1)!) < 0.01);
});

test("slider mapping is exponential, reversible and clamped", () => {
  assert.equal(sliderToFreq(0), MIN_FREQ);
  assert.ok(Math.abs(sliderToFreq(1) - MAX_FREQ) < 1e-9);
  assert.ok(Math.abs(sliderToFreq(freqToSlider(220)) - 220) < 1e-9);
  assert.equal(sliderToFreq(Number.NaN), MIN_FREQ);
});
