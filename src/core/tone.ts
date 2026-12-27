// Sine voice for the Phase 1 spike. No DOM, no Web Audio, no allocations per sample.

/** Audio signals swing about ±5 V, like in a Eurorack. */
export const AUDIO_VOLTS = 5;
export const MIN_FREQ = 50;
export const MAX_FREQ = 2000;
/** Time constant of the parameter smoothing, avoids clicks. */
const SMOOTHING_SECONDS = 0.01;

export function clamp(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}

/** Slider position 0..1 to frequency, exponential so that every octave gets the same travel. */
export function sliderToFreq(position: number): number {
  return MIN_FREQ * (MAX_FREQ / MIN_FREQ) ** clamp(position, 0, 1);
}

export function freqToSlider(freq: number): number {
  return Math.log(clamp(freq, MIN_FREQ, MAX_FREQ) / MIN_FREQ) / Math.log(MAX_FREQ / MIN_FREQ);
}

export class Tone {
  private readonly sampleRate: number;
  private readonly smooth: number;
  private phase = 0;
  private freq = 220;
  private level = 0;
  private targetFreq = 220;
  private volume = 0.3;
  private gate = false;

  constructor(sampleRate: number) {
    this.sampleRate = sampleRate;
    this.smooth = 1 - Math.exp(-1 / (SMOOTHING_SECONDS * sampleRate));
  }

  setFreq(freq: number): void {
    this.targetFreq = clamp(freq, MIN_FREQ, MAX_FREQ);
  }

  setVolume(volume: number): void {
    this.volume = clamp(volume, 0, 1);
  }

  setGate(on: boolean): void {
    this.gate = on;
  }

  /** Next sample in volts. */
  next(): number {
    this.freq += (this.targetFreq - this.freq) * this.smooth;
    this.level += ((this.gate ? this.volume : 0) - this.level) * this.smooth;
    const out = Math.sin(2 * Math.PI * this.phase) * AUDIO_VOLTS * this.level;
    this.phase += this.freq / this.sampleRate;
    if (this.phase >= 1) this.phase -= 1;
    return out;
  }
}
