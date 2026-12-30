// Patches as JSON: writing, checking with readable messages, and the commands that rebuild them.
import type { Command, Patch } from "./patch.ts";
import { moduleTypes } from "./modules/index.ts";
import { SCALE, STEPS, REST } from "./modules/sequencer.ts";
import { meant } from "./text.ts";
import { compileCurve } from "./curve.ts";
import type { Position } from "./layout.ts";

export type FileModule = {
  id: string;
  type: string;
  knobs?: Record<string, number>;
  /** Notes 1 to 11, null is a rest. */
  steps?: (number | null)[];
  /** Drum machine: per track 16 characters, "x" is a hit and "." a rest. */
  pattern?: Record<string, string>;
  /** The formula of a curve. */
  formula?: string;
  /** Position in the rack, only kept when the user has moved modules. */
  at?: [number, number];
};
export type PatchFile = { sonority: 1; name: string; modules: FileModule[]; cables: [from: string, to: string][] };

export function toFile(patch: Patch, name: string, positions?: ReadonlyMap<string, Position>): PatchFile {
  return {
    sonority: 1,
    name,
    modules: patch.modules().map(({ id, type, values, data, text }) => {
      const module: FileModule = { id, type: type.type };
      const knobs = type.params.flatMap((p, i) => (p.hidden ? [] : [[p.name, Number(values[i].toPrecision(4))] as const]));
      if (knobs.length) module.knobs = Object.fromEntries(knobs);
      const tracks = type.data?.tracks;
      if (tracks) {
        const row = (i: number) => data.slice(i * STEPS, (i + 1) * STEPS).map((v) => (v ? "x" : ".")).join("");
        module.pattern = Object.fromEntries(tracks.map((track, i) => [track, row(i)]));
      } else if (type.data) module.steps = data.map((row) => (row === REST ? null : row + 1));
      if (text !== undefined) module.formula = text;
      const at = positions?.get(id);
      if (at) module.at = [at.x, at.y];
      return module;
    }),
    cables: patch.cables(),
  };
}

/** One line per module and cable, easy to read and to edit. */
export function stringify(file: PatchFile): string {
  const line = (value: unknown) =>
    JSON.stringify(value, null, 1).replace(/\n\s*/g, " ").replace(/\[ /g, "[").replace(/ \]/g, "]");
  const list = (items: unknown[]) => (items.length ? `[\n${items.map((i) => `    ${line(i)}`).join(",\n")}\n  ]` : "[]");
  return `{\n  "sonority": 1,\n  "name": ${JSON.stringify(file.name)},\n  "modules": ${list(file.modules)},\n  "cables": ${list(file.cables)}\n}\n`;
}

/** Errors stop loading, notes only say what is ignored. */
export type Check = { file: PatchFile | null; errors: string[]; notes: string[] };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function checkPatch(text: string): Check {
  const errors: string[] = [];
  const notes: string[] = [];
  const failed = (): Check => ({ file: null, errors, notes });
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    errors.push(`Not valid JSON: ${(error as Error).message}`);
    return failed();
  }
  if (!isObject(json)) {
    errors.push(`A patch is an object with "sonority", "modules" and "cables"`);
    return failed();
  }
  const unknown = (value: Record<string, unknown>, known: string[], where: string) => {
    for (const key of Object.keys(value)) if (!known.includes(key)) notes.push(`${where}"${key}" is ignored${meant(key, known)}`);
  };
  unknown(json, ["sonority", "name", "modules", "cables"], "");
  if (json.sonority !== 1) errors.push(`"sonority" must be 1, the version of the format`);
  if (!Array.isArray(json.modules)) errors.push(`"modules" must be a list`);
  if (json.cables !== undefined && !Array.isArray(json.cables)) errors.push(`"cables" must be a list`);

  const modules: FileModule[] = [];
  const outputs: string[] = [];
  const inputs: string[] = [];
  for (const [i, raw] of (Array.isArray(json.modules) ? json.modules : []).entries()) {
    const where = `modules[${i}]`;
    if (!isObject(raw)) {
      errors.push(`${where} must be an object`);
      continue;
    }
    const { id, type: typeName, knobs, steps, pattern, formula, at } = raw;
    unknown(raw, ["id", "type", "knobs", "steps", "pattern", "formula", "at"], `${where}: `);
    const type = typeof typeName === "string" ? moduleTypes.get(typeName) : undefined;
    if (!type) errors.push(`${where}: unknown type "${typeName}"${meant(String(typeName), [...moduleTypes.keys()])}`);
    if (typeof id !== "string" || !/^[a-z][a-z0-9]*$/.test(id)) errors.push(`${where}: "id" needs small letters and digits, e.g. "vco1"`);
    else if (modules.some((m) => m.id === id)) errors.push(`${where}: "${id}" is used twice`);
    if (!type || typeof id !== "string") continue;
    const module: FileModule = { id, type: type.type };

    if (knobs !== undefined && !isObject(knobs)) errors.push(`${id}: "knobs" must be an object`);
    for (const [name, value] of Object.entries(isObject(knobs) ? knobs : {})) {
      const spec = type.params.find((p) => p.name === name && !p.hidden);
      if (!spec) errors.push(`${id}: no knob "${name}"${meant(name, type.params.map((p) => p.name))}`);
      else if (typeof value !== "number" || value < spec.min || value > spec.max) errors.push(`${id}.${name} must be ${spec.min} to ${spec.max}`);
      else (module.knobs ??= {})[name] = value;
    }
    if (steps !== undefined) {
      const isNote = (n: unknown) => n === null || (Number.isInteger(n) && (n as number) >= 1 && (n as number) <= SCALE.length);
      if (!type.data || type.data.tracks) errors.push(`${id}: a ${type.type} has no "steps"`);
      else if (!Array.isArray(steps) || steps.length !== STEPS || !steps.every(isNote)) {
        errors.push(`${id}: "steps" are ${STEPS} entries, each 1 to ${SCALE.length} or null`);
      } else module.steps = steps as (number | null)[];
    }
    if (pattern !== undefined) {
      const tracks = type.data?.tracks;
      const isRow = (row: unknown) => typeof row === "string" && row.length === STEPS && /^[x.]*$/.test(row);
      if (!tracks) errors.push(`${id}: a ${type.type} has no "pattern"`);
      else if (!isObject(pattern) || !Object.values(pattern).every(isRow)) errors.push(`${id}: a row of "pattern" is ${STEPS} characters, "x" or "."`);
      else {
        for (const name of Object.keys(pattern)) if (!tracks.includes(name)) errors.push(`${id}: no instrument "${name}"${meant(name, tracks)}`);
        // a track that is left out is silent
        module.pattern = Object.fromEntries(tracks.map((track) => [track, (pattern[track] as string | undefined) ?? ".".repeat(STEPS)]));
      }
    }
    if (formula !== undefined) {
      if (type.text === undefined) errors.push(`${id}: a ${type.type} has no "formula"`);
      else if (typeof formula !== "string") errors.push(`${id}: "formula" is a text like "sin(x)"`);
      else {
        try {
          compileCurve(formula);
          module.formula = formula;
        } catch (error) {
          errors.push(`${id}: ${(error as Error).message}`);
        }
      }
    }
    if (at !== undefined) {
      if (Array.isArray(at) && at.length === 2 && at.every((n) => typeof n === "number" && n >= 0)) module.at = at as [number, number];
      else errors.push(`${id}: "at" is [x, y]`);
    }
    modules.push(module);
    if (type.type !== "out") outputs.push(...type.outputs.map((o) => `${id}.${o}`));
    inputs.push(...type.inputs.map((p) => `${id}.${p}`));
  }

  const cables: PatchFile["cables"] = [];
  for (const [i, raw] of (Array.isArray(json.cables) ? json.cables : []).entries()) {
    const where = `cables[${i}]`;
    if (!Array.isArray(raw) || raw.length !== 2) {
      errors.push(`${where} is ["module.output", "module.input"]`);
      continue;
    }
    let [from, to] = raw.map(String);
    const [target, port] = to.split(".");
    const former = moduleTypes.get(modules.find((m) => m.id === target)?.type ?? "")?.aliases?.[port];
    if (former) to = `${target}.${former}`;
    if (!outputs.includes(from)) errors.push(`${where}: no output "${from}"${meant(from, outputs)}`);
    else if (!inputs.includes(to)) errors.push(`${where}: no input "${to}"${meant(to, inputs)}`);
    else if (cables.some(([, used]) => used === to)) errors.push(`${where}: "${to}" already has a cable`);
    else cables.push([from, to]);
  }
  if (errors.length) return failed();
  return { file: { sonority: 1, name: typeof json.name === "string" ? json.name : "Patch", modules, cables }, errors, notes };
}

/** The steps of a drum machine, all of them or only those that differ from "before". */
export function patternCommands(id: string, pattern: Record<string, string>, type: string, before?: Record<string, string>): Command[] {
  return (moduleTypes.get(type)?.data?.tracks ?? []).flatMap((track, i) =>
    [...(pattern[track] ?? "")].flatMap((c, step): Command[] =>
      before?.[track]?.[step] === c ? [] : [{ op: "step", id, step: i * STEPS + step, value: c === "x" ? 1 : 0 }],
    ),
  );
}

/** For a checked file and an empty rack. */
export function toCommands(file: PatchFile): Command[] {
  return [
    ...file.modules.map(({ id, type }): Command => ({ op: "add", type, id })),
    ...file.cables.map(([from, to]): Command => ({ op: "patch", from, to })),
    ...file.modules.flatMap(({ id, formula }): Command[] => (formula === undefined ? [] : [{ op: "formula", id, text: formula }])),
    ...file.modules.flatMap(({ id, steps = [] }) =>
      steps.map((note, step): Command => ({ op: "step", id, step, value: note === null ? REST : note - 1 })),
    ),
    ...file.modules.flatMap(({ id, pattern }) =>
      // the order of the tracks in the file does not matter, the one of the module does
      pattern ? patternCommands(id, pattern, file.modules.find((m) => m.id === id)!.type) : [],
    ),
    ...file.modules.flatMap(({ id, knobs = {} }) =>
      Object.entries(knobs).map(([name, value]): Command => ({ op: "set", target: `${id}.${name}`, value })),
    ),
  ];
}

/** The help beside the editor, made from the module types. */
export function formatHelp(): string[] {
  return [
    `"sonority": 1, "name", "modules", "cables"`,
    `module: id, type, knobs, steps (seq), pattern (drums),`,
    `        formula (curve), at [x, y]`,
    `steps: ${STEPS} entries, 1-${SCALE.length} or null`,
    `pattern: {"kick": "x...x...x...x...", …}`,
    `cable: ["vco1.saw", "out1.left"]`,
    "",
    ...[...moduleTypes.values()].flatMap((t) => [
      `${t.type}  in: ${t.inputs.join(", ") || "-"}  out: ${t.type === "out" ? "-" : t.outputs.join(", ") || "-"}`,
      ...t.params.filter((p) => !p.hidden).map((p) => `  ${p.name} ${p.min}..${p.max}${p.unit ? ` ${p.unit}` : ""}`),
    ]),
  ];
}
