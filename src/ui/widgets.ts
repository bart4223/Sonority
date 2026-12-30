// The parts of a panel that show time: the clock face and the step grid.
import { REST, SCALE, STEPS } from "../core/modules/sequencer.ts";

const SVG = "http://www.w3.org/2000/svg";

/** A small clock in the style of Clocks: the hand turns once per bar, the marks are the beats. */
export function clockFace() {
  const node = document.createElementNS(SVG, "svg");
  node.setAttribute("viewBox", "-36 -36 72 72");
  node.setAttribute("class", "face");
  const add = (tag: string, attributes: Record<string, string | number>) => {
    const child = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attributes)) child.setAttribute(key, String(value));
    node.append(child);
    return child;
  };
  add("circle", { r: 33 });
  for (let beat = 0; beat < 4; beat++) add("line", { y1: -30, y2: -24, transform: `rotate(${beat * 90})` });
  const hand = add("line", { class: "hand", y2: -22 });
  return { node, show: (position: number) => hand.setAttribute("transform", `rotate(${position * 360})`) };
}

/** One row per instrument, one column per step. A click sets or removes a hit. */
export function drumGrid(tracks: string[], values: number[], change: (step: number, value: number) => void) {
  const node = document.createElement("div");
  node.className = "drumgrid";
  const columns: HTMLButtonElement[][] = Array.from({ length: STEPS }, () => []);
  tracks.forEach((track, row) => {
    const name = document.createElement("span");
    name.textContent = track;
    node.append(name);
    for (let step = 0; step < STEPS; step++) {
      const at = row * STEPS + step;
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = step % 4 === 0 ? "cell beat" : "cell";
      cell.setAttribute("aria-label", `${track} step ${step + 1}`);
      cell.setAttribute("aria-pressed", String(values[at] === 1));
      cell.addEventListener("click", () => {
        values[at] = values[at] ? 0 : 1;
        cell.setAttribute("aria-pressed", String(values[at] === 1));
        change(at, values[at]);
      });
      columns[step].push(cell);
      node.append(cell);
    }
  });
  let now = -1;
  const show = (step: number) => {
    if (step === now) return;
    columns[now]?.forEach((cell) => cell.classList.remove("now"));
    columns[step]?.forEach((cell) => cell.classList.add("now"));
    now = step;
  };
  return { node, show };
}

/** Columns are steps, rows are notes, the lowest at the bottom. A click sets or clears a note. */
export function stepGrid(values: number[], change: (step: number, value: number) => void) {
  const node = document.createElement("div");
  node.className = "steps";
  const columns: HTMLButtonElement[][] = Array.from({ length: STEPS }, () => []);
  const update = (step: number) =>
    columns[step].forEach((cell, row) => cell.setAttribute("aria-pressed", String(values[step] === row)));
  for (let row = SCALE.length - 1; row >= 0; row--) {
    for (let step = 0; step < STEPS; step++) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = step % 4 === 0 ? "cell beat" : "cell";
      cell.setAttribute("aria-label", `step ${step + 1}, note ${row + 1}`);
      cell.addEventListener("click", () => {
        values[step] = values[step] === row ? REST : row;
        update(step);
        change(step, values[step]);
      });
      columns[step][row] = cell;
      node.append(cell);
    }
  }
  columns.forEach((_, step) => update(step));
  let now = -1;
  const show = (step: number) => {
    if (step === now) return;
    columns[now]?.forEach((cell) => cell.classList.remove("now"));
    columns[step]?.forEach((cell) => cell.classList.add("now"));
    now = step;
  };
  return { node, show };
}
