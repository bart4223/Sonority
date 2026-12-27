import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { checkPatch } from "../src/core/patchfile.ts";

const folder = new URL("../samples/", import.meta.url);

test("every patch file in samples/ can be loaded", () => {
  const names = readdirSync(folder).filter((n) => n.endsWith(".json"));
  assert.ok(names.length > 0);
  for (const name of names) assert.deepEqual(checkPatch(readFileSync(new URL(name, folder), "utf8")).errors, [], name);
});
