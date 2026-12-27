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
  | { op: "formula"; id: string; text: string };

type Node = {
  id: string;
  type: ModuleType;
  process: Process;
  inputs: Float64Array;
  outputs: Float64Array;
  params: Float64Array;
  targets: Float64Array;
  data: Int8Array;
  text: string | undefined;
  /** Per input: where the cable comes from. */
  cables: ({ node: Node; output: number } | null)[];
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
      case "note": this.node(command.id).process.note?.(command.note, command.on); break;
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
      process: type.create(this.sampleRate),
      inputs: new Float64Array(type.inputs.length),
      outputs: new Float64Array(type.outputs.length),
      params,
      targets: params.slice(),
      data: Int8Array.from(type.data?.values ?? []),
      text: type.text,
      cables: type.inputs.map(() => null),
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
  }

  private setStep(id: string, step: number, value: number): void {
    const node = this.node(id);
    const spec = node.type.data;
    if (!spec || !Number.isInteger(step) || step < 0 || step >= node.data.length) throw new Error(`No step ${step} in "${id}"`);
    node.data[step] = Math.round(clamp(value, spec.min, spec.max));
  }

  private setText(id: string, text: string): void {
    const node = this.node(id);
    if (!node.process.load) throw new Error(`"${id}" has no formula`);
    node.process.load(text); // throws before anything is kept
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
    const index = names(node.type).indexOf(name);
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
  }

  /** Computes one sample and returns the speaker signal in volts. */
  next(): number {
    const order = this.order;
    for (let n = 0; n < order.length; n++) {
      const node = order[n];
      for (let i = 0; i < node.cables.length; i++) {
        const cable = node.cables[i];
        node.inputs[i] = cable ? cable.node.outputs[cable.output] : 0;
      }
      const { params, targets } = node;
      for (let p = 0; p < params.length; p++) params[p] += (targets[p] - params[p]) * this.smoothing;
      node.process(node.inputs, params, node.outputs, node.data);
      const { outputs, peaks } = node;
      for (let o = 0; o < outputs.length; o++) peaks[o] = Math.max(peaks[o], Math.abs(outputs[o]));
    }
    let sum = 0;
    for (let s = 0; s < this.speakers.length; s++) sum += this.speakers[s].outputs[0];
    // several outputs add up, the speakers still get at most ±5 V
    return Math.max(-AUDIO_VOLTS, Math.min(AUDIO_VOLTS, sum));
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
      const frame = node.process.take?.();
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
      if (node.process.position) positions[node.id] = node.process.position();
    }
    return positions;
  }

  modules(): { id: string; type: ModuleType; values: number[]; data: number[]; text?: string }[] {
    return [...this.nodes.values()].map((n) => ({ id: n.id, type: n.type, values: [...n.targets], data: [...n.data], text: n.text }));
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
