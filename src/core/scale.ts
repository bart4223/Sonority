import { clamp } from "./module.ts";

export const MIN_FREQ = 50;
export const MAX_FREQ = 2000;

/** Slider position 0..1 to frequency, exponential so that every octave gets the same travel. */
export function sliderToFreq(position: number): number {
  return MIN_FREQ * (MAX_FREQ / MIN_FREQ) ** clamp(position, 0, 1);
}

export function freqToSlider(freq: number): number {
  return Math.log(clamp(freq, MIN_FREQ, MAX_FREQ) / MIN_FREQ) / Math.log(MAX_FREQ / MIN_FREQ);
}
