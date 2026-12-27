// The panel of the curve module: the curve as in Curves, ready-made formulas and the formula itself.
import { compileCurve, PRESETS, sample, TABLE_SIZE } from "../core/curve.ts";

export type Pick = { formula: string; factors?: number[] };

export function curveView(formula: string, factors: () => number[], change: (pick: Pick) => void, fail: (message: string) => void) {
  const node = document.createElement("div");
  node.className = "curve-view";
  const canvas = document.createElement("canvas");
  canvas.width = 660;
  canvas.height = 170;
  const row = document.createElement("div");
  row.className = "formula";
  const presets = document.createElement("select");
  presets.setAttribute("aria-label", "ready-made curves");
  presets.append(new Option("Curves…", ""), ...PRESETS.map((p) => new Option(p.name, p.name)));
  const input = document.createElement("input");
  input.type = "text";
  input.value = formula;
  input.spellcheck = false;
  input.setAttribute("aria-label", "formula y =");
  row.append("y =", input, presets);
  node.append(canvas, row);

  const table = new Float32Array(TABLE_SIZE);
  let shown = compileCurve(formula);
  function draw(): void {
    sample(shown, factors(), table);
    const g = canvas.getContext("2d")!;
    const style = getComputedStyle(canvas);
    const { width, height } = canvas;
    let low = Math.min(0, ...table);
    let high = Math.max(0, ...table);
    if (high - low < 1e-9) [low, high] = [-1, 1];
    const y = (v: number) => height - 10 - ((v - low) / (high - low)) * (height - 20);
    g.clearRect(0, 0, width, height);
    g.lineWidth = 1.5;
    g.strokeStyle = style.getPropertyValue("--grid");
    g.beginPath();
    for (let x = 1; x < 4; x++) g.rect((x * width) / 4, 0, 0, height);
    g.rect(0, y(0), width, 0);
    g.stroke();
    g.lineWidth = 4.5;
    g.strokeStyle = style.getPropertyValue("--trace");
    g.beginPath();
    table.forEach((v, i) => g.lineTo((i / (table.length - 1)) * width, y(v)));
    g.stroke();
  }

  input.addEventListener("change", () => {
    try {
      shown = compileCurve(input.value);
    } catch (error) {
      input.setAttribute("aria-invalid", "true");
      return fail(`Formula: ${(error as Error).message}`);
    }
    input.removeAttribute("aria-invalid");
    change({ formula: input.value });
    draw();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") input.blur(); // then the letters play again
  });
  presets.addEventListener("change", () => {
    const preset = PRESETS.find((p) => p.name === presets.value);
    presets.blur();
    if (preset) change({ formula: preset.formula, factors: preset.factors });
  });
  return { node, draw };
}
