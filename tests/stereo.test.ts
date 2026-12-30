import { test } from "node:test";
import assert from "node:assert/strict";
import { execute } from "../src/core/console.ts";
import { delay } from "../src/core/modules/delay.ts";
import { encodeMp3 } from "../src/core/mp3.ts";
import { Patch } from "../src/core/patch.ts";
import { checkPatch, toCommands } from "../src/core/patchfile.ts";
import { encodeWav } from "../src/core/wav.ts";

const RATE = 48000;

function rig(modules: string[], cables: [string, string][]) {
  const patch = new Patch(RATE);
  for (const id of modules) patch.apply({ op: "add", type: id.replace(/\d+$/, ""), id });
  for (const [from, to] of cables) patch.apply({ op: "patch", from, to });
  if (modules.includes("out1")) {
    patch.apply({ op: "set", target: "out1.volume", value: 1 });
    patch.apply({ op: "set", target: "out1.on", value: 1 });
  }
  return patch;
}

/** Energy of both sides over "seconds", from "start" on. */
function energy(patch: Patch, seconds: number, start = 0): [number, number] {
  let left = 0;
  let right = 0;
  for (let i = 0; i < (start + seconds) * RATE; i++) {
    const l = patch.next();
    if (i < start * RATE) continue;
    left += l * l;
    right += patch.right * patch.right;
  }
  return [left, right];
}

test("one cable to Out, left or right, plays on both sides", () => {
  for (const input of ["left", "right", "in"]) {
    const [left, right] = energy(rig(["vco1", "out1"], [["vco1.sine", `out1.${input}`]]), 0.2);
    assert.ok(left > 0 && left === right, `${input}: ${left} ${right}`);
  }
});

test("two cables keep the sides apart", () => {
  const patch = rig(["vco1", "vca1", "out1"], [["vco1.sine", "out1.left"], ["vca1.out", "out1.right"]]);
  const [left, right] = energy(patch, 0.2);
  assert.ok(left > 0);
  assert.equal(right, 0);
});

test("pan moves the sound without changing its loudness", () => {
  const at = (value: number) => {
    const patch = rig(["vco1", "pan1", "out1"], [["vco1.sine", "pan1.in"], ["pan1.left", "out1.left"], ["pan1.right", "out1.right"]]);
    patch.apply({ op: "set", target: "pan1.pan", value });
    return energy(patch, 0.5, 0.2);
  };
  const [l, r] = at(-1);
  assert.ok(r < l * 1e-6);
  const [ml, mr] = at(0);
  assert.ok(Math.abs(ml - mr) < ml * 0.001);
  assert.ok(Math.abs(ml + mr - l) < l * 0.001);
});

test("a voltage moves pan too", () => {
  const patch = rig(["vco1", "lfo1", "pan1", "out1"], [["vco1.sine", "pan1.in"], ["lfo1.square", "pan1.cv"], ["pan1.left", "out1.left"], ["pan1.right", "out1.right"]]);
  patch.apply({ op: "set", target: "lfo1.rate", value: 1 });
  const [l1, r1] = energy(patch, 0.3, 0.1); // +5 V: right
  const [l2, r2] = energy(patch, 0.3, 0.2); // -5 V: left
  assert.ok(r1 > 100 * l1 && l2 > 100 * r2);
});

test("the echoes of the delay jump from side to side, out has them all", () => {
  const run = delay.create(RATE);
  const params = Float64Array.of(0.1, 0.5, 1); // time, feedback, only the echoes
  const outputs = new Float64Array(3);
  const heard: string[] = [];
  for (let i = 0; i < 0.45 * RATE; i++) {
    run(Float64Array.of(i === 0 ? 4 : 0), params, outputs, new Int8Array());
    const [all, left, right] = outputs;
    // the time does not fall on a sample exactly, so the echo spreads over two
    if (all > 0.1) heard.push(`${Math.round((10 * i) / RATE)} ${left > right ? "left" : "right"} ${Math.round(all)}`);
    assert.ok(Math.abs(all - left - right) < 1e-9);
  }
  assert.deepEqual([...new Set(heard)], ["1 left 4", "2 right 2", "3 left 1", "4 right 1"]);
});

test("the reverb has two different sides, out is the left one", () => {
  const patch = rig(["noise1", "reverb1", "out1"], [["noise1.white", "reverb1.in"], ["reverb1.left", "out1.left"], ["reverb1.right", "out1.right"]]);
  let difference = 0;
  for (let i = 0; i < RATE; i++) difference += Math.abs(patch.next() - patch.right);
  assert.ok(difference / RATE > 0.1);
  const levels = patch.readLevels();
  assert.equal(levels["reverb1.out"], levels["reverb1.left"]);
});

test("patches from before stereo load, console takes the old name too", async () => {
  const { file, errors } = checkPatch(JSON.stringify({ sonority: 1, modules: [{ id: "vco1", type: "vco" }, { id: "out1", type: "out" }], cables: [["vco1.sine", "out1.in"]] }));
  assert.deepEqual(errors, []);
  assert.deepEqual(file!.cables, [["vco1.sine", "out1.left"]]);
  const patch = new Patch(RATE);
  toCommands(file!).forEach((c) => patch.apply(c));
  const host = { patch, run: (c: never) => patch.apply(c) } as never;
  assert.ok((await execute("unpatch out1.in", host)).ok);
  assert.deepEqual(patch.cables(), []);
  const reply = await execute("patch vco1.saw out1.in", host);
  assert.ok(reply.ok, reply.lines.join());
  assert.deepEqual(patch.cables(), [["vco1.saw", "out1.left"]]);
});

test("WAV and MP3 in stereo", async () => {
  const wav = encodeWav([Float32Array.of(0.5, -0.5, 1, 0)], RATE, 2);
  const view = new DataView(wav.buffer);
  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint32(28, true), 4 * RATE);
  assert.equal(view.getUint32(40, true), 8);
  const tone = Float32Array.from({ length: 4 * RATE }, (_, i) => 0.5 * Math.sin((2 * Math.PI * (i % 2 ? 660 : 440) * (i >> 1)) / RATE));
  const mp3 = await encodeMp3([tone], RATE, undefined, 2);
  assert.notEqual(mp3[3] >> 6, 3); // not mono
  assert.ok(Math.abs(mp3.length - 2 * 24000) < 3000, `${mp3.length} bytes`);
});
