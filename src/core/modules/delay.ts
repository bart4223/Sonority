import { clamp, type ModuleType } from "../module.ts";

const MAX_SECONDS = 2;

/** Echo. Turning "time" while it plays bends the pitch of the echoes, like a tape echo. */
export const delay: ModuleType = {
  type: "delay",
  inputs: ["in"],
  outputs: ["out"],
  params: [
    { name: "time", min: 0.02, max: MAX_SECONDS, value: 0.3, smooth: true, log: true, unit: "s" },
    { name: "feedback", min: 0, max: 0.95, value: 0.4, smooth: true },
    { name: "mix", min: 0, max: 1, value: 0.35, smooth: true },
  ],
  poly: "sum",
  create(sampleRate) {
    const buffer = new Float32Array(Math.ceil(MAX_SECONDS * sampleRate) + 2);
    let write = 0;
    return (inputs, params, outputs) => {
      const back = clamp(params[0] * sampleRate, 1, buffer.length - 2);
      const read = (write - back + buffer.length) % buffer.length;
      const i = Math.floor(read);
      const echo = buffer[i] + (buffer[(i + 1) % buffer.length] - buffer[i]) * (read - i);
      buffer[write] = clamp(inputs[0] + echo * params[1], -20, 20);
      write = (write + 1) % buffer.length;
      outputs[0] = inputs[0] * (1 - params[2]) + echo * params[2];
    };
  },
};
