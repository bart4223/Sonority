import { test } from "node:test";
import assert from "node:assert/strict";
import { Patch } from "../src/core/patch.ts";
import { checkPatch, formatHelp, stringify, toCommands, toFile, type PatchFile } from "../src/core/patchfile.ts";
import { samples } from "../src/core/samples.ts";

const build = (file: PatchFile) => {
  const patch = new Patch(48000);
  toCommands(file).forEach((c) => patch.apply(c));
  return patch;
};

test("every sample passes the check, survives a round trip and sounds", () => {
  for (const { id, file } of samples) {
    const check = checkPatch(stringify(file));
    assert.deepEqual([check.errors, check.notes], [[], []], id);
    const patch = build(check.file!);
    // cables come back in the order of the modules they plug into
    const sorted = (f: PatchFile) => ({ ...f, cables: [...f.cables].sort() });
    assert.deepEqual(sorted(toFile(patch, file.name)), sorted(file), id);
    for (const m of patch.modules()) if (m.type.type === "out") patch.apply({ op: "set", target: `${m.id}.on`, value: 1 });
    for (const m of patch.modules()) if (m.type.type === "keys") patch.apply({ op: "note", id: m.id, note: 0, on: true });
    let peak = 0;
    for (let i = 0; i < 96000; i++) peak = Math.max(peak, Math.abs(patch.next()));
    assert.ok(peak > 0.3 && peak <= 5, `${id}: ${peak}`);
  }
});

test("positions are kept", () => {
  const patch = build(samples[0].file);
  const file = toFile(patch, "x", new Map([["vco1", { x: 16, y: 24 }]]));
  assert.deepEqual(checkPatch(stringify(file)).file!.modules.find((m) => m.id === "vco1")!.at, [16, 24]);
});

test("broken patches are explained", () => {
  const errors = (text: string) => checkPatch(text).errors.join("\n");
  assert.match(errors("{"), /Not valid JSON/);
  assert.match(errors("[]"), /A patch is an object/);
  const bad = (modules: unknown[], cables: unknown[] = []) => errors(JSON.stringify({ sonority: 1, modules, cables }));
  assert.match(bad([{ id: "a", type: "vcoo" }]), /did you mean "vco"/);
  assert.match(bad([{ id: "a", type: "vco" }, { id: "a", type: "vco" }]), /used twice/);
  assert.match(bad([{ id: "a", type: "vco", knobs: { freq: 1e9 } }]), /a.freq must be 0.1 to 8000/);
  assert.match(bad([{ id: "s", type: "seq", steps: [1] }]), /16 entries/);
  assert.match(bad([{ id: "a", type: "vco" }, { id: "o", type: "out" }], [["a.sin", "o.in"]]), /did you mean "a.sine"/);
  assert.match(bad([{ id: "o", type: "out" }], [["o.speaker", "o.in"]]), /no output/);
  const check = checkPatch(`{"sonority":1,"modules":[],"colour":1}`);
  assert.ok(check.file && check.notes[0].includes("ignored"));
});

test("the help names every module type and knob", () => {
  const help = formatHelp().join("\n");
  for (const word of ["clock", "seq", "adsr", "vco", "vca", "scope", "out", "tempo", "release"]) assert.ok(help.includes(word), word);
});
