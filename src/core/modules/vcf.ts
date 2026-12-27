import { clamp, type ModuleType } from "../module.ts";

/** Room for the resonance, which can lift a ±5 V signal well above its own level. */
const LIMIT = 10;

/** State variable filter (zero delay feedback): low, band and high pass at the same time. */
export const vcf: ModuleType = {
  type: "vcf",
  inputs: ["in", "cutoff"], // cutoff: 1 V per octave at full depth
  outputs: ["low", "band", "high"],
  params: [
    { name: "cutoff", min: 20, max: 12000, value: 1000, smooth: true, log: true, unit: "Hz" },
    { name: "res", min: 0, max: 1, value: 0.2, smooth: true },
    { name: "depth", min: 0, max: 1, value: 0.5, smooth: true },
  ],
  create(sampleRate) {
    let s1 = 0;
    let s2 = 0;
    return (inputs, params, outputs) => {
      const cutoff = clamp(params[0] * 2 ** (inputs[1] * params[2]), 10, sampleRate * 0.45);
      const g = Math.tan((Math.PI * cutoff) / sampleRate);
      const k = 2 - 1.9 * params[1]; // damping: smaller means more resonance
      const high = (inputs[0] - (k + g) * s1 - s2) / (1 + g * (g + k));
      const band = g * high + s1;
      const low = g * band + s2;
      s1 = g * high + band;
      s2 = g * band + low;
      outputs[0] = clamp(low, -LIMIT, LIMIT);
      outputs[1] = clamp(band, -LIMIT, LIMIT);
      outputs[2] = clamp(high, -LIMIT, LIMIT);
    };
  },
};
