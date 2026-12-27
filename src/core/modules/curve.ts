import { AUDIO_VOLTS, clamp, type ModuleType, type Process } from "../module.ts";
import { compileCurve, FACTORS, sample, TABLE_SIZE, toEnvelope, toWave } from "../curve.ts";

/** How fast the envelope goes back to 0 after the gate has closed. */
const RELEASE_SECONDS = 0.05;

/**
 * A formula from Curves as sound: "wave" repeats it at "freq", "env" runs through it once
 * in "length" seconds when the gate opens, and stays at its end while the gate is open.
 */
export const curve: ModuleType = {
  type: "curve",
  inputs: ["pitch", "gate"],
  outputs: ["wave", "env"],
  params: [
    { name: "freq", min: 0.1, max: 8000, value: 220, smooth: true, log: true, unit: "Hz" },
    { name: "length", min: 0.02, max: 8, value: 0.5, log: true, unit: "s" },
    ...FACTORS.map((name) => ({ name, min: -10, max: 10, value: name === "a" || name === "b" ? 1 : 0, unit: "x" })),
  ],
  text: "sin(x)",
  create(sampleRate) {
    const table = new Float32Array(TABLE_SIZE);
    const wave = new Float32Array(TABLE_SIZE);
    const envelope = new Float32Array(TABLE_SIZE);
    const used = new Float64Array(FACTORS.length);
    let formula = compileCurve("sin(x)");
    let stale = true;
    let phase = 0;
    let at = 1; // position in the envelope, 1: at its end
    let high = false;
    let level = 0;
    const release = 1 - Math.exp(-3 / (RELEASE_SECONDS * sampleRate));
    const read = (from: Float32Array, position: number, wrap: boolean) => {
      const x = position * TABLE_SIZE;
      const i = Math.min(TABLE_SIZE - 1, Math.floor(x));
      const next = wrap ? (i + 1) % TABLE_SIZE : Math.min(TABLE_SIZE - 1, i + 1);
      return from[i] + (from[next] - from[i]) * (x - i);
    };
    const process: Process = (inputs, params, outputs) => {
      for (let f = 0; f < used.length; f++) if (used[f] !== params[2 + f]) stale = true;
      if (stale) {
        for (let f = 0; f < used.length; f++) used[f] = params[2 + f];
        sample(formula, used, table);
        toWave(table, wave);
        toEnvelope(table, envelope);
        stale = false;
      }
      const freq = clamp(params[0] * 2 ** inputs[0], 0, sampleRate * 0.45);
      outputs[0] = AUDIO_VOLTS * read(wave, phase, true);
      phase = (phase + freq / sampleRate) % 1;

      const now = inputs[1] > AUDIO_VOLTS / 2;
      if (now && !high) at = 0;
      high = now;
      // once started it runs to the end, also when the gate is short
      const target = at < 1 || now ? read(envelope, Math.min(at, 1), false) : 0;
      // a few milliseconds of smoothing take the click out of a jump
      level += (target - level) * (at < 1 ? Math.min(1, 1000 / sampleRate) : release);
      outputs[1] = AUDIO_VOLTS * level;
      if (at < 1) at = Math.min(1, at + 1 / (params[1] * sampleRate));
    };
    process.load = (text) => {
      formula = compileCurve(text);
      stale = true;
    };
    return process;
  },
};
