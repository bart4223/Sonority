import { AUDIO_VOLTS, clamp, type ModuleType } from "../module.ts";

/** Way to the speakers. "on" fades in and out, so start and stop do not click. */
export const out: ModuleType = {
  type: "out",
  inputs: ["in"],
  outputs: ["speaker"],
  params: [
    { name: "volume", min: 0, max: 1, value: 0.3, smooth: true },
    { name: "on", min: 0, max: 1, value: 0, smooth: true, hidden: true },
  ],
  poly: "sum",
  create() {
    return (inputs, params, outputs) => {
      outputs[0] = clamp(inputs[0] * params[0] * params[1], -AUDIO_VOLTS, AUDIO_VOLTS);
    };
  },
};
