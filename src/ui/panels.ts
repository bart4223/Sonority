// Panels sit freely in the rack: drag them by their title (or use the arrow keys there).
import { GAP, arrange, boundsScale, fitScale, flowOrder, freeSpot, spread, type Position, type Rect } from "../core/layout.ts";

const GRID = 8;
/** Room below the lowest panel for hanging cables. */
const CABLE_ROOM = 100;
const MIN_HEIGHT = 320;

/**
 * "frame" takes the room on the page, "rack" lies in it and is zoomed as a whole, so that
 * everything inside keeps working in unzoomed pixels. "below" is the height used under the frame.
 */
export function panelLayout(frame: HTMLElement, rack: HTMLElement, cables: () => [string, string][], below: () => number) {
  const positions = new Map<string, Position>();
  let moved = false; // until the user moves something, the rack follows the window width

  let fill = true; // zoom the rack so that the modules use the window
  let even = false; // arrange with equal space between the modules
  let scale = 1;

  const view = () => ({
    width: frame.clientWidth,
    height: Math.max(MIN_HEIGHT, innerHeight - (frame.getBoundingClientRect().top + scrollY) - below()),
  });

  function zoom(to: number): void {
    scale = to;
    rack.style.width = `${frame.clientWidth / scale}px`;
    rack.style.transform = scale === 1 ? "" : `scale(${scale})`;
  }

  const panels = () => [...rack.querySelectorAll<HTMLElement>(".panel")];
  const idOf = (panel: HTMLElement) => panel.dataset.module!;

  function put(panel: HTMLElement, position: Position): void {
    // a narrower window only shifts what is shown, the stored position stays
    const x = Math.max(0, Math.min(position.x, rack.clientWidth - panel.offsetWidth));
    panel.style.left = `${x}px`;
    panel.style.top = `${Math.max(0, position.y)}px`;
  }

  function fit(): void {
    const bottom = Math.max(0, ...panels().map((p) => p.offsetTop + p.offsetHeight));
    const height = Math.max(bottom + CABLE_ROOM, fill ? view().height / scale : 0);
    rack.style.height = `${height}px`;
    frame.style.height = `${height * scale}px`;
  }

  const rectOf = (p: HTMLElement): Rect => ({ x: p.offsetLeft, y: p.offsetTop, width: p.offsetWidth, height: p.offsetHeight });

  /** Zoom for panels the user has placed, and show them there. */
  function refit(): void {
    const all = panels();
    const rects = all.map((p) => ({ ...rectOf(p), ...(positions.get(idOf(p)) ?? { x: GAP, y: GAP }) }));
    const { width, height } = view();
    zoom(fill ? boundsScale(rects, width, height, CABLE_ROOM) : 1);
    all.forEach((panel, i) => put(panel, rects[i]));
    fit();
  }

  /** Places all panels of a freshly built rack, new ones where there is room. */
  function place(): void {
    if (fill && !moved) return arrangeAll();
    zoom(scale);
    const all = panels();
    for (const panel of all) {
      const known = positions.get(idOf(panel));
      if (known) put(panel, known);
    }
    const taken = all.filter((p) => positions.has(idOf(p))).map(rectOf);
    for (const panel of all.filter((p) => !positions.has(idOf(p)))) {
      const spot = freeSpot(taken, panel.offsetWidth, panel.offsetHeight, rack.clientWidth);
      positions.set(idOf(panel), spot);
      put(panel, spot);
      taken.push(rectOf(panel));
    }
    refit();
  }

  function arrangeAll(): void {
    const byId = new Map(panels().map((p) => [idOf(p), p]));
    const sizes = flowOrder([...byId.keys()], cables()).map((id) => ({
      id,
      width: byId.get(id)!.offsetWidth,
      height: byId.get(id)!.offsetHeight,
    }));
    const { width, height } = view();
    zoom(fill ? fitScale(sizes, width, height, CABLE_ROOM) : 1);
    const positioned = even
      ? spread(sizes, rack.clientWidth, height / scale, CABLE_ROOM)
      : arrange(sizes, rack.clientWidth);
    for (const [id, position] of positioned) {
      positions.set(id, position);
      put(byId.get(id)!, position);
    }
    moved = false;
    fit();
  }

  function movable(panel: HTMLElement, handle: HTMLElement): void {
    handle.tabIndex = 0;
    handle.title = "Drag to move";
    let grab: Position | null = null;
    const front = () => panels().forEach((p) => (p.style.zIndex = p === panel ? "2" : "1"));
    const move = (x: number, y: number) => {
      const position = {
        x: Math.max(0, Math.min(Math.round(x / GRID) * GRID, rack.clientWidth - panel.offsetWidth)),
        y: Math.max(0, Math.round(y / GRID) * GRID),
      };
      positions.set(idOf(panel), position);
      moved = true;
      put(panel, position);
      fit();
    };
    handle.addEventListener("pointerdown", (e) => {
      if ((e.target as Element).closest("button")) return;
      grab = { x: e.clientX / scale - panel.offsetLeft, y: e.clientY / scale - panel.offsetTop };
      handle.setPointerCapture(e.pointerId);
      front();
      e.preventDefault();
    });
    handle.addEventListener("pointermove", (e) => {
      if (grab) move(e.clientX / scale - grab.x, e.clientY / scale - grab.y);
    });
    handle.addEventListener("pointerup", () => (grab = null));
    handle.addEventListener("pointercancel", () => (grab = null));
    handle.addEventListener("keydown", (e) => {
      if (e.target !== handle) return;
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!step) return;
      e.preventDefault();
      front();
      move(panel.offsetLeft + step[0] * GRID * 2, panel.offsetTop + step[1] * GRID * 2);
    });
  }

  const update = () => (moved ? refit() : arrangeAll());
  addEventListener("resize", update);
  const setFill = (on: boolean) => {
    fill = on;
    update();
  };

  /** Only says how to arrange, the caller decides when. */
  const setEven = (on: boolean) => (even = on);

  /** Where the modules are, as long as the user decides that. */
  const placed = (): ReadonlyMap<string, Position> | undefined => (moved ? positions : undefined);
  /** Takes over positions from a file for the next build of the rack; none: arrange. */
  function restore(to: ReadonlyMap<string, Position>): void {
    positions.clear();
    for (const [id, position] of to) positions.set(id, position);
    moved = to.size > 0;
  }

  return { place, arrange: arrangeAll, movable, setFill, setEven, placed, restore, forget: (id: string) => positions.delete(id) };
}
