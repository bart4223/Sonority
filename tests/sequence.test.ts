import { test } from "node:test";
import assert from "node:assert/strict";
import { Patch, type Command } from "../src/core/patch.ts";

const RATE = 48000;
const SIXTEENTH = RATE / 8; // at 120 BPM

function rig(commands: Command[] = []): Patch {
  const p = new Patch(RATE);
  for (const type of ["clock", "seq", "adsr", "out"]) p.apply({ op: "add", type, id: `${type}1` });
  p.apply({ op: "set", target: "clock1.tempo", value: 120 });
  p.apply({ op: "patch", from: "clock1.gate", to: "seq1.clock" });
  commands.forEach((c) => p.apply(c));
  return p;
}

const run = (p: Patch, n: number) => {
  for (let i = 0; i < n; i++) p.next();
  return p.readLevels();
};

test("the clock gives eight pulses per second at 120 BPM", () => {
  const p = rig([{ op: "patch", from: "clock1.gate", to: "out1.in" }, { op: "set", target: "out1.on", value: 1 }, { op: "set", target: "out1.volume", value: 1 }]);
  run(p, RATE);
  let rising = 0;
  let last = 5;
  for (let i = 0; i < RATE; i++) {
    const v = p.next();
    if (v > 2.5 && last <= 2.5) rising++;
    last = v;
  }
  assert.ok(Math.abs(rising - 8) <= 1, String(rising));
});

test("the sequencer moves one step per pulse and starts again after sixteen", () => {
  const p = rig();
  run(p, 100);
  assert.equal(p.readPositions().seq1, 0);
  run(p, SIXTEENTH);
  assert.equal(p.readPositions().seq1, 1);
  run(p, 15 * SIXTEENTH);
  assert.equal(p.readPositions().seq1, 0);
});

test("notes give pitch and gate, rests keep the pitch and close the gate", () => {
  const p = rig([{ op: "step", id: "seq1", step: 0, value: 5 }, { op: "step", id: "seq1", step: 1, value: -1 }]);
  let levels = run(p, 100);
  assert.equal(levels["seq1.pitch"], 1); // row 5 is one octave up: 1 V
  assert.equal(levels["seq1.gate"], 5);
  run(p, SIXTEENTH - 100);
  levels = run(p, 100);
  assert.equal(levels["seq1.pitch"], 1);
  assert.equal(levels["seq1.gate"], 0);
});

test("the envelope rises, holds and fades out", () => {
  const p = rig([
    { op: "step", id: "seq1", step: 0, value: 0 },
    { op: "patch", from: "seq1.gate", to: "adsr1.gate" },
    { op: "set", target: "adsr1.decay", value: 0.01 },
    { op: "set", target: "adsr1.release", value: 0.01 },
    { op: "step", id: "seq1", step: 1, value: -1 },
  ]);
  assert.ok(run(p, 1000)["adsr1.env"] > 4.9);
  run(p, 1000);
  assert.ok(Math.abs(run(p, 500)["adsr1.env"] - 2) < 0.1); // sustain 40 %
  run(p, SIXTEENTH);
  assert.ok(run(p, 100)["adsr1.env"] < 0.05);
});

test("the pattern survives a rebuild from commands and is kept in range", () => {
  const p = rig([{ op: "step", id: "seq1", step: 3, value: 99 }]);
  const copy = new Patch(RATE);
  p.commands().forEach((c) => copy.apply(c));
  const data = (x: Patch) => x.modules().find((m) => m.id === "seq1")!.data;
  assert.equal(data(copy)[3], 10);
  assert.deepEqual(data(copy), data(p));
  assert.throws(() => p.apply({ op: "step", id: "seq1", step: 16, value: 0 }), /No step/);
});
