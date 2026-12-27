import { test } from "node:test";
import assert from "node:assert/strict";
import { keys } from "../src/core/modules/keys.ts";
import { Patch } from "../src/core/patch.ts";

const RATE = 48000;

/** A keyboard with "count" voices; step() returns [semitones, gate] per voice. */
function board(count: number) {
  const process = keys.create(RATE);
  process.setVoices!(count);
  const outputs = Array.from({ length: count }, () => new Float64Array(2));
  const step = (n = 1) => {
    for (let i = 0; i < n; i++) process.spread!(Float64Array.of(0, 0, count), outputs);
    return outputs.map((o) => [Math.round(o[0] * 12), o[1]]);
  };
  return { step, on: (note: number) => process.note!(note, true), off: (note: number) => process.note!(note, false) };
}

test("a chord gets one voice per note", () => {
  const b = board(3);
  [0, 4, 7].forEach(b.on);
  assert.deepEqual(b.step(), [[0, 5], [4, 5], [7, 5]]);
  b.step(1000);
  b.off(4);
  assert.deepEqual(b.step(), [[0, 5], [4, 0], [7, 5]]); // the pitch stays for the release
});

test("a new note takes the voice that was released longest ago", () => {
  const b = board(3);
  [0, 4, 7].forEach(b.on);
  b.step(1000);
  b.off(7);
  b.off(0);
  b.on(9);
  assert.deepEqual(b.step().map((v) => v[0]), [0, 4, 9]);
});

test("when all voices are busy the oldest is stolen and comes back later", () => {
  const b = board(2);
  [0, 4].forEach(b.on);
  b.step(1000);
  b.on(7);
  assert.deepEqual(b.step(), [[7, 0], [4, 5]]); // one low sample, the envelope starts again
  assert.deepEqual(b.step(), [[7, 5], [4, 5]]);
  b.step(1000);
  b.off(7);
  assert.deepEqual(b.step(), [[0, 5], [4, 5]]);
  b.off(0);
  b.off(4);
  assert.deepEqual(b.step().map((v) => v[1]), [0, 0]);
});

function voicePatch(voices: number) {
  const patch = new Patch(RATE);
  for (const [type, id] of [["keys", "keys1"], ["vco", "vco1"], ["lfo", "lfo1"], ["adsr", "adsr1"], ["vca", "vca1"], ["reverb", "reverb1"], ["out", "out1"]]) {
    patch.apply({ op: "add", type, id });
  }
  for (const [from, to] of [["keys1.pitch", "vco1.pitch"], ["keys1.gate", "adsr1.gate"], ["vco1.sine", "vca1.in"], ["adsr1.env", "vca1.cv"], ["vca1.out", "out1.in"]]) {
    patch.apply({ op: "patch", from, to });
  }
  patch.apply({ op: "set", target: "vca1.gain", value: 0 });
  patch.apply({ op: "set", target: "keys1.voices", value: voices });
  patch.apply({ op: "set", target: "out1.on", value: 1 });
  patch.apply({ op: "set", target: "out1.volume", value: 0.2 });
  return patch;
}
const widths = (patch: Patch) => Object.fromEntries(patch.modules().map((m) => [m.id, m.voices]));
const loudness = (patch: Patch) => {
  let sum = 0;
  for (let i = 0; i < RATE; i++) sum += patch.next() ** 2;
  return Math.sqrt(sum / RATE);
};

test("only the modules behind the keyboard exist once per voice", () => {
  const patch = voicePatch(4);
  assert.deepEqual(widths(patch), { keys1: 4, vco1: 4, lfo1: 1, adsr1: 4, vca1: 4, reverb1: 1, out1: 1 });
  patch.apply({ op: "set", target: "keys1.voices", value: 2 });
  assert.equal(widths(patch).vco1, 2);
  patch.apply({ op: "unpatch", to: "vco1.pitch" });
  assert.equal(widths(patch).vco1, 1);
});

test("a second note adds to the sound with voices, and replaces the first without", () => {
  const play = (voices: number, notes: number[]) => {
    const patch = voicePatch(voices);
    notes.forEach((note) => patch.apply({ op: "note", id: "keys1", note, on: true }));
    loudness(patch);
    return loudness(patch);
  };
  assert.ok(play(2, [0, 7]) > 1.3 * play(2, [0]));
  assert.ok(play(1, [0, 7]) < 1.1 * play(1, [0]));
});

test("a feedback loop behind the keyboard ends", () => {
  const patch = voicePatch(3);
  patch.apply({ op: "add", type: "mixer", id: "mixer1" });
  patch.apply({ op: "patch", from: "vca1.out", to: "mixer1.in1" });
  patch.apply({ op: "patch", from: "mixer1.out", to: "vco1.pitch" });
  patch.apply({ op: "patch", from: "keys1.pitch", to: "mixer1.in2" });
  assert.equal(widths(patch).mixer1, 3);
  assert.ok(Number.isFinite(loudness(patch)));
});
