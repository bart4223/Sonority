// Cables are single cubic Béziers from jack to jack with both handles pointing down (as in Splines2).

export type Point = { x: number; y: number };
export type Curve = readonly [Point, Point, Point, Point];

export function cableCurve(a: Point, b: Point, swing = 1): Curve {
  // long cables stop sagging deeper, so that they stay inside the rack
  const sag = Math.min(130, 40 + 0.25 * Math.hypot(b.x - a.x, b.y - a.y)) * swing;
  return [a, { x: a.x, y: a.y + sag }, { x: b.x, y: b.y + sag }, b];
}

export function pointAt([a, b, c, d]: Curve, t: number): Point {
  const u = 1 - t;
  const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return {
    x: k[0] * a.x + k[1] * b.x + k[2] * c.x + k[3] * d.x,
    y: k[0] * a.y + k[1] * b.y + k[2] * c.y + k[3] * d.y,
  };
}

const sample = (curve: Curve, steps: number) => Array.from({ length: steps + 1 }, (_, i) => pointAt(curve, i / steps));

export function length(curve: Curve, steps = 40): number {
  const p = sample(curve, steps);
  return p.slice(1).reduce((sum, q, i) => sum + Math.hypot(q.x - p[i].x, q.y - p[i].y), 0);
}

/** Point after a distance along the cable, for a dot that moves at constant speed. */
export function pointAtLength(curve: Curve, distance: number, steps = 40): Point {
  const p = sample(curve, steps);
  let rest = Math.max(0, distance);
  for (let i = 1; i < p.length; i++) {
    const part = Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
    if (rest <= part && part > 0) {
      const f = rest / part;
      return { x: p[i - 1].x + (p[i].x - p[i - 1].x) * f, y: p[i - 1].y + (p[i].y - p[i - 1].y) * f };
    }
    rest -= part;
  }
  return p[p.length - 1];
}

/** Shortest distance from a point to the cable, for picking. */
export function distanceTo(curve: Curve, point: Point, steps = 40): number {
  const p = sample(curve, steps);
  let best = Infinity;
  for (let i = 1; i < p.length; i++) {
    const dx = p[i].x - p[i - 1].x;
    const dy = p[i].y - p[i - 1].y;
    const len = dx * dx + dy * dy;
    const t = len ? Math.min(1, Math.max(0, ((point.x - p[i - 1].x) * dx + (point.y - p[i - 1].y) * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(point.x - p[i - 1].x - t * dx, point.y - p[i - 1].y - t * dy));
  }
  return best;
}

export const SWING_MS = 900;

/** Factor for the sag after plugging: starts deeper, swings and settles at 1. */
export function swing(elapsedMs: number): number {
  if (elapsedMs < 0 || elapsedMs >= SWING_MS) return 1;
  return 1 + 0.45 * (1 - elapsedMs / SWING_MS) ** 2 * Math.cos(elapsedMs / 60);
}
