// The patch graph. Changes are described by commands, the same ones the console will use later.
// Changing the patch may allocate; next() must not.

import { clamp, type ModuleType, type Process } from "./module.ts";
import { moduleTypes } from "./modules/index.ts";

export type Command =
  | { op: "add"; type: string; id: string }
  | { op: "remove"; id: string }
  | { op: "patch"; from: string; to: string }
  | { op: "unpatch"; to: string }
  | { op: "set"; target: string; value: number };

type Node = {
  id: string;
  type: ModuleType;
  process: Process;
  inputs: Float64Array;
  outputs: Float64Array;
  params: Float64Array;
  targets: Float64Array;
  /** Per input: where the cable comes from. */
  cables: ({ node: Node; output: number } | null)[];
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
      cables: type.inputs.map(() => null),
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
    node.targets[index] = clamp(value, spec.min, spec.max);
    if (!spec.smooth) node.params[index] = node.targets[index];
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
      node.process(node.inputs, params, node.outputs);
    }
    let sum = 0;
    for (let s = 0; s < this.speakers.length; s++) sum += this.speakers[s].outputs[0];
    return sum;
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
      ...nodes.flatMap((n) => n.type.params.map((p, i): Command => ({ op: "set", target: `${n.id}.${p.name}`, value: n.targets[i] }))),
    ];
  }
}
