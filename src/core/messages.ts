export type ToWorklet =
  | { type: "freq"; value: number }
  | { type: "volume"; value: number }
  | { type: "gate"; on: boolean };

/** Peak of the last meter interval in volts. Proves that the worklet is really computing. */
export type FromWorklet = { type: "peak"; volts: number };
