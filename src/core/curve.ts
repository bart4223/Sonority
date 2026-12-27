// A curve y = f(x) as a table of samples, used as a waveform or as an envelope.
import { compileFormula, FormulaError, type Formula } from "./formula.ts";

/** x runs from 0 to 2π, one period of sin(x). */
export const X_END = 2 * Math.PI;
export const TABLE_SIZE = 1024;
export const FACTORS = ["a", "b", "c", "d"];

/** Ready-made curves for the panel; the first ones are the families of Curves. */
export const PRESETS: { name: string; formula: string; factors?: number[] }[] = [
  { name: "Sine", formula: "a*sin(b*x+c)+d", factors: [1, 1, 0, 0] },
  { name: "Line", formula: "a*x+b", factors: [1, 0, 0, 0] },
  { name: "Parabola", formula: "a*x^2+b*x+c", factors: [1, -6, 0, 0] },
  { name: "Cubic", formula: "a*x^3+b*x^2+c*x+d", factors: [1, -9, 10, 0] },
  { name: "Exponential", formula: "a*e^(b*x)+c", factors: [1, -1, 0, 0] },
  { name: "Triangle", formula: "abs(x-pi)" },
  { name: "Organ", formula: "sin(x)+sin(2x)/a+sin(3x)/b", factors: [2, 3, 0, 0] },
  { name: "Pluck", formula: "x*e^(-a*x)", factors: [2, 0, 0, 0] },
];

/** Checks the letters as well: only a, b, c and d have knobs. */
export function compileCurve(text: string): Formula {
  const formula = compileFormula(text);
  const unknown = formula.factors.find((f) => !FACTORS.includes(f));
  if (unknown) throw new FormulaError(`"${unknown}" has no knob; use x and ${FACTORS.join(", ")}`, text.toLowerCase().lastIndexOf(unknown));
  return formula;
}

/** Fills the table with f(0 ... 2π); where the curve has no value it is 0. */
export function sample(formula: Formula, factors: ArrayLike<number>, table: Float32Array): void {
  const values: Record<string, number> = { a: factors[0], b: factors[1], c: factors[2], d: factors[3] };
  for (let i = 0; i < table.length; i++) {
    values.x = (i / table.length) * X_END;
    const y = formula.run(values);
    table[i] = Number.isFinite(y) ? Math.max(-1000, Math.min(1000, y)) : 0;
  }
}

/** For a waveform: centred around 0, the highest point at 1. */
export function toWave(table: Float32Array, wave: Float32Array): void {
  let mean = 0;
  for (const v of table) mean += v / table.length;
  let peak = 0;
  for (const v of table) peak = Math.max(peak, Math.abs(v - mean));
  for (let i = 0; i < table.length; i++) wave[i] = peak > 1e-9 ? (table[i] - mean) / peak : 0;
}

/** For an envelope: from 0 (the lowest point) to 1 (the highest). */
export function toEnvelope(table: Float32Array, envelope: Float32Array): void {
  let low = Infinity;
  let high = -Infinity;
  for (const v of table) {
    low = Math.min(low, v);
    high = Math.max(high, v);
  }
  for (let i = 0; i < table.length; i++) envelope[i] = high - low > 1e-9 ? (table[i] - low) / (high - low) : 0;
}
