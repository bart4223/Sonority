import type { Command } from "./patch.ts";

export type ToWorklet = Command | { op: "record"; on: boolean };

export type FromWorklet =
  /** About 30 times per second: peak volts per output and new scope frames. */
  | { type: "frame"; levels: Record<string, number>; scopes: Record<string, Float32Array>; positions: Record<string, number> }
  | { type: "error"; message: string }
  /** While recording; "recorded" follows the last piece. */
  | { type: "audio"; samples: Float32Array }
  | { type: "recorded" };
