// Undo and redo: the states of the rack as texts, and the commands that lead from one to another.
import type { Command } from "./patch.ts";
import { patternCommands, type PatchFile } from "./patchfile.ts";
import { REST } from "./modules/sequencer.ts";

export const LIMIT = 100;

export class History {
  private past: string[] = [];
  private future: string[] = [];
  private present: string;
  private seen: string;

  constructor(state: string) {
    this.present = this.seen = state;
  }

  /**
   * To be called regularly. A state is kept once it is seen twice in a row, so that turning a knob
   * becomes one step and not one for every value on the way.
   */
  watch(state: string): void {
    if (state === this.seen) this.commit(state);
    else this.seen = state;
  }

  /** Keeps a state at once; a new one ends what could be redone. */
  commit(state: string): void {
    this.seen = state;
    if (state === this.present) return;
    this.past.push(this.present);
    if (this.past.length > LIMIT) this.past.shift();
    this.present = state;
    this.future = [];
  }

  /** "state" is what is there now. Returns what to show instead, or null. */
  undo(state: string): string | null {
    this.commit(state);
    const previous = this.past.pop();
    if (previous === undefined) return null;
    this.future.push(this.present);
    return (this.present = this.seen = previous);
  }

  redo(state: string): string | null {
    this.commit(state);
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(this.present);
    return (this.present = this.seen = next);
  }

  get canUndo(): boolean {
    return this.past.length > 0 || this.seen !== this.present;
  }

  get canRedo(): boolean {
    return this.future.length > 0 && this.seen === this.present;
  }
}

/**
 * Only what differs is changed: modules that stay keep running, so the sound goes on.
 * Both patches as toFile() writes them, with all knobs and steps.
 */
export function changes(from: PatchFile, to: PatchFile): Command[] {
  const wanted = new Map(to.modules.map((m) => [m.id, m]));
  const kept = new Map(from.modules.filter((m) => wanted.get(m.id)?.type === m.type).map((m) => [m.id, m]));
  const module = (path: string) => path.split(".")[0];
  const cables = new Map(from.cables.filter(([a, b]) => kept.has(module(a)) && kept.has(module(b))).map(([a, b]) => [b, a]));
  const targets = new Map(to.cables.map(([a, b]) => [b, a]));

  const commands: Command[] = [];
  for (const { id } of from.modules) if (!kept.has(id)) commands.push({ op: "remove", id });
  for (const { id, type } of to.modules) if (!kept.has(id)) commands.push({ op: "add", type, id });
  for (const input of cables.keys()) if (!targets.has(input)) commands.push({ op: "unpatch", to: input });
  for (const [input, output] of targets) {
    if (cables.get(input) !== output) commands.push({ op: "patch", from: output, to: input });
  }
  for (const { id, type, formula, steps = [], pattern, knobs = {} } of to.modules) {
    const before = kept.get(id);
    if (pattern) commands.push(...patternCommands(id, pattern, type, before?.pattern));
    if (formula !== undefined && formula !== before?.formula) commands.push({ op: "formula", id, text: formula });
    steps.forEach((note, step) => {
      if (!before || before.steps?.[step] !== note) commands.push({ op: "step", id, step, value: note === null ? REST : note - 1 });
    });
    for (const [name, value] of Object.entries(knobs)) {
      if (before?.knobs?.[name] !== value) commands.push({ op: "set", target: `${id}.${name}`, value });
    }
  }
  commands.push({ op: "order", ids: to.modules.map((m) => m.id) });
  return commands;
}
