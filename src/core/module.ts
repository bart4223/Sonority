// What a module is: named inputs, outputs and parameters, plus a per-sample process function.
// All signals are volts.

export type ParamSpec = { name: string; min: number; max: number; value: number; smooth?: boolean; log?: boolean; hidden?: boolean; unit?: string; integer?: boolean; labels?: string[] };

/** Called once per sample. Arrays are indexed in the order of the names in the module type. */
export type Process = {
  (inputs: Float64Array, params: Float64Array, outputs: Float64Array, data: Int8Array): void;
  /** Only for modules that show their signal: the latest frame, once. */
  take?: () => Float32Array | null;
  /** Only for modules whose progress is shown: clock (0..1 of a bar), sequencer (step). */
  position?: () => number;
  /** Only for modules that are played. */
  note?: (semitones: number, on: boolean) => void;
  /** Only for modules with a "text", called when it changes. Throws if the text is wrong. */
  load?: (text: string) => void;
  /** Only for a voice source: how many voices there are, and one sample of all of them. */
  setVoices?: (count: number) => void;
  spread?: (params: Float64Array, outputs: Float64Array[]) => void;
};

export type ModuleType = {
  type: string;
  inputs: string[];
  outputs: string[];
  params: ParamSpec[];
  /** Inputs that take the cable of another one while they have none, e.g. right: "left". */
  normals?: Record<string, string>;
  /** Former names of inputs, so that older patches still load. */
  aliases?: Record<string, string>;
  /** Only for modules with more than knobs, e.g. the steps of a sequencer. */
  /** With "tracks" the values are one row per track, as in a drum machine. */
  data?: { values: number[]; min: number; max: number; tracks?: string[] };
  /** Only for modules set by a text, the formula of a curve: the text at the start. */
  text?: string;
  /** "source": has a "voices" knob. "sum": one instance for all voices. Else: one per voice it gets. */
  poly?: "source" | "sum";
  create(sampleRate: number): Process;
};

/** Audio signals swing about ±5 V, like in a Eurorack. */
export const AUDIO_VOLTS = 5;

export function clamp(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}
