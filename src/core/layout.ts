// Where the panels go. Positions are relative to the rack, in pixels.

export type Size = { id: string; width: number; height: number };
export type Rect = { x: number; y: number; width: number; height: number };
export type Position = { x: number; y: number };

export const GAP = 8;

/** Sources first, then what they feed, and so on; modules without cables last. Feedback cables are ignored. */
export function flowOrder(ids: string[], cables: [from: string, to: string][]): string[] {
  const module = (path: string) => path.split(".")[0];
  const depths = new Map<string, number>();
  const visiting = new Set<string>();
  const depth = (id: string): number => {
    const known = depths.get(id);
    if (known !== undefined) return known;
    visiting.add(id);
    let result = 0;
    for (const [from, to] of cables) {
      if (module(to) === id && !visiting.has(module(from))) result = Math.max(result, depth(module(from)) + 1);
    }
    visiting.delete(id);
    depths.set(id, result);
    return result;
  };
  const used = new Set(cables.flat().map(module));
  const rank = (id: string) => (used.has(id) ? depth(id) : ids.length);
  return [...ids].sort((a, b) => rank(a) - rank(b));
}

/** Panels side by side in the given order, a new row when the rack is full. */
export function arrange(sizes: Size[], rackWidth: number): Map<string, Position> {
  const positions = new Map<string, Position>();
  let x = GAP;
  let y = GAP;
  let rowHeight = 0;
  for (const { id, width, height } of sizes) {
    if (x > GAP && x + width + GAP > rackWidth) {
      x = GAP;
      y += rowHeight + GAP;
      rowHeight = 0;
    }
    positions.set(id, { x, y });
    x += width + GAP;
    rowHeight = Math.max(rowHeight, height);
  }
  return positions;
}

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width + GAP && b.x < a.x + a.width + GAP && a.y < b.y + b.height + GAP && b.y < a.y + a.height + GAP;

/** Topmost, then leftmost place where a new panel does not cover another one. */
export function freeSpot(taken: Rect[], width: number, height: number, rackWidth: number): Position {
  const xs = [GAP, ...taken.map((r) => r.x + r.width + GAP)].sort((a, b) => a - b);
  const ys = [GAP, ...taken.map((r) => r.y + r.height + GAP)].sort((a, b) => a - b);
  for (const y of ys) {
    for (const x of xs) {
      if (x > GAP && x + width + GAP > rackWidth) continue;
      if (!taken.some((r) => overlaps({ x, y, width, height }, r))) return { x, y };
    }
  }
  return { x: GAP, y: ys[ys.length - 1] };
}

/** How far the rack may be zoomed: below the minimum the page scrolls instead. */
export const ZOOM = { min: 0.75, max: 2.2, step: 0.05 };

/** Largest zoom at which the arranged panels, with room for hanging cables, fit into the view. */
export function fitScale(sizes: Size[], viewWidth: number, viewHeight: number, room: number): number {
  for (let i = Math.round((ZOOM.max - ZOOM.min) / ZOOM.step); i > 0; i--) {
    const scale = ZOOM.min + i * ZOOM.step;
    const positions = arrange(sizes, viewWidth / scale);
    const fits = sizes.every(({ id, width, height }) => {
      const { x, y } = positions.get(id)!;
      return (x + width + GAP) * scale <= viewWidth && (y + height + room) * scale <= viewHeight;
    });
    if (fits) return scale;
  }
  return ZOOM.min;
}

/** The same for panels that stay where they are. */
export function boundsScale(rects: Rect[], viewWidth: number, viewHeight: number, room: number): number {
  if (!rects.length) return 1;
  const right = Math.max(...rects.map((r) => r.x + r.width)) + GAP;
  const bottom = Math.max(...rects.map((r) => r.y + r.height)) + room;
  return Math.min(ZOOM.max, Math.max(ZOOM.min, Math.min(viewWidth / right, viewHeight / bottom)));
}

/**
 * The rows of "arrange" with one and the same space between the panels, each row centered.
 * The rows are as far apart, as long as the height leaves that room.
 */
export function spread(sizes: Size[], rackWidth: number, rackHeight: number, room: number): Map<string, Position> {
  const packed = arrange(sizes, rackWidth);
  const rows = new Map<number, Size[]>();
  for (const size of sizes) {
    const { y } = packed.get(size.id)!;
    rows.set(y, [...(rows.get(y) ?? []), size]);
  }
  const lines = [...rows.values()].map((panels) => ({
    panels,
    width: panels.reduce((sum, p) => sum + p.width, 0),
    height: Math.max(...panels.map((p) => p.height)),
  }));
  const even = (free: number, gaps: number) => Math.max(GAP, Math.floor(free / gaps));
  const gap = Math.min(...lines.map((l) => even(rackWidth - l.width, l.panels.length + 1)));
  const used = lines.reduce((sum, l) => sum + l.height, 0);
  const between = Math.min(gap, even(rackHeight - used - room, lines.length));

  const positions = new Map<string, Position>();
  let y = between;
  for (const { panels, width, height } of lines) {
    let x = Math.max(GAP, Math.floor((rackWidth - width - (panels.length - 1) * gap) / 2));
    for (const panel of panels) {
      positions.set(panel.id, { x, y });
      x += panel.width + gap;
    }
    y += height + between;
  }
  return positions;
}
