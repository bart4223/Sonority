import { AUDIO_VOLTS, type ModuleType } from "../module.ts";

export const SCALES: { name: string; notes: number[] }[] = [
  { name: "chromatic", notes: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
  { name: "major", notes: [0, 2, 4, 5, 7, 9, 11] },
  { name: "minor", notes: [0, 2, 3, 5, 7, 8, 10] },
  { name: "penta", notes: [0, 2, 4, 7, 9] },
  { name: "minorpenta", notes: [0, 3, 5, 7, 10] },
  { name: "blues", notes: [0, 3, 5, 6, 7, 10] },
];
export const ROOTS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/** How much closer another note has to be, in semitones; a voltage between two notes would flutter else. */
const HYSTERESIS = 0.1;
const TRIGGER_SECONDS = 0.005;

/** The note of the scale next to "semitones". */
export function nearest(semitones: number, notes: number[], root: number): number {
  let best = 0;
  let distance = Infinity;
  const octave = Math.floor((semitones - root) / 12);
  for (let o = octave - 1; o <= octave + 1; o++) {
    for (const note of notes) {
      const candidate = o * 12 + root + note;
      const d = Math.abs(candidate - semitones);
      if (d < distance) {
        distance = d;
        best = candidate;
      }
    }
  }
  return best;
}

/** Snaps a pitch voltage to the notes of a scale. "change" sends a short gate for every new note. */
export const quantizer: ModuleType = {
  type: "quant",
  inputs: ["in"],
  outputs: ["out", "change"],
  params: [
    { name: "scale", min: 0, max: SCALES.length - 1, value: 4, integer: true, labels: SCALES.map((s) => s.name) },
    { name: "root", min: 0, max: 11, value: 0, integer: true, labels: ROOTS },
  ],
  create(sampleRate) {
    let note: number | null = null;
    let scale = -1;
    let root = -1;
    let gate = 0;
    let gap = false;
    return (inputs, params, outputs) => {
      const semitones = inputs[0] * 12;
      const turned = scale !== params[0] || root !== params[1];
      scale = params[0];
      root = params[1];
      if (note === null || turned || Math.abs(semitones - note) > 0.5) {
        const next = nearest(semitones, SCALES[scale].notes, root);
        if (note === null || turned || Math.abs(semitones - next) + HYSTERESIS < Math.abs(semitones - note)) {
          if (next !== note) {
            gap = gate > 0; // one low sample between two notes, so that an envelope starts again
            gate = Math.ceil(TRIGGER_SECONDS * sampleRate);
            note = next;
          }
        }
      }
      outputs[0] = note / 12;
      outputs[1] = gate > 0 && !gap ? AUDIO_VOLTS : 0;
      gap = false;
      if (gate > 0) gate--;
    };
  },
};
