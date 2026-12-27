import type { ModuleType } from "../module.ts";

export const CHANNELS = 4;
const numbers = Array.from({ length: CHANNELS }, (_, i) => i + 1);

/** Adds up to four signals, each with its own level. */
export const mixer: ModuleType = {
  type: "mixer",
  inputs: numbers.map((n) => `in${n}`),
  outputs: ["out"],
  params: numbers.map((n) => ({ name: `level${n}`, min: 0, max: 1, value: 0.7, smooth: true })),
  create() {
    return (inputs, params, outputs) => {
      let sum = 0;
      for (let i = 0; i < CHANNELS; i++) sum += inputs[i] * params[i];
      outputs[0] = sum;
    };
  },
};
