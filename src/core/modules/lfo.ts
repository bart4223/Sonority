import { AUDIO_VOLTS, type ModuleType } from "../module.ts";

/** Slow oscillator that moves other modules. All waves swing around 0 V, "level" sets how far. */
export const lfo: ModuleType = {
  type: "lfo",
  inputs: [],
  outputs: ["sine", "tri", "saw", "square"],
  params: [
    { name: "rate", min: 0.02, max: 40, value: 2, log: true, unit: "Hz" },
    { name: "level", min: 0, max: 1, value: 1, smooth: true },
  ],
  create(sampleRate) {
    let phase = 0;
    return (_inputs, params, outputs) => {
      const volts = AUDIO_VOLTS * params[1];
      outputs[0] = volts * Math.sin(2 * Math.PI * phase);
      outputs[1] = volts * (1 - 4 * Math.abs(((phase + 0.25) % 1) - 0.5)); // starts at 0, like the sine
      outputs[2] = volts * (2 * phase - 1);
      outputs[3] = phase < 0.5 ? volts : -volts;
      phase += params[0] / sampleRate;
      if (phase >= 1) phase -= 1;
    };
  },
};
