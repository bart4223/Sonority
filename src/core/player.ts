// Which notes are held, no matter whether by mouse, computer keyboard or MIDI.

/** Physical keys (KeyboardEvent.code) and their semitones above C, laid out like a piano. */
export const KEY_NOTES: ReadonlyMap<string, number> = new Map(
  ["KeyA", "KeyW", "KeyS", "KeyE", "KeyD", "KeyF", "KeyT", "KeyG", "KeyY", "KeyH", "KeyU", "KeyJ", "KeyK", "KeyO", "KeyL", "KeyP", "Semicolon"]
    .map((code, semitones) => [code, semitones]),
);
export const OCTAVE_KEYS: ReadonlyMap<string, number> = new Map([["KeyZ", -1], ["KeyX", 1]]);

/** MIDI note 48 (C3) is the left key of the keyboard module. */
const MIDI_LEFT = 48;

/** Note on and off from a MIDI message, anything else: null. A note on with velocity 0 is an off. */
export function midiNote(data: ArrayLike<number>): { note: number; on: boolean } | null {
  const kind = data[0] & 0xf0;
  if (kind !== 0x90 && kind !== 0x80) return null;
  return { note: data[1] - MIDI_LEFT, on: kind === 0x90 && data[2] > 0 };
}

/** A note sounds as long as at least one source holds it. */
export function createPlayer(send: (note: number, on: boolean) => void) {
  const sources = new Map<string, number>();
  const held = (note: number) => [...sources.values()].includes(note);
  function release(source: string): void {
    const note = sources.get(source);
    if (note === undefined) return;
    sources.delete(source);
    if (!held(note)) send(note, false);
  }
  return {
    press(source: string, note: number): void {
      release(source);
      sources.set(source, note);
      send(note, true);
    },
    release,
    /** All sources whose name starts with "prefix", without one: everything. */
    releaseAll(prefix = ""): void {
      for (const source of [...sources.keys()]) if (source.startsWith(prefix)) release(source);
    },
    held,
    notes: () => [...new Set(sources.values())],
  };
}
