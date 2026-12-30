import { AUDIO_VOLTS, clamp, type ModuleType, type Process } from "../module.ts";
import { STEPS } from "./sequencer.ts";

export const TRACKS = ["kick", "snare", "hat", "open"];

const beat = (pattern: string) => [...pattern].map((c) => (c === "x" ? 1 : 0));
/** A new module plays a plain beat. */
const DEMO = [
  ...beat("x.......x.x....."),
  ...beat("....x.......x..."),
  ...beat("x.x.x.x.x.x.x..."),
  ...beat("..............x."),
];

/** A sound that was hit "t" seconds ago is over after this time. */
const SILENT = 1e-4;

/**
 * Drum machine: four synthesized instruments on a grid of 16 steps, moved on by "clock".
 * "open" is the open hi-hat; the closed one ("hat") stops it, as a real pair of cymbals does.
 */
export const drums: ModuleType = {
  type: "drums",
  inputs: ["clock"],
  outputs: ["mix", ...TRACKS],
  params: [
    ...TRACKS.map((name, i) => ({ name, min: 0, max: 1, value: [0.9, 0.7, 0.5, 0.4][i], smooth: true })),
    { name: "tune", min: 30, max: 120, value: 50, log: true, unit: "Hz" },
    { name: "decay", min: 0.05, max: 1.5, value: 0.35, log: true, unit: "s" },
  ],
  /** One row of STEPS values per track, 1 is a hit. */
  data: { values: DEMO, min: 0, max: 1, tracks: TRACKS },
  poly: "sum",
  create(sampleRate) {
    let step = -1;
    let high = false;
    // loudness of each instrument, 1 at the hit and falling from there
    let kick = 0;
    let snare = 0;
    let hat = 0;
    let open = 0;
    let time = 0; // seconds since the last kick
    let kickPhase = 0;
    let snarePhase = 0;
    let seed = 0x2545f491;
    let last = 0; // the noise before, for the high passes
    let low = 0;
    let hiss = 0;
    // falls to about 5 % in "seconds"
    const fall = (seconds: number) => Math.exp(-3 / (seconds * sampleRate));
    const snareFall = fall(0.18);
    const hatFall = fall(0.05);
    const openFall = fall(0.4);

    const process: Process = (inputs, params, outputs, data) => {
      const now = inputs[0] > AUDIO_VOLTS / 2;
      if (now && !high) {
        step = (step + 1) % STEPS;
        if (data[step]) {
          kick = 1;
          time = 0;
          kickPhase = 0;
        }
        if (data[STEPS + step]) {
          snare = 1;
          snarePhase = 0;
        }
        if (data[2 * STEPS + step]) {
          hat = 1;
          open = 0;
        }
        if (data[3 * STEPS + step]) open = 1;
      }
      high = now;

      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      const white = (seed >>> 0) / 0x80000000 - 1;
      // two differences in a row leave the top of the spectrum, for the cymbals
      const edge = (white - last) / 2;
      const top = (edge - low) / 2;
      last = white;
      low = edge;
      // the snare wires: noise without its deep part
      hiss += (white - hiss) * 0.2;

      // the kick: a sine that drops quickly to "tune"
      const k = kick * Math.sin(2 * Math.PI * kickPhase);
      kickPhase = (kickPhase + (params[4] * (1 + 4 * Math.exp(-time / 0.025))) / sampleRate) % 1;
      time += 1 / sampleRate;
      kick = kick > SILENT ? kick * fall(params[5]) : 0;

      const s = snare * (0.6 * (white - hiss) + 0.5 * Math.sin(2 * Math.PI * snarePhase));
      snarePhase = (snarePhase + 185 / sampleRate) % 1;
      snare = snare > SILENT ? snare * snareFall : 0;

      const h = hat * top * 1.4;
      hat = hat > SILENT ? hat * hatFall : 0;
      const o = open * top * 1.4;
      open = open > SILENT ? open * openFall : 0;

      const volts = (v: number) => clamp(AUDIO_VOLTS * v, -AUDIO_VOLTS, AUDIO_VOLTS);
      outputs[1] = volts(k * params[0]);
      outputs[2] = volts(s * params[1]);
      outputs[3] = volts(h * params[2]);
      outputs[4] = volts(o * params[3]);
      outputs[0] = clamp(0.8 * (outputs[1] + outputs[2] + outputs[3] + outputs[4]), -AUDIO_VOLTS, AUDIO_VOLTS);
    };
    process.position = () => step;
    return process;
  },
};
