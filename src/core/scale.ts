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

/** A value as the knob shows it. */
export function formatValue(spec: ParamSpec, value: number): string {
  if (spec.labels) return spec.labels[Math.round(value)] ?? "";
  if (spec.unit === "voices") return String(Math.round(value));
  if (spec.unit === "x") return value.toFixed(2); // a factor of a formula
  if (spec.unit === "oct") return value > 0 ? `+${Math.round(value)}` : String(Math.round(value));
  if (spec.unit === "pan") {
    const percent = Math.round(Math.abs(value) * 100);
    return percent ? `${value < 0 ? "L" : "R"} ${percent} %` : "middle";
  }
  if (spec.unit === "ms") return `${value.toFixed(value < 10 ? 1 : 0)} ms`;
  if (spec.unit === "BPM") return `${Math.round(value)} BPM`;
  if (spec.unit === "s") return value < 1 ? `${Math.round(value * 1000)} ms` : `${value.toFixed(1)} s`;
  if (spec.unit === "Hz") return `${value.toFixed(value < 1 ? 2 : value < 100 ? 1 : 0)} Hz`;
  return `${Math.round(value * 100)} %`;
}
