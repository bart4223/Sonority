import { AUDIO_VOLTS, type ModuleType } from "../module.ts";

/** Envelope: rises in "attack", falls to "sustain" while the gate is high, then fades out in "release". */
export const adsr: ModuleType = {
  type: "adsr",
  inputs: ["gate"],
  outputs: ["env"],
  params: [
    { name: "attack", min: 0.001, max: 2, value: 0.005, log: true, unit: "s" },
    { name: "decay", min: 0.005, max: 2, value: 0.15, log: true, unit: "s" },
    { name: "sustain", min: 0, max: 1, value: 0.4 },
    { name: "release", min: 0.005, max: 4, value: 0.2, log: true, unit: "s" },
  ],
  create(sampleRate) {
    let level = 0;
    let high = false;
    let attacking = false;
    // share of the remaining way per sample, so that about 95 % is done after "seconds"
    const share = (seconds: number) => 1 - Math.exp(-3 / (seconds * sampleRate));
    return (inputs, params, outputs) => {
      const now = inputs[0] > AUDIO_VOLTS / 2;
      if (now && !high) attacking = true;
      high = now;
      if (!now) {
        attacking = false;
        level -= level * share(params[3]);
      } else if (attacking) {
        level += 1 / (params[0] * sampleRate);
        if (level >= 1) {
          level = 1;
          attacking = false;
        }
      } else level += (params[2] - level) * share(params[1]);
      outputs[0] = AUDIO_VOLTS * level;
    };
  },
};
