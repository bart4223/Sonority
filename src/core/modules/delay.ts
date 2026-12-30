import { clamp, type ModuleType } from "../module.ts";

const MAX_SECONDS = 2;

/**
 * Echo. Turning "time" while it plays bends the pitch of the echoes, like a tape echo.
 * "left" and "right" are a ping-pong: the echoes jump from one side to the other. "out" has all of
 * them in one signal.
 */
export const delay: ModuleType = {
  type: "delay",
  inputs: ["in"],
  outputs: ["out", "left", "right"],
  params: [
    { name: "time", min: 0.02, max: MAX_SECONDS, value: 0.3, smooth: true, log: true, unit: "s" },
    { name: "feedback", min: 0, max: 0.95, value: 0.4, smooth: true },
    { name: "mix", min: 0, max: 1, value: 0.35, smooth: true },
  ],
  poly: "sum",
  create(sampleRate) {
    const length = Math.ceil(MAX_SECONDS * sampleRate) + 2;
    const sides = [new Float32Array(length), new Float32Array(length)];
    const echo = [0, 0];
    let write = 0;
    return (inputs, params, outputs) => {
      const back = clamp(params[0] * sampleRate, 1, length - 2);
      const read = (write - back + length) % length;
      const i = Math.floor(read);
      for (let s = 0; s < 2; s++) echo[s] = sides[s][i] + (sides[s][(i + 1) % length] - sides[s][i]) * (read - i);
      // the input goes to the left, from there every repeat crosses over
      sides[0][write] = clamp(inputs[0] + echo[1] * params[1], -20, 20);
      sides[1][write] = clamp(echo[0] * params[1], -20, 20);
      write = (write + 1) % length;
      const dry = inputs[0] * (1 - params[2]);
      outputs[0] = dry + (echo[0] + echo[1]) * params[2];
      outputs[1] = dry + echo[0] * params[2];
      outputs[2] = dry + echo[1] * params[2];
    };
  },
};
