import { formatValue, fromPosition, toPosition } from "../core/scale.ts";
import type { ParamSpec } from "../core/module.ts";

/** Rotary knob: drag up and down (Shift: fine), mouse wheel, arrow keys, double click resets. */
export function knob(spec: ParamSpec, value: number, change: (value: number) => void): HTMLElement {
  const root = document.createElement("div");
  root.className = "knob";
  const dial = document.createElement("div");
  dial.className = "dial";
  dial.tabIndex = 0;
  dial.setAttribute("role", "slider");
  dial.setAttribute("aria-label", spec.name);
  dial.setAttribute("aria-valuemin", String(spec.min));
  dial.setAttribute("aria-valuemax", String(spec.max));
  const name = document.createElement("span");
  name.textContent = spec.name;
  const output = document.createElement("output");
  root.append(name, dial, output);

  let position = toPosition(spec, value);
  const show = (v: number) => {
    dial.style.setProperty("--turn", `${-135 + 270 * position}deg`);
    dial.setAttribute("aria-valuenow", v.toFixed(2));
    dial.setAttribute("aria-valuetext", formatValue(spec, v));
    output.textContent = formatValue(spec, v);
  };
  const move = (to: number) => {
    position = Math.min(1, Math.max(0, to));
    const v = fromPosition(spec, position);
    show(v);
    change(v);
  };
  show(value);
  // a knob with fixed positions moves one of them per step
  const notch = spec.integer ? 1 / (spec.max - spec.min) : 0;

  let lastY = 0;
  dial.addEventListener("pointerdown", (e) => {
    lastY = e.clientY;
    dial.setPointerCapture(e.pointerId);
    dial.focus();
    e.preventDefault();
  });
  dial.addEventListener("pointermove", (e) => {
    if (!dial.hasPointerCapture(e.pointerId)) return;
    move(position + (lastY - e.clientY) / (e.shiftKey ? 1200 : 180));
    lastY = e.clientY;
  });
  dial.addEventListener("wheel", (e) => {
    e.preventDefault();
    move(position - Math.sign(e.deltaY) * (notch || (e.shiftKey ? 0.004 : 0.02)));
  }, { passive: false });
  dial.addEventListener("keydown", (e) => {
    const step = { ArrowUp: 0.01, ArrowRight: 0.01, ArrowDown: -0.01, ArrowLeft: -0.01, PageUp: 0.1, PageDown: -0.1 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    move(position + (notch ? Math.sign(step) * notch : step));
  });
  dial.addEventListener("dblclick", () => move(toPosition(spec, spec.value)));
  return root;
}
