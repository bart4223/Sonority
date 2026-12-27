import { AUDIO_VOLTS, clamp, type ModuleType } from "../module.ts";

/** Amplifier: factor = gain + depth * cv / 5 V, limited to 0..1. */
export const vca: ModuleType = {
  type: "vca",
  inputs: ["in", "cv"],
  outputs: ["out"],
  params: [
    { name: "gain", min: 0, max: 1, value: 1, smooth: true },
    { name: "depth", min: 0, max: 1, value: 1, smooth: true },
  ],
  create() {
    return (inputs, params, outputs) => {
      outputs[0] = inputs[0] * clamp(params[0] + (params[1] * inputs[1]) / AUDIO_VOLTS, 0, 1);
    };
  },
};
