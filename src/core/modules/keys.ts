import { AUDIO_VOLTS, type ModuleType, type Process } from "../module.ts";

/** A very short key press still has to reach the envelope. */
const SHORTEST_GATE_SECONDS = 0.005;

/** Keyboard: one note at a time, the key pressed last wins. */
export const keys: ModuleType = {
  type: "keys",
  inputs: [],
  outputs: ["pitch", "gate"],
  params: [
    { name: "octave", min: -2, max: 2, value: 0, integer: true, unit: "oct" },
    { name: "glide", min: 0, max: 0.5, value: 0, unit: "s" },
  ],
  create(sampleRate) {
    const held: number[] = []; // semitones, the newest last
    let note = 0;
    let pitch: number | null = null;
    let shortest = 0;
    let retrigger = false;
    const process: Process = (_inputs, params, outputs) => {
      const target = params[0] + note / 12;
      const seconds = params[1];
      // about 95 % of the way is done after "glide" seconds
      if (pitch === null || seconds <= 0) pitch = target;
      else pitch += (target - pitch) * (1 - Math.exp(-3 / (seconds * sampleRate)));
      outputs[0] = pitch;
      // one low sample between two notes, so that the envelope starts again
      outputs[1] = !retrigger && (held.length > 0 || shortest > 0) ? AUDIO_VOLTS : 0;
      retrigger = false;
      if (shortest > 0) shortest--;
    };
    process.note = (semitones, on) => {
      const at = held.indexOf(semitones);
      if (at >= 0) held.splice(at, 1);
      if (on) {
        retrigger = held.length > 0 || shortest > 0 || at >= 0;
        held.push(semitones);
        note = semitones;
        shortest = Math.ceil(SHORTEST_GATE_SECONDS * sampleRate);
      } else if (held.length) note = held[held.length - 1];
    };
    return process;
  },
};
