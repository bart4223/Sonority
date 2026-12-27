import { AUDIO_VOLTS, type ModuleType, type Process } from "../module.ts";

export const STEPS = 16;
/** Semitones above the VCO's frequency: two octaves of the minor pentatonic scale. */
export const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
export const REST = -1;
const DEMO = [0, -1, 2, 3, -1, 5, 3, -1, 0, -1, 7, 5, -1, 3, 2, -1];

/** One note or rest per step. Every rising edge at "clock" moves one step on. */
export const sequencer: ModuleType = {
  type: "seq",
  inputs: ["clock"],
  outputs: ["pitch", "gate"],
  params: [],
  data: { values: DEMO, min: REST, max: SCALE.length - 1 },
  create() {
    let step = -1;
    let high = false;
    const process: Process = (inputs, _params, outputs, data) => {
      const now = inputs[0] > AUDIO_VOLTS / 2;
      if (now && !high) step = (step + 1) % STEPS;
      high = now;
      const row = step < 0 ? REST : data[step];
      // a rest keeps the last pitch, so that a fading note does not jump
      if (row !== REST) outputs[0] = SCALE[row] / 12;
      outputs[1] = now && row !== REST ? AUDIO_VOLTS : 0;
    };
    process.position = () => step;
    return process;
  },
};
