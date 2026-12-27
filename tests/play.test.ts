import { test } from "node:test";
import assert from "node:assert/strict";
import { keys } from "../src/core/modules/keys.ts";
import { createPlayer, KEY_NOTES, midiNote } from "../src/core/player.ts";
import { encodeWav, zipOne } from "../src/core/wav.ts";
import { Patch } from "../src/core/patch.ts";
import { execute } from "../src/core/console.ts";

const RATE = 48000;

function keyboard(octave = 0, glide = 0) {
  const process = keys.create(RATE);
  const out = new Float64Array(2);
  const step = (n = 1) => {
    for (let i = 0; i < n; i++) process(new Float64Array(), Float64Array.of(octave, glide), out, new Int8Array());
    return { pitch: out[0], gate: out[1] };
  };
  return { note: process.note!, step };
}

test("pitch is one volt per octave, the gate follows the key", () => {
  const k = keyboard(1);
  k.note(7, true);
  assert.deepEqual(k.step(1000), { pitch: 1 + 7 / 12, gate: 5 });
  k.note(7, false);
  assert.equal(k.step().gate, 0);
  assert.equal(k.step().pitch, 1 + 7 / 12); // the fading note keeps its pitch
});

test("the last key wins, releasing it goes back to the one still held", () => {
  const k = keyboard();
  k.note(0, true);
  k.step(1000);
  k.note(12, true);
  assert.equal(k.step().gate, 0); // one low sample starts the envelope again
  assert.deepEqual(k.step(1000), { pitch: 1, gate: 5 });
  k.note(12, false);
  assert.deepEqual(k.step(), { pitch: 0, gate: 5 });
});

test("the shortest tap is still a gate", () => {
  const k = keyboard();
  k.note(0, true);
  k.note(0, false);
  assert.equal(k.step().gate, 5);
  assert.equal(k.step(1000).gate, 0);
});

test("glide slides to the next note", () => {
  const k = keyboard(0, 0.1);
  k.note(0, true);
  k.step();
  k.note(12, true);
  const half = k.step(800).pitch;
  assert.ok(half > 0.2 && half < 0.8);
  assert.ok(k.step(RATE).pitch > 0.99);
});

test("a note sounds as long as any source holds it", () => {
  const sent: string[] = [];
  const player = createPlayer((note, on) => sent.push(`${note} ${on ? "on" : "off"}`));
  player.press("key:KeyA", 0);
  player.press("midi:0", 0);
  player.release("key:KeyA");
  assert.ok(player.held(0));
  player.releaseAll("midi:");
  assert.ok(!player.held(0));
  assert.equal(sent.at(-1), "0 off");
  assert.equal(sent.filter((s) => s.endsWith("off")).length, 1);
  assert.equal(KEY_NOTES.get("KeyK"), 12);
});

test("MIDI messages: C3 is the left key, velocity 0 is an off", () => {
  assert.deepEqual(midiNote([0x90, 48, 100]), { note: 0, on: true });
  assert.deepEqual(midiNote([0x93, 60, 0]), { note: 12, on: false });
  assert.deepEqual(midiNote([0x80, 47, 64]), { note: -1, on: false });
  assert.equal(midiNote([0xb0, 1, 2]), null);
});

test("the octave is a whole number", () => {
  const patch = new Patch(RATE);
  patch.apply({ op: "add", type: "keys", id: "keys1" });
  patch.apply({ op: "set", target: "keys1.octave", value: 1.4 });
  assert.equal(patch.modules()[0].values[0], 1);
});

test("WAV has a header and 16 bit samples, the ZIP holds it", () => {
  const wav = encodeWav([Float32Array.of(0, 1), Float32Array.of(-1, 2)], RATE);
  const view = new DataView(wav.buffer);
  assert.equal(new TextDecoder().decode(wav.subarray(0, 4)), "RIFF");
  assert.equal(view.getUint32(24, true), RATE);
  assert.equal(view.getUint32(40, true), 8);
  assert.deepEqual([0, 1, 2, 3].map((i) => view.getInt16(44 + 2 * i, true)), [0, 32767, -32767, 32767]);
  const zip = zipOne("a.wav", wav);
  assert.equal(new DataView(zip.buffer).getUint32(0, true), 0x04034b50);
  assert.deepEqual(zip.subarray(35, 35 + wav.length), wav);
});

test("record and midi reach the app", async () => {
  const host = { record: (on?: boolean) => `record ${on}`, midi: () => "midi asked" } as never;
  assert.deepEqual((await execute("record on", host)).lines, ["record true"]);
  assert.deepEqual((await execute("record", host)).lines, ["record undefined"]);
  assert.equal((await execute("record maybe", host)).ok, false);
  const chosen = { format: (f: string) => `format ${f}` } as never;
  assert.deepEqual((await execute("record mp3", chosen)).lines, ["format mp3"]);
  assert.deepEqual((await execute("midi", host)).lines, ["midi asked"]);
});
