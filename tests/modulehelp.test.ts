import { test } from "node:test";
import assert from "node:assert/strict";
import { execute } from "../src/core/console.ts";
import { helpLines, moduleHelp } from "../src/core/modulehelp.ts";
import { moduleTypes } from "../src/core/modules/index.ts";
import { Patch } from "../src/core/patch.ts";

/** Out has a hidden output for the meter. */
const outputs = (type: string) => (type === "out" ? [] : moduleTypes.get(type)!.outputs);

test("every module has a help that names all its inputs, outputs and knobs", () => {
  assert.deepEqual(Object.keys(moduleHelp).sort(), [...moduleTypes.keys()].sort());
  for (const [type, module] of moduleTypes) {
    const help = moduleHelp[type];
    assert.deepEqual(Object.keys(help.inputs), module.inputs, `${type} inputs`);
    assert.deepEqual(Object.keys(help.outputs), outputs(type), `${type} outputs`);
    assert.deepEqual(Object.keys(help.knobs), module.params.filter((p) => !p.hidden).map((p) => p.name), `${type} knobs`);
  }
});

test("the examples use jacks that exist and show their module", () => {
  const split = (path: string) => [path.split(".")[0].replace(/\d+$/, ""), path.split(".")[1]];
  for (const [type, help] of Object.entries(moduleHelp)) {
    for (const [from, to] of help.example) {
      const [source, output] = split(from);
      const [target, input] = split(to);
      assert.ok(outputs(source).includes(output), `${type}: ${from}`);
      assert.ok(moduleTypes.get(target)!.inputs.includes(input), `${type}: ${to}`);
    }
    assert.ok(help.example.flat().some((path) => split(path)[0] === type), type);
  }
});

test("help explains a module type or a module in the rack", async () => {
  const patch = new Patch(48000);
  patch.apply({ op: "add", type: "vco", id: "lead" });
  const host = { patch } as never;
  assert.deepEqual((await execute("help vco", host)).lines, helpLines("vco"));
  assert.deepEqual((await execute("help lead", host)).lines, helpLines("vco"));
  assert.equal((await execute("help nothing", host)).ok, false);
});
