import { AUDIO_VOLTS, clamp, type ModuleType } from "../module.ts";

/** Smooths the jump of a naive saw or square (PolyBLEP). t: phase 0..1, dt: phase step per sample. */
export function polyBlep(t: number, dt: number): number {
  if (t < dt) {
    const x = t / dt;
    return x + x - x * x - 1;
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt;
    return x * x + x + x + 1;
  }
  return 0;
}

export const vco: ModuleType = {
  type: "vco",
  inputs: ["pitch"], // 1 V per octave, added to freq
  outputs: ["sine", "saw", "square"],
  params: [{ name: "freq", min: 0.1, max: 8000, value: 220, smooth: true, log: true, unit: "Hz" }],
  create(sampleRate) {
    let phase = 0;
    return (inputs, params, outputs) => {
      const freq = clamp(params[0] * 2 ** inputs[0], 0, sampleRate * 0.45);
      const dt = freq / sampleRate;
      outputs[0] = AUDIO_VOLTS * Math.sin(2 * Math.PI * phase);
      outputs[1] = AUDIO_VOLTS * (2 * phase - 1 - polyBlep(phase, dt));
      const square = (phase < 0.5 ? 1 : -1) + polyBlep(phase, dt) - polyBlep((phase + 0.5) % 1, dt);
      outputs[2] = AUDIO_VOLTS * square;
      phase += dt;
      if (phase >= 1) phase -= 1;
    };
  },
};
