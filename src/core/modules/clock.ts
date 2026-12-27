import { AUDIO_VOLTS, type ModuleType, type Process } from "../module.ts";

/** One pulse per sixteenth note, half of the time high. */
export const clock: ModuleType = {
  type: "clock",
  inputs: [],
  outputs: ["gate"],
  params: [{ name: "tempo", min: 40, max: 240, value: 110, unit: "BPM" }],
  create(sampleRate) {
    let phase = 0; // within one sixteenth
    let sixteenth = 0; // within one bar of 4/4
    const process: Process = (_inputs, params, outputs) => {
      outputs[0] = phase < 0.5 ? AUDIO_VOLTS : 0;
      phase += (params[0] * 4) / 60 / sampleRate;
      if (phase >= 1) {
        phase -= 1;
        sixteenth = (sixteenth + 1) % 16;
      }
    };
    process.position = () => (sixteenth + phase) / 16;
    return process;
  },
};
