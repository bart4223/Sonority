import { test } from "node:test";
import assert from "node:assert/strict";
import { changes, History, LIMIT } from "../src/core/history.ts";
import { Patch } from "../src/core/patch.ts";
import { stringify, toCommands, toFile, type PatchFile } from "../src/core/patchfile.ts";
import { samples } from "../src/core/samples.ts";

const build = (file: PatchFile) => {
  const patch = new Patch(48000);
  toCommands(file).forEach((c) => patch.apply(c));
  return patch;
};

test("a state counts once it stays; undo and redo go back and forth", () => {
  const history = new History("a");
  assert.equal(history.canUndo, false);
  history.watch("b1"); // still turning
  history.watch("b2");
  history.watch("b2");
  assert.equal(history.undo("b2"), "a");
  assert.equal(history.canRedo, true);
  assert.equal(history.redo("a"), "b2");
  assert.equal(history.redo("b2"), null);
});

test("undo takes a change that has not settled yet, a new change ends redo", () => {
  const history = new History("a");
  history.watch("b");
  assert.equal(history.undo("b"), "a");
  assert.equal(history.redo("c"), null);
  assert.equal(history.undo("c"), "a");
});

test("only the last steps are kept", () => {
  const history = new History("0");
  for (let i = 1; i <= LIMIT + 5; i++) history.commit(String(i));
  let state = String(LIMIT + 5);
  let steps = 0;
  for (let next; (next = history.undo(state)) !== null; state = next) steps++;
  assert.equal(steps, LIMIT);
  assert.equal(state, "5");
});

test("the changes lead from any sample to any other one", () => {
  const files = samples.map((s) => toFile(build(s.file), s.file.name));
  for (const from of files) {
    for (const to of files) {
      const patch = build(from);
      for (const command of changes(toFile(patch, from.name), to)) patch.apply(command);
      assert.equal(stringify(toFile(patch, to.name)), stringify(to), `${from.name} -> ${to.name}`);
    }
  }
});

test("a removed module comes back at its place, the others stay as they are", () => {
  const patch = build(samples[0].file);
  const before = toFile(patch, "x");
  patch.apply({ op: "remove", id: before.modules[0].id });
  const commands = changes(toFile(patch, "x"), before);
  assert.deepEqual(commands.filter((c) => c.op === "remove"), []);
  assert.equal(commands.filter((c) => c.op === "add").length, 1);
  commands.forEach((c) => patch.apply(c));
  assert.equal(stringify(toFile(patch, "x")), stringify(before));
});
