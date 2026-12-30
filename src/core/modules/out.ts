import { AUDIO_VOLTS, clamp, type ModuleType } from "../module.ts";

/**
 * Way to the speakers. One cable, left or right, plays on both sides.
 * "on" fades in and out, so start and stop do not click.
 */
export const out: ModuleType = {
  type: "out",
  inputs: ["left", "right"],
  outputs: ["speaker", "speakerR"],
  normals: { left: "right", right: "left" },
  aliases: { in: "left" }, // the only input before stereo
  params: [
    { name: "volume", min: 0, max: 1, value: 0.3, smooth: true },
    { name: "on", min: 0, max: 1, value: 0, smooth: true, hidden: true },
  ],
  poly: "sum",
  create() {
    return (inputs, params, outputs) => {
      for (let c = 0; c < 2; c++) outputs[c] = clamp(inputs[c] * params[0] * params[1], -AUDIO_VOLTS, AUDIO_VOLTS);
    };
  },
};
