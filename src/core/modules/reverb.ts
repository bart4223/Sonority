import type { ModuleType } from "../module.ts";

// Delay lengths of Freeverb, in samples at 44.1 kHz.
const COMBS = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
const ALLPASSES = [556, 441, 341, 225];
/** The right side has lines longer by this, that makes it sound different from the left. */
const SPREAD = 23;

/** Tiny values would decay for ever and slow some processors down. */
const flush = (v: number) => (v > -1e-12 && v < 1e-12 ? 0 : v);

/**
 * Reverberation of a room, after Freeverb: parallel damped echoes, then four all-pass filters.
 * "left" and "right" are two such rooms; "out" is the left one, as before stereo.
 */
export const reverb: ModuleType = {
  type: "reverb",
  inputs: ["in"],
  outputs: ["out", "left", "right"],
  params: [
    { name: "size", min: 0, max: 1, value: 0.6, smooth: true },
    { name: "damp", min: 0, max: 1, value: 0.5, smooth: true },
    { name: "mix", min: 0, max: 1, value: 0.3, smooth: true },
  ],
  poly: "sum",
  create(sampleRate) {
    const line = (length: number) => ({ buffer: new Float32Array(Math.round((length * sampleRate) / 44100)), at: 0, low: 0 });
    const room = (spread: number) => {
      const combs = COMBS.map((length) => line(length + spread));
      const allpasses = ALLPASSES.map((length) => line(length + spread));
      return (dry: number, feedback: number, damp: number) => {
        let wet = 0;
        for (let i = 0; i < combs.length; i++) {
          const c = combs[i];
          const echo = c.buffer[c.at];
          c.low = flush(echo * (1 - damp) + c.low * damp);
          c.buffer[c.at] = dry * 0.015 + c.low * feedback;
          c.at = (c.at + 1) % c.buffer.length;
          wet += echo;
        }
        for (let i = 0; i < allpasses.length; i++) {
          const a = allpasses[i];
          const stored = a.buffer[a.at];
          a.buffer[a.at] = flush(wet + stored * 0.5);
          a.at = (a.at + 1) % a.buffer.length;
          wet = stored - wet;
        }
        return 3 * wet;
      };
    };
    const left = room(0);
    const right = room(SPREAD);
    return (inputs, params, outputs) => {
      const feedback = 0.7 + 0.28 * params[0];
      const damp = 0.4 * params[1];
      const dry = inputs[0] * (1 - params[2]);
      outputs[0] = outputs[1] = dry + left(inputs[0], feedback, damp) * params[2];
      outputs[2] = dry + right(inputs[0], feedback, damp) * params[2];
    };
  },
};
