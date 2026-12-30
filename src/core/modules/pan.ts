import { AUDIO_VOLTS, clamp, type ModuleType } from "../module.ts";

/**
 * Places a signal between left and right. "cv" moves it: ±5 V at full "depth" reach both sides.
 * The loudness stays the same on the way (equal power: in the middle each side gets 71 %).
 */
export const pan: ModuleType = {
  type: "pan",
  inputs: ["in", "cv"],
  outputs: ["left", "right"],
  params: [
    { name: "pan", min: -1, max: 1, value: 0, smooth: true, unit: "pan" },
    { name: "depth", min: 0, max: 1, value: 1, smooth: true },
  ],
  create() {
    return (inputs, params, outputs) => {
      const position = clamp(params[0] + (params[1] * inputs[1]) / AUDIO_VOLTS, -1, 1);
      const angle = ((position + 1) * Math.PI) / 4;
      outputs[0] = inputs[0] * Math.cos(angle);
      outputs[1] = inputs[0] * Math.sin(angle);
    };
  },
};
