import { Capture, FRAME_SIZE } from "../capture.ts";
import type { ModuleType } from "../module.ts";

export const scope: ModuleType = {
  type: "scope",
  inputs: ["in"],
  outputs: [],
  params: [{ name: "time", min: 2, max: 200, value: 20, log: true, unit: "ms" }], // per screen
  poly: "sum",
  create(sampleRate) {
    const capture = new Capture();
    return Object.assign(
      (inputs: Float64Array, params: Float64Array) => {
        capture.push(inputs[0], Math.max(1, (params[0] * sampleRate) / 1000 / FRAME_SIZE));
      },
      { take: () => capture.take() },
    );
  },
};
