import { AUDIO_VOLTS, clamp, type ModuleType } from "../module.ts";

let instances = 0;

/** White noise (all frequencies alike) and pink noise (less of the high ones, sounds softer). */
export const noise: ModuleType = {
  type: "noise",
  inputs: [],
  outputs: ["white", "pink"],
  params: [],
  create() {
    // xorshift with a seed per module, so that two of them do not play the same noise
    let seed = (0x9e3779b9 ^ Math.imul(++instances, 0x85ebca6b)) >>> 0 || 1;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    return (_inputs, _params, outputs) => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      seed >>>= 0;
      const white = seed / 0x80000000 - 1;
      // Paul Kellet's three pole approximation of a pink spectrum
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      outputs[0] = AUDIO_VOLTS * white;
      outputs[1] = clamp(AUDIO_VOLTS * 0.2 * (b0 + b1 + b2 + white * 0.1848), -AUDIO_VOLTS, AUDIO_VOLTS);
    };
  },
};
