// The console: one table of commands is the source for running, help, completion and suggestions.
import { helpLines, moduleHelp } from "./modulehelp.ts";
import type { Command, Patch } from "./patch.ts";
import type { ParamSpec } from "./module.ts";
import { moduleTypes } from "./modules/index.ts";
import { REST, SCALE, STEPS } from "./modules/sequencer.ts";
import { formatValue } from "./scale.ts";
import { samples } from "./samples.ts";
import { meant } from "./text.ts";

/** What the console needs from the app. */
export type Host = {
  patch: Patch;
  /** Sends a change to the patch and the engine. */
  run(command: Command): void;
  add(type: string, id: string): void;
  remove(id: string): void;
  play(on: boolean): Promise<void> | void;
  arrange(mode?: "packed" | "even"): void;
  /** Without a mode: the other of light and dark. Returns what is set now. */
  dark(mode?: DarkMode): string;
  /** Offers the patch as a JSON file. */
  save(name?: string): Promise<string> | string;
  /** Opens the file dialog. */
  load(): void;
  /** False if the user keeps the rack. */
  sample(id: string): Promise<boolean> | boolean;
  edit(): void;
  /** Without a value: the other of on and off. Returns what happened. */
  record(on?: boolean): Promise<string> | string;
  format(format: "wav" | "mp3"): string;
  /** Returns what happened. */
  /** An empty rack. False if the user keeps what is there. */
  fresh(): Promise<boolean> | boolean;
  undo(): string;
  redo(): string;
  midi(): Promise<string> | string;
};

export type DarkMode = "on" | "off" | "auto";
const DARK_MODES: string[] = ["on", "off", "auto"];

export type Reply = { ok: boolean; lines: string[]; clear?: boolean };

/** What an argument can be, decides what is offered for completion. */
type Kind = "type" | "name" | "module" | "output" | "input" | "plugged" | "param" | "value" | "seq" | "drums" | "track" | "curve" | "text" | "step" | "note" | "mode" | "dark" | "sample" | "switch" | "command";

type Entry = {
  name: string;
  /** Kinds of the arguments; the first "required" ones must be given. */
  args: Kind[];
  required: number;
  usage: string;
  help: string;
  run(args: string[], host: Host): string[] | Promise<string[]>;
};

const modules = (patch: Patch) => patch.modules();

function find(patch: Patch, id: string) {
  const module = modules(patch).find((m) => m.id === id);
  if (!module) throw new Error(`No module "${id}"${meant(id, modules(patch).map((m) => m.id))}`);
  return module;
}

/** Checks "vco1.saw" against the offered paths, so that a typo gets a suggestion. */
function path(patch: Patch, value: string, kind: "output" | "input" | "param"): string {
  const all = candidatesFor(kind, patch);
  if (kind === "input") {
    const [id, name] = value.split(".");
    const former = modules(patch).find((m) => m.id === id)?.type.aliases?.[name];
    if (former) return `${id}.${former}`;
  }
  if (!all.includes(value)) throw new Error(`No ${kind === "param" ? "parameter" : kind} "${value}"${meant(value, all)}`);
  return value;
}

function number(text: string): number {
  const value = Number(text.replace(",", "."));
  if (text === "" || !Number.isFinite(value)) throw new Error(`"${text}" is not a number`);
  return value;
}

/** A number with the unit the knob shows: 220hz, 140bpm, 200ms, 1.5s, 25%. */
function parseValue(text: string, spec: ParamSpec): number {
  if (spec.labels) {
    const index = spec.labels.findIndex((l) => l.toLowerCase() === text.toLowerCase());
    if (index < 0) throw new Error(`"${spec.name}" is one of ${spec.labels.join(", ")}`);
    return index;
  }
  const [, digits, unit] = /^(-?[\d.,]+)\s*([a-z%]*)$/i.exec(text) ?? [];
  if (digits === undefined) throw new Error(`"${text}" is not a number`);
  const value = number(digits);
  const own = spec.unit === "x" ? "" : spec.unit === "pan" ? "%" : (spec.unit?.toLowerCase() ?? "%");
  const u = unit.toLowerCase();
  if (u === "") return value;
  if (u === "%" && own === "%") return value / 100;
  if (u === "ms" && own === "s") return value / 1000;
  if (u === own) return value;
  throw new Error(`"${spec.name}" is given in ${own === "%" ? "0..1 or %" : own}`);
}

export const commands: Entry[] = [
  {
    name: "add", args: ["type", "name"], required: 1, usage: "add <type> [name]", help: "Add a module",
    run([type, name], host) {
      if (!moduleTypes.has(type)) throw new Error(`Unknown module type "${type}"${meant(type, [...moduleTypes.keys()])}`);
      const id = name ?? host.patch.freeId(type);
      host.add(type, id);
      return [`Added ${id}`];
    },
  },
  {
    name: "remove", args: ["module"], required: 1, usage: "remove <module>", help: "Remove a module and its cables",
    run([id], host) {
      find(host.patch, id);
      host.remove(id);
      return [`Removed ${id}`];
    },
  },
  {
    name: "patch", args: ["output", "input"], required: 2, usage: "patch <module.output> <module.input>", help: "Plug a cable",
    run([from, to], host) {
      path(host.patch, from, "output");
      const input = path(host.patch, to, "input");
      host.run({ op: "patch", from, to: input });
      return [`${from} -> ${input}`];
    },
  },
  {
    name: "unpatch", args: ["plugged"], required: 1, usage: "unpatch <module.input>", help: "Pull a cable",
    run([name], host) {
      const to = path(host.patch, name, "input");
      if (!host.patch.cables().some(([, input]) => input === to)) throw new Error(`No cable at "${to}"`);
      host.run({ op: "unpatch", to });
      return [`Pulled ${to}`];
    },
  },
  {
    name: "set", args: ["param", "value"], required: 2, usage: "set <module.knob> <value>", help: "Turn a knob",
    run([target, text], host) {
      path(host.patch, target, "param");
      const [id, name] = target.split(".");
      const spec = find(host.patch, id).type.params.find((p) => p.name === name)!;
      const value = parseValue(text, spec);
      if (value < spec.min || value > spec.max) {
        throw new Error(`${target} goes from ${formatValue(spec, spec.min)} to ${formatValue(spec, spec.max)}`);
      }
      host.run({ op: "set", target, value });
      return [`${target} = ${formatValue(spec, value)}`];
    },
  },
  {
    name: "formula", args: ["curve", "text"], required: 2, usage: "formula <curve> <formula>", help: "Set the formula of a curve",
    run([id, text], host) {
      if (find(host.patch, id).type.text === undefined) throw new Error(`"${id}" has no formula`);
      host.run({ op: "formula", id, text });
      return [`${id}: y = ${text}`];
    },
  },
  {
    name: "step", args: ["seq", "step", "note"], required: 3, usage: `step <seq> <1-${STEPS}> <1-${SCALE.length} or ->`, help: "Set a note, - is a rest",
    run([id, at, note], host) {
      const { data } = find(host.patch, id).type;
      if (!data || data.tracks) throw new Error(`"${id}" has no steps`);
      const step = number(at);
      if (!Number.isInteger(step) || step < 1 || step > STEPS) throw new Error(`Steps are 1 to ${STEPS}`);
      const row = note === "-" ? REST : number(note) - 1;
      if (note !== "-" && (!Number.isInteger(row) || row < 0 || row >= SCALE.length)) throw new Error(`Notes are 1 to ${SCALE.length} or -`);
      host.run({ op: "step", id, step: step - 1, value: row });
      return [`${id} step ${step}: ${note === "-" ? "rest" : `note ${note}`}`];
    },
  },
  {
    name: "beat", args: ["drums", "track", "text"], required: 3, usage: "beat <drums> <instrument> <x...x...>", help: "Set a drum pattern, x is a hit",
    run([id, track, text], host) {
      const module = find(host.patch, id);
      const tracks = module.type.data?.tracks;
      if (!tracks) throw new Error(`"${id}" is no drum machine`);
      const row = tracks.indexOf(track);
      if (row < 0) throw new Error(`No instrument "${track}"${meant(track, tracks)}`);
      const pattern = text.replace(/\s/g, "").toLowerCase();
      if (!/^[x.-]+$/.test(pattern) || pattern.length > STEPS || STEPS % pattern.length) throw new Error(`A pattern is "x" and ".", 1, 2, 4, 8 or ${STEPS} long`);
      // a shorter pattern repeats
      const steps = pattern.repeat(STEPS / pattern.length);
      [...steps].forEach((c, step) => host.run({ op: "step", id, step: row * STEPS + step, value: c === "x" ? 1 : 0 }));
      return [`${id} ${track}: ${steps.replaceAll("-", ".")}`];
    },
  },
  {
    name: "list", args: ["module"], required: 0, usage: "list [module]", help: "Show modules, knobs and cables",
    run([id], host) {
      const shown = id ? [find(host.patch, id)] : modules(host.patch);
      const lines = shown.map(({ id, type, values }) => {
        const knobs = type.params.flatMap((p, i) => (p.hidden ? [] : [`${p.name} ${formatValue(p, values[i])}`]));
        return [id, ...knobs].join("  ");
      });
      for (const { id, type, data } of shown) {
        type.data?.tracks?.forEach((track, i) => lines.push(`${id} ${track.padEnd(5)} ${data.slice(i * STEPS, (i + 1) * STEPS).map((v) => (v ? "x" : ".")).join("")}`));
      }
      for (const [from, to] of host.patch.cables()) {
        if (!id || from.startsWith(`${id}.`) || to.startsWith(`${id}.`)) lines.push(`${from} -> ${to}`);
      }
      return lines.length ? lines : ["The rack is empty"];
    },
  },
  { name: "start", args: [], required: 0, usage: "start", help: "Start the sound", async run(_, host) { await host.play(true); return []; } },
  { name: "stop", args: [], required: 0, usage: "stop", help: "Stop the sound", async run(_, host) { await host.play(false); return []; } },
  {
    name: "arrange", args: ["mode"], required: 0, usage: "arrange [packed|even]", help: "Tidy up the rack",
    run([mode], host) {
      if (mode !== undefined && mode !== "packed" && mode !== "even") throw new Error(`Modes are packed and even`);
      host.arrange(mode);
      return ["Arranged"];
    },
  },
  {
    name: "application.dark", args: ["dark"], required: 0, usage: "application.dark [on|off|auto]", help: "Switch dark mode, auto follows the system",
    run([mode], host) {
      const wanted = mode?.toLowerCase();
      if (wanted !== undefined && !DARK_MODES.includes(wanted)) throw new Error(`Dark mode is on, off or auto`);
      return [`Dark mode: ${host.dark(wanted as DarkMode | undefined)}`];
    },
  },
  { name: "new", args: [], required: 0, usage: "new", help: "Start with an empty rack", async run(_, host) { return [(await host.fresh()) ? "Empty rack" : "Not cleared"]; } },
  { name: "undo", args: [], required: 0, usage: "undo", help: "Take back the last change", run(_, host) { return [host.undo()]; } },
  { name: "redo", args: [], required: 0, usage: "redo", help: "Do it again", run(_, host) { return [host.redo()]; } },
  { name: "save", args: ["name"], required: 0, usage: "save [name]", help: "Save the patch as a JSON file", async run([name], host) { return [await host.save(name)]; } },
  { name: "load", args: [], required: 0, usage: "load", help: "Load a patch file", run(_, host) { host.load(); return ["Choose a patch file"]; } },
  {
    name: "sample", args: ["sample"], required: 0, usage: "sample [name]", help: "List or load sample patches",
    async run([id], host) {
      if (!id) return samples.map((s) => `${s.id.padEnd(10)}${s.file.name}`);
      if (!samples.some((s) => s.id === id)) throw new Error(`No sample "${id}"${meant(id, samples.map((s) => s.id))}`);
      return [(await host.sample(id)) ? `Loaded ${id}` : "Not loaded"];
    },
  },
  {
    name: "record", args: ["switch"], required: 0, usage: "record [on|off|wav|mp3]", help: "Record the sound, saved as WAV or MP3",
    async run([to], host) {
      if (to === "wav" || to === "mp3") return [host.format(to)];
      if (to !== undefined && to !== "on" && to !== "off") throw new Error(`Recording is on, off, wav or mp3`);
      return [await host.record(to === undefined ? undefined : to === "on")];
    },
  },
  { name: "midi", args: [], required: 0, usage: "midi", help: "Connect a MIDI keyboard", async run(_, host) { return [await host.midi()]; } },
  { name: "edit", args: [], required: 0, usage: "edit", help: "Open the patch editor", run(_, host) { host.edit(); return []; } },
  {
    name: "help", args: ["command"], required: 0, usage: "help [command|module]", help: "Show this help or explain a module",
    run([name], host) {
      if (name) {
        // "vco" or the name of a module in the rack
        const type = moduleHelp[name] ? name : host.patch.modules().find((m) => m.id === name)?.type.type;
        if (type) return helpLines(type);
        const entry = lookup(name);
        return [`${entry.usage}   ${entry.help}`];
      }
      const width = Math.max(...commands.map((c) => c.usage.length));
      return [...commands.map((c) => `${c.usage.padEnd(width)}  ${c.help}`), "Tab completes, ↑ and ↓ repeat earlier lines"];
    },
  },
  { name: "clear", args: [], required: 0, usage: "clear", help: "Empty the console (new empties the rack)", run: () => [] },
];

function lookup(name: string): Entry {
  const entry = commands.find((c) => c.name === name.toLowerCase());
  if (!entry) throw new Error(`Unknown command "${name}"${meant(name, commands.map((c) => c.name))}`);
  return entry;
}

const words = (line: string) => line.trim().split(/\s+/).filter((w) => w !== "" && w !== "->");

export async function execute(line: string, host: Host): Promise<Reply> {
  const [name, ...args] = words(line);
  if (name === undefined) return { ok: true, lines: [] };
  try {
    const entry = lookup(name);
    // a formula may contain blanks
    if (entry.args.at(-1) === "text" && args.length > entry.args.length) args.splice(entry.args.length - 1, args.length, args.slice(entry.args.length - 1).join(" "));
    if (args.length < entry.required || args.length > entry.args.length) throw new Error(`Usage: ${entry.usage}`);
    return { ok: true, lines: await entry.run(args, host), clear: entry.name === "clear" };
  } catch (error) {
    return { ok: false, lines: [error instanceof Error ? error.message : String(error)] };
  }
}

function candidatesFor(kind: Kind, patch: Patch): string[] {
  const all = modules(patch);
  // the "speaker" output of Out has no jack
  const ports = (list: "inputs" | "outputs") =>
    all.flatMap((m) => (list === "outputs" && m.type.type === "out" ? [] : m.type[list].map((p) => `${m.id}.${p}`)));
  switch (kind) {
    case "type": return [...moduleTypes.keys()];
    case "module": return all.map((m) => m.id);
    case "output": return ports("outputs");
    case "input": return ports("inputs");
    case "plugged": return patch.cables().map(([, to]) => to);
    case "param": return all.flatMap((m) => m.type.params.filter((p) => !p.hidden).map((p) => `${m.id}.${p.name}`));
    case "seq": return all.filter((m) => m.type.data && !m.type.data.tracks).map((m) => m.id);
    case "drums": return all.filter((m) => m.type.data?.tracks).map((m) => m.id);
    case "track": return [...new Set(all.flatMap((m) => m.type.data?.tracks ?? []))];
    case "curve": return all.filter((m) => m.type.text !== undefined).map((m) => m.id);
    case "mode": return ["packed", "even"];
    case "dark": return DARK_MODES;
    case "sample": return samples.map((s) => s.id);
    case "switch": return ["on", "off", "wav", "mp3"];
    case "command": return commands.map((c) => c.name);
    default: return []; // names and numbers are up to the user
  }
}

/** What the last word of the line can become. "head" is the line before that word. */
export function complete(line: string, patch: Patch): { head: string; candidates: string[]; more: boolean } {
  const word = /\S*$/.exec(line)![0];
  const head = line.slice(0, line.length - word.length);
  const [name, ...before] = words(head);
  const entry = commands.find((c) => c.name === name?.toLowerCase());
  const kind = name === undefined ? "command" : entry?.args[before.length];
  const candidates = kind ? candidatesFor(kind, patch).filter((c) => (kind === "command" ? c.startsWith(word.toLowerCase()) : c.startsWith(word))) : [];
  const more = name === undefined ? (commands.find((c) => c.name === candidates[0])?.args.length ?? 0) > 0 : before.length + 1 < (entry?.args.length ?? 0);
  return { head, candidates, more };
}

/** The grey text after the cursor: the rest of the first candidate for a begun word. */
export function suggestion(line: string, patch: Patch): string {
  const word = /\S*$/.exec(line)![0];
  if (!word) return "";
  return complete(line, patch).candidates[0]?.slice(word.length) ?? "";
}

export function commonPrefix(texts: string[]): string {
  let prefix = texts[0] ?? "";
  for (const text of texts) while (!text.startsWith(prefix)) prefix = prefix.slice(0, -1);
  return prefix;
}
