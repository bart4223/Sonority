// Draws the cables as SVG over the rack and handles patching with the pointer.
import { cableCurve, distanceTo, length, pointAt, pointAtLength, swing, type Curve, type Point } from "../core/geometry.ts";

type Host = {
  cables(): [from: string, to: string][];
  levels(): Record<string, number>;
  connect(from: string, to: string): void;
  disconnect(to: string): void;
};

/** One end of a cable is fixed in a jack, the other follows the pointer. */
type Drag = { anchor: string; pointer: Point; start: Point; moved: boolean; replug: boolean };

const SVG = "http://www.w3.org/2000/svg";
const PICK = 9;
const DOT_SPEED = 120; // pixels per second

export function cableLayer(rack: HTMLElement, host: Host) {
  const svg = document.createElementNS(SVG, "svg");
  svg.id = "cables";
  rack.append(svg);
  const remove = document.createElement("button");
  remove.id = "remove";
  remove.textContent = "×";
  remove.title = "Remove cable";
  remove.hidden = true;
  rack.append(remove);

  let drag: Drag | null = null;
  let selected: string | null = null; // cables are identified by their input
  const plugged = new Map<string, number>();
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  const jack = (path: string) => rack.querySelector<HTMLElement>(`[data-jack="${path}"]`);
  const isOutput = (path: string) => jack(path)?.dataset.kind === "out";
  const local = (x: number, y: number): Point => {
    const box = rack.getBoundingClientRect();
    const scale = box.width / rack.offsetWidth; // the rack may be zoomed
    return { x: (x - box.left) / scale, y: (y - box.top) / scale };
  };
  const center = (path: string): Point => {
    const box = jack(path)!.getBoundingClientRect();
    return local(box.left + box.width / 2, box.top + box.height / 2);
  };
  const curveOf = (from: string, to: string, now: number): Curve =>
    cableCurve(center(from), center(to), still.matches ? 1 : swing(now - (plugged.get(to) ?? -1e9)));

  function plug(a: string, b: string): boolean {
    if (isOutput(a) === isOutput(b)) return false;
    const [from, to] = isOutput(a) ? [a, b] : [b, a];
    host.connect(from, to);
    plugged.set(to, performance.now());
    return true;
  }

  function nearest(point: Point): [string, string] | null {
    let best: [string, string] | null = null;
    let distance = PICK;
    for (const [from, to] of host.cables()) {
      const d = distanceTo(curveOf(from, to, performance.now()), point);
      if (d < distance) [best, distance] = [[from, to], d];
    }
    return best;
  }

  function begin(anchor: string, e: PointerEvent, replug: boolean): void {
    const point = local(e.clientX, e.clientY);
    drag = { anchor, pointer: point, start: point, moved: false, replug };
    selected = null;
    e.preventDefault();
  }

  rack.addEventListener("pointerdown", (e) => {
    const target = e.target as Element;
    const hit = target.closest<HTMLElement>("[data-jack]");
    if (hit) {
      const path = hit.dataset.jack!;
      // second click of "click, then click"
      if (drag && !drag.replug && plug(drag.anchor, path)) return void (drag = null);
      const used = host.cables().find(([, to]) => to === path);
      if (used) {
        host.disconnect(path); // pull the plug out of the input and carry it
        begin(used[0], e, true);
      } else begin(path, e, false);
      return;
    }
    if (drag) return void (drag = null);
    if (target.closest(".dial, button, input, select, label, h2")) return;
    const found = nearest(local(e.clientX, e.clientY));
    selected = found ? found[1] : null;
    if (!found) return;
    // grabbing a cable and dragging pulls the nearer end
    const point = local(e.clientX, e.clientY);
    const [from, to] = found;
    const nearFrom = Math.hypot(point.x - center(from).x, point.y - center(from).y) < Math.hypot(point.x - center(to).x, point.y - center(to).y);
    drag = { anchor: nearFrom ? to : from, pointer: point, start: point, moved: false, replug: false };
    const grabbed = drag;
    const watch = (move: PointerEvent) => {
      const p = local(move.clientX, move.clientY);
      if (drag !== grabbed || Math.hypot(p.x - grabbed.start.x, p.y - grabbed.start.y) < 6) return;
      host.disconnect(to);
      grabbed.replug = true;
      grabbed.moved = true;
      selected = null;
      done();
    };
    const done = () => {
      removeEventListener("pointermove", watch);
      removeEventListener("pointerup", release);
    };
    const release = () => {
      if (drag === grabbed && !grabbed.replug) drag = null; // only a click: the cable is selected
      done();
    };
    addEventListener("pointermove", watch);
    addEventListener("pointerup", release);
    e.preventDefault();
  });

  addEventListener("pointermove", (e) => {
    if (!drag) return;
    drag.pointer = local(e.clientX, e.clientY);
    if (Math.hypot(drag.pointer.x - drag.start.x, drag.pointer.y - drag.start.y) > 6) drag.moved = true;
  });

  addEventListener("pointerup", (e) => {
    if (!drag) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-jack]");
    if (hit && hit.dataset.jack !== drag.anchor) {
      plug(drag.anchor, hit.dataset.jack!);
      drag = null;
    } else if (drag.moved) drag = null; // dropped in the open: the cable is gone
    // otherwise a click on a jack: keep the cable on the pointer until the next click
  });

  const removeSelected = () => {
    // the module of a selected cable may have been removed meanwhile
    if (host.cables().some(([, to]) => to === selected)) host.disconnect(selected!);
    selected = null;
  };
  remove.addEventListener("click", removeSelected);
  addEventListener("keydown", (e) => {
    if ((e.target as Element).closest?.("input, select, textarea")) return; // Backspace there edits text
    if (e.key === "Escape") drag = selected = null;
    else if ((e.key === "Delete" || e.key === "Backspace") && selected) {
      e.preventDefault();
      removeSelected();
    } else if ((e.key === "Enter" || e.key === " ") && document.activeElement instanceof HTMLElement) {
      // keyboard patching: Enter on one jack, then on the other
      const path = document.activeElement.dataset.jack;
      if (!path) return;
      e.preventDefault();
      if (drag && plug(drag.anchor, path)) drag = null;
      else drag = { anchor: path, pointer: center(path), start: center(path), moved: false, replug: false };
    }
  });

  function element(tag: string, attributes: Record<string, string | number>): SVGElement {
    const node = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
    svg.append(node);
    return node;
  }

  const path = ([a, b, c, d]: Curve) => `M${a.x} ${a.y}C${b.x} ${b.y} ${c.x} ${c.y} ${d.x} ${d.y}`;

  /** Called once per animation frame. */
  function draw(now: number, running: boolean): void {
    svg.replaceChildren();
    remove.hidden = true;
    const levels = host.levels();
    const outputs = [...rack.querySelectorAll<HTMLElement>('[data-kind="out"]')].map((j) => j.dataset.jack);
    for (const [from, to] of host.cables()) {
      const curve = curveOf(from, to, now);
      const color = `var(--cable${outputs.indexOf(from) % 5})`;
      const chosen = selected === to;
      element("path", { d: path(curve), class: chosen ? "cable selected" : "cable", stroke: color });
      for (const end of [curve[0], curve[3]]) element("circle", { cx: end.x, cy: end.y, r: 6, fill: color });
      const volts = Math.min(5, levels[from] ?? 0);
      if (running && volts > 0.05) {
        const total = length(curve);
        const dot = pointAtLength(curve, still.matches ? total / 2 : ((now / 1000) * DOT_SPEED) % total);
        element("circle", { cx: dot.x, cy: dot.y, r: 2 + volts * 0.8, class: "dot" });
      }
      if (chosen) {
        const middle = pointAt(curve, 0.5);
        remove.hidden = false;
        remove.style.left = `${middle.x}px`;
        remove.style.top = `${middle.y}px`;
      }
    }
    if (drag && jack(drag.anchor)) {
      const curve = cableCurve(center(drag.anchor), drag.pointer);
      element("path", { d: path(curve), class: "cable loose" });
    }
  }

  return { draw };
}
