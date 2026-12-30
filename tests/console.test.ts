import { test } from "node:test";
import assert from "node:assert/strict";
import { commands, complete, execute, suggestion, type Host } from "../src/core/console.ts";
import { Patch } from "../src/core/patch.ts";

function rig() {
  const patch = new Patch(48000);
  const log: string[] = [];
  const host: Host = {
    patch,
    run: (c) => patch.apply(c),
    add: (type, id) => patch.apply({ op: "add", type, id }),
    remove: (id) => patch.apply({ op: "remove", id }),
    play: (on) => void log.push(on ? "start" : "stop"),
    arrange: (mode) => void log.push(`arrange ${mode}`),
    save: (name) => `saved ${name}`,
    load: () => void log.push("load"),
    sample: (id) => {
      log.push(`sample ${id}`);
      return id !== "siren";
    },
    edit: () => void log.push("edit"),
    record: (on) => `record ${on}`,
    format: (format) => `format ${format}`,
    fresh: () => {
      log.push("new");
      return true;
    },
    undo: () => "Undone",
    redo: () => "Done again",
    midi: () => "no keyboard",
    dark: (mode) => {
      log.push(`dark ${mode}`);
      return mode ?? "on";
    },
  };
  return { patch, host, log, run: (line: string) => execute(line, host) };
}

test("modules are added, patched, turned and removed", async () => {
  const { patch, run } = rig();
  for (const line of ["add vco", "add out main", "patch vco1.saw -> main.in", "set vco1.freq 220hz", "set main.volume 20%"]) {
    assert.equal((await run(line)).ok, true, line);
  }
  assert.deepEqual(patch.cables(), [["vco1.saw", "main.left"]]);
  assert.equal(patch.modules()[0].values[0], 220);
  assert.ok((await run("list")).lines.includes("vco1.saw -> main.left"));
  await run("unpatch main.in");
  await run("remove vco1");
  assert.deepEqual(patch.modules().map((m) => m.id), ["main"]);
});

test("values take the units of the knobs and stay in range", async () => {
  const { patch, run } = rig();
  await run("add adsr");
  await run("add out");
  await run("set adsr1.attack 200ms");
  assert.equal(patch.modules()[0].values[0], 0.2);
  await run("set adsr1.sustain 0,5");
  assert.equal(patch.modules()[0].values[2], 0.5);
  assert.match((await run("set out1.volume 25")).lines[0], /goes from 0 % to 100 %/);
  assert.match((await run("set adsr1.attack 3hz")).lines[0], /given in s/);
  assert.match((await run("set out1.on 1")).lines[0], /No parameter/);
});

test("steps count from one", async () => {
  const { patch, run } = rig();
  await run("add seq");
  await run("step seq1 1 11");
  await run("step seq1 3 -");
  const data = patch.modules()[0].data;
  assert.equal(data[0], 10);
  assert.equal(data[2], -1);
  assert.equal((await run("step seq1 17 1")).ok, false);
});

test("typos get a suggestion, wrong calls their usage", async () => {
  const { run } = rig();
  await run("add vco");
  assert.match((await run("pacth a b")).lines[0], /did you mean "patch"/);
  assert.match((await run("remove vc01")).lines[0], /did you mean "vco1"/);
  assert.match((await run("set vco1.freg 1")).lines[0], /did you mean "vco1.freq"/);
  assert.match((await run("patch vco1.saw")).lines[0], /Usage: patch/);
});

test("completion follows the table", async () => {
  const { patch, run } = rig();
  await run("add vco");
  await run("add out");
  assert.deepEqual(complete("pa", patch), { head: "", candidates: ["patch"], more: true });
  assert.deepEqual(complete("patch vco1.s", patch).candidates, ["vco1.sine", "vco1.saw", "vco1.square"]);
  assert.deepEqual(complete("patch vco1.saw ", patch).candidates, ["vco1.pitch", "out1.left", "out1.right"]);
  assert.equal(suggestion("set vco1.f", patch), "req");
  assert.equal(suggestion("set ", patch), "");
});

test("help knows every command, start, stop and arrange reach the app", async () => {
  const { run, log } = rig();
  const help = (await run("help")).lines.join("\n");
  for (const c of commands) assert.ok(help.includes(c.usage), c.name);
  for (const line of ["start", "stop", "arrange even"]) await run(line);
  assert.deepEqual(log, ["start", "stop", "arrange even"]);
});

test("dark mode is switched by application.dark, in any case", async () => {
  const { patch, run, log } = rig();
  for (const line of ["application.dark on", "Application.Dark Auto", "application.dark"]) assert.equal((await run(line)).ok, true, line);
  assert.deepEqual(log, ["dark on", "dark auto", "dark undefined"]);
  assert.equal((await run("application.dark maybe")).ok, false);
  assert.deepEqual(complete("Appl", patch).candidates, ["application.dark"]);
  assert.deepEqual(complete("application.dark o", patch).candidates, ["on", "off"]);
});

test("files, samples and editor reach the app", async () => {
  const { patch, run, log } = rig();
  assert.deepEqual((await run("save tune")).lines, ["saved tune"]);
  for (const line of ["load", "sample bass", "edit"]) await run(line);
  assert.deepEqual(log, ["load", "sample bass", "edit"]);
  assert.deepEqual((await run("sample siren")).lines, ["Not loaded"]);
  assert.match((await run("sample bas")).lines[0], /did you mean "bass"/);
  assert.ok((await run("sample")).lines.some((l) => l.startsWith("siren")));
  assert.deepEqual(complete("sample ar", patch).candidates, ["arpeggio"]);
});

test("new asks the app for an empty rack", async () => {
  const { log, run } = rig();
  assert.deepEqual((await run("new")).lines, ["Empty rack"]);
  assert.deepEqual(log, ["new"]);
});
