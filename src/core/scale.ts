import { clamp, type ParamSpec } from "./module.ts";

/** Knob position 0..1 to value. Logarithmic parameters give every octave the same travel. */
export function fromPosition(spec: ParamSpec, position: number): number {
  const p = clamp(position, 0, 1);
  return spec.log ? spec.min * (spec.max / spec.min) ** p : spec.min + (spec.max - spec.min) * p;
}

export function toPosition(spec: ParamSpec, value: number): number {
  const v = clamp(value, spec.min, spec.max);
  return spec.log ? Math.log(v / spec.min) / Math.log(spec.max / spec.min) : (v - spec.min) / (spec.max - spec.min);
}
