import type { Command } from "./patch.ts";

export type ToWorklet = Command;

export type FromWorklet =
  /** Peak of the last meter interval in volts. */
  | { type: "peak"; volts: number }
  | { type: "error"; message: string };
