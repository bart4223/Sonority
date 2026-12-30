// The patch graph. Changes are described by commands, the same ones the console will use later.
// Changing the patch may allocate; next() must not.

import { AUDIO_VOLTS, clamp, type ModuleType, type Process } from "./module.ts";
import { moduleTypes } from "./modules/index.ts";

export type Command =
  | { op: "add"; type: string; id: string }
  | { op: "remove"; id: string }
  | { op: "patch"; from: string; to: string }
  | { op: "unpatch"; to: string }
  | { op: "set"; target: string; value: number }
  | { op: "step"; id: string; step: number; value: number }
  | { op: "note"; id: string; note: number; on: boolean }
  | { op: "formula"; id: string; text: string }
  /** The modules in this order, as after undoing a removal. */
  | { op: "order"; ids: string[] };

type Node = {
  id: string;
  type: ModuleType;
  /** One processor per voice; a voice source has only one, which writes all voices. */
  voices: Process[];
  inputs: Float64Array;
  /** The outputs of each voice, their number is the width of the module. */
  outputs: Float64Array[];
  params: Float64Array;
  targets: Float64Array;
  data: Int8Array;
  text: string | undefined;
  /** Per input: where the cable comes from. */
  cables: ({ node: Node; output: number } | null)[];
  /** Per input: whose cable it takes while it has none, -1 for nobody. */
  normals: number[];
  /** Highest absolute value per output since the last readLevels(). */
  peaks: Float64Array;
};

const SMOOTHING_SECONDS = 0.01;

export class Patch {
  private readonly sampleRate: number;
  private readonly smoothing: number;
  private readonly nodes = new Map<string, Node>();
  private order: Node[] = [];
  private speakers: Node[] = [];

  constructor(sampleRate: number) {
    this.sampleRate = sampleRate;
    this.smoothing = 1 - Math.exp(-1 / (SMOOTHING_SECONDS * sampleRate));
  }

  apply(command: Command): void {
    switch (command.op) {
      case "add": this.add(command.type, command.id); break;
      case "remove": this.remove(command.id); break;
      case "patch": this.connect(command.from, command.to); break;
      case "unpatch": this.disconnect(command.to); break;
      case "set": this.set(command.target, command.value); break;
      case "step": this.setStep(command.id, command.step, command.value); break;
      case "formula": this.setText(command.id, command.text); break;
      case "order": this.reorder(command.ids); break;
      case "note": this.node(command.id).voices[0].note?.(command.note, command.on); break;
    }
  }

  private add(typeName: string, id: string): void {
    const type = moduleTypes.get(typeName);
    if (!type) throw new Error(`Unknown module type "${typeName}"`);
    if (!/^[a-z][a-z0-9]*$/.test(id) || this.nodes.has(id)) throw new Error(`Invalid or used name "${id}"`);
    const params = Float64Array.from(type.params, (p) => p.value);
    this.nodes.set(id, {
      id,
      type,
      voices: [type.create(this.sampleRate)],
      inputs: new Float64Array(type.inputs.length),
      outputs: [new Float64Array(type.outputs.length)],
      params,
      targets: params.slice(),
      data: Int8Array.from(type.data?.values ?? []),
      text: type.text,
      cables: type.inputs.map(() => null),
      normals: type.inputs.map((name) => type.inputs.indexOf(type.normals?.[name] ?? "")),
      peaks: new Float64Array(type.outputs.length),
    });
    this.sort();
  }

  private remove(id: string): void {
    const node = this.node(id);
    this.nodes.delete(id);
    for (const other of this.nodes.values()) {
      other.cables = other.cables.map((c) => (c?.node === node ? null : c));
    }
    this.sort();
  }

  private reorder(ids: string[]): void {
    const nodes = ids.map((id) => this.node(id));
    for (const node of nodes) {
      this.nodes.delete(node.id);
      this.nodes.set(node.id, node);
    }
    this.sort();
  }

  /** An input takes one cable (a new one replaces it), an output can feed many. */
  private connect(from: string, to: string): void {
    const [source, output] = this.port(from, (t) => t.outputs, "output");
    const [target, input] = this.port(to, (t) => t.inputs, "input");
    target.cables[input] = { node: source, output };
    this.sort();
  }

  private disconnect(to: string): void {
    const [target, input] = this.port(to, (t) => t.inputs, "input");
    target.cables[input] = null;
    this.sort();
  }

  private set(target: string, value: number): void {
    const [node, index] = this.port(target, (t) => t.params.map((p) => p.name), "parameter");
    const spec = node.type.params[index];
    node.targets[index] = clamp(spec.integer ? Math.round(value) : value, spec.min, spec.max);
    if (!spec.smooth) node.params[index] = node.targets[index];
    if (node.type.poly === "source" && spec.name === "voices") this.spread();
  }

  private setStep(id: string, step: number, value: number): void {
    const node = this.node(id);
    const spec = node.type.data;
    if (!spec || !Number.isInteger(step) || step < 0 || step >= node.data.length) throw new Error(`No step ${step} in "${id}"`);
    node.data[step] = Math.round(clamp(value, spec.min, spec.max));
  }

  private setText(id: string, text: string): void {
    const node = this.node(id);
    if (!node.voices[0].load) throw new Error(`"${id}" has no formula`);
    for (const voice of node.voices) voice.load!(text); // the first one throws before anything is kept
    node.text = text;
  }

  private node(id: string): Node {
    const node = this.nodes.get(id);
    if (!node) throw new Error(`No module "${id}"`);
    return node;
  }

  private port(path: string, names: (type: ModuleType) => string[], kind: string): [Node, number] {
    const [id, name] = path.split(".");
    const node = this.node(id);
    const index = names(node.type).indexOf(kind === "input" ? (node.type.aliases?.[name] ?? name) : name);
    if (index < 0) throw new Error(`No ${kind} "${path}"`);
    return [node, index];
  }

  /**
   * Sources are processed before their targets. In a feedback loop one cable has to point backwards:
   * it delivers the value of the previous sample, which is the promised delay of exactly one sample.
   */
  private sort(): void {
    const visited = new Set<Node>();
    const order: Node[] = [];
    const visit = (node: Node) => {
      if (visited.has(node)) return;
      visited.add(node);
      for (const cable of node.cables) if (cable) visit(cable.node);
      order.push(node);
    };
    this.nodes.forEach(visit);
    this.order = order;
    this.speakers = order.filter((n) => n.type.type === "out");
    this.spread();
  }

  /**
   * Polyphony: the patch is made once, every module behind a keyboard exists once per voice.
   * Effects and outputs ("sum") get all voices added up.
   */
  private spread(): void {
    const widths = new Map<Node, number>();
    const width = (node: Node) => widths.get(node) ?? 1;
    for (const node of this.order) {
      if (node.type.poly === "source") widths.set(node, node.targets[node.type.params.findIndex((p) => p.name === "voices")]);
    }
    // widths only grow, so this also ends with feedback loops
    for (let changed = true; changed; ) {
      changed = false;
      for (const node of this.order) {
        if (node.type.poly) continue;
        const wide = Math.max(1, ...node.cables.map((c) => (c ? width(c.node) : 1)));
        if (wide > width(node)) {
          widths.set(node, wide);
          changed = true;
        }
      }
    }
    for (const node of this.order) {
      const n = width(node);
      node.voices[0].setVoices?.(n);
      node.outputs.length = Math.min(node.outputs.length, n);
      while (node.outputs.length < n) node.outputs.push(new Float64Array(node.type.outputs.length));
      if (node.type.poly === "source") continue;
      node.voices.length = Math.min(node.voices.length, n);
      while (node.voices.length < n) {
        const voice = node.type.create(this.sampleRate);
        if (node.text !== undefined) voice.load!(node.text);
        node.voices.push(voice);
      }
    }
  }

  /** The right speaker of the sample that next() computed last, in volts. */
  right = 0;

  /** Computes one sample and returns the signal of the left speaker in volts. */
  next(): number {
    const order = this.order;
    for (let n = 0; n < order.length; n++) {
      const node = order[n];
      const { params, targets, inputs, outputs, voices, cables, normals, peaks } = node;
      for (let p = 0; p < params.length; p++) params[p] += (targets[p] - params[p]) * this.smoothing;
      const spread = voices[0].spread;
      if (spread) spread(params, outputs);
      else {
        const width = outputs.length;
        for (let v = 0; v < width; v++) {
          for (let i = 0; i < cables.length; i++) {
            const cable = cables[i] ?? (normals[i] < 0 ? null : cables[normals[i]]);
            let value = 0;
            if (cable) {
              const from = cable.node.outputs;
              // one voice feeds all; a module with one instance adds all voices up
              if (from.length === 1) value = from[0][cable.output];
              else if (width === 1) for (let s = 0; s < from.length; s++) value += from[s][cable.output];
              else if (v < from.length) value = from[v][cable.output];
            }
            inputs[i] = value;
          }
          voices[v](inputs, params, outputs[v], node.data);
        }
      }
      for (let v = 0; v < outputs.length; v++) {
        const out = outputs[v];
        for (let o = 0; o < out.length; o++) peaks[o] = Math.max(peaks[o], Math.abs(out[o]));
      }
    }
    let left = 0;
    let right = 0;
    for (let s = 0; s < this.speakers.length; s++) {
      left += this.speakers[s].outputs[0][0];
      right += this.speakers[s].outputs[0][1];
    }
    // several outputs add up, the speakers still get at most ±5 V
    this.right = Math.max(-AUDIO_VOLTS, Math.min(AUDIO_VOLTS, right));
    return Math.max(-AUDIO_VOLTS, Math.min(AUDIO_VOLTS, left));
  }

  /** Peak volts per output ("vco1.saw") since the last call. */
  readLevels(): Record<string, number> {
    const levels: Record<string, number> = {};
    for (const node of this.nodes.values()) {
      node.type.outputs.forEach((name, i) => (levels[`${node.id}.${name}`] = node.peaks[i]));
      node.peaks.fill(0);
    }
    return levels;
  }

  /** New frames of the scopes, by module name. */
  readScopes(): Record<string, Float32Array> {
    const frames: Record<string, Float32Array> = {};
    for (const node of this.nodes.values()) {
      const frame = node.voices[0].take?.();
      if (frame) frames[node.id] = frame;
    }
    return frames;
  }

  /** First unused name for a new module: vco1, vco2 … */
  freeId(type: string): string {
    let n = 1;
    while (this.nodes.has(type + n)) n++;
    return type + n;
  }

  /** Where clocks and sequencers are right now, by module name. */
  readPositions(): Record<string, number> {
    const positions: Record<string, number> = {};
    for (const node of this.nodes.values()) {
      if (node.voices[0].position) positions[node.id] = node.voices[0].position();
    }
    return positions;
  }

  modules(): { id: string; type: ModuleType; values: number[]; data: number[]; text?: string; voices: number }[] {
    return [...this.nodes.values()].map((n) => ({ id: n.id, type: n.type, values: [...n.targets], data: [...n.data], text: n.text, voices: n.outputs.length }));
  }

  /** All cables as [from, to], for display and later for files. */
  cables(): [string, string][] {
    const list: [string, string][] = [];
    for (const node of this.nodes.values()) {
      node.cables.forEach((c, i) => {
        if (c) list.push([`${c.node.id}.${c.node.type.outputs[c.output]}`, `${node.id}.${node.type.inputs[i]}`]);
      });
    }
    return list;
  }

  /** Commands that rebuild this patch. */
  commands(): Command[] {
    const nodes = [...this.nodes.values()];
    return [
      ...nodes.map((n): Command => ({ op: "add", type: n.type.type, id: n.id })),
      ...this.cables().map(([from, to]): Command => ({ op: "patch", from, to })),
      ...nodes.flatMap((n): Command[] => (n.text === undefined ? [] : [{ op: "formula", id: n.id, text: n.text }])),
      ...nodes.flatMap((n) => [...n.data].map((value, step): Command => ({ op: "step", id: n.id, step, value }))),
      ...nodes.flatMap((n) => n.type.params.map((p, i): Command => ({ op: "set", target: `${n.id}.${p.name}`, value: n.targets[i] }))),
    ];
  }
}
