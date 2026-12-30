import { test } from "node:test";
import assert from "node:assert/strict";
import { complete, execute } from "../src/core/console.ts";
import { changes } from "../src/core/history.ts";
import { Patch } from "../src/core/patch.ts";
import { checkPatch, stringify, toCommands, toFile } from "../src/core/patchfile.ts";

const RATE = 48000;

/** A drum machine clocked by hand: one pulse of 10 ms every "gap" seconds. */
function rig() {
  const patch = new Patch(RATE);
  patch.apply({ op: "add", type: "drums", id: "drums1" });
  const host = { patch, run: (c: never) => patch.apply(c) } as never;
  const run = (line: string) => execute(line, host);
  return { patch, run };
}

/** Peak of one output while a clock runs for "seconds". */
function peaks(patch: Patch, seconds: number): Record<string, number> {
  patch.apply({ op: "add", type: "clock", id: "clock1" });
  patch.apply({ op: "patch", from: "clock1.gate", to: "drums1.clock" });
  patch.readLevels();
  for (let i = 0; i < seconds * RATE; i++) patch.next();
  return patch.readLevels();
}

test("the instruments of the pattern sound, each on its output", () => {
  const levels = peaks(rig().patch, 2.5); // one bar at 110 BPM is 2.2 s
  for (const name of ["mix", "kick", "snare", "hat", "open"]) {
    const peak = levels[`drums1.${name}`];
    assert.ok(peak > 0.5 && peak <= 5, `${name}: ${peak}`);
  }
});

test("an empty pattern is silent; beat writes a row and repeats a short one", async () => {
  const { patch, run } = rig();
  for (const track of ["kick", "snare", "hat", "open"]) assert.equal((await run(`beat drums1 ${track} .`)).ok, true);
  assert.equal(peaks(patch, 0.5)["drums1.mix"], 0);
  assert.deepEqual((await run("beat drums1 kick x...")).lines, ["drums1 kick: x...x...x...x..."]);
  assert.ok((await run("list drums1")).lines.includes("drums1 kick  x...x...x...x..."));
  assert.equal((await run("beat drums1 kik x...")).ok, false);
  assert.equal((await run("beat drums1 kick x..")).ok, false);
  assert.match((await run("step drums1 1 2")).lines[0], /has no steps/);
  assert.equal(complete("beat drums1 sn", patch).candidates[0], "snare");
});

test("the pattern is kept in patch files and undone like everything else", async () => {
  const { patch, run } = rig();
  const before = toFile(patch, "x");
  await run("beat drums1 snare x.x.");
  const after = toFile(patch, "x");
  assert.equal(after.modules[0].pattern!.snare, "x.x.x.x.x.x.x.x.");
  const { file, errors } = checkPatch(stringify(after));
  assert.deepEqual(errors, []);
  const copy = new Patch(RATE);
  toCommands(file!).forEach((c) => copy.apply(c));
  assert.equal(stringify(toFile(copy, "x")), stringify(after));
  for (const command of changes(after, before)) patch.apply(command);
  assert.equal(stringify(toFile(patch, "x")), stringify(before));
});

test("a wrong pattern is explained, a track that is left out is silent", () => {
  const load = (extra: object) => checkPatch(JSON.stringify({ sonority: 1, modules: [{ id: "drums1", type: "drums", ...extra }] }));
  assert.match(load({ pattern: { kick: "x" } }).errors[0], /16 characters/);
  assert.match(load({ pattern: { clap: "................" } }).errors[0], /no instrument "clap"/);
  assert.match(load({ steps: [] }).errors[0], /has no "steps"/);
  assert.equal(load({ pattern: {} }).file!.modules[0].pattern!.kick, "................");
});
