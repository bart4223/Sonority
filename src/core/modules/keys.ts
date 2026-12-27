import { AUDIO_VOLTS, type ModuleType, type Process } from "../module.ts";

/** A very short key press still has to reach the envelope. */
const SHORTEST_GATE_SECONDS = 0.005;
export const MAX_VOICES = 8;

type Voice = {
  /** The held note this voice plays, null: its key is up. */
  owner: number | null;
  /** The last note, kept for the release of the envelope. */
  note: number;
  pitch: number | null;
  shortest: number;
  retrigger: boolean;
  /** When the voice was last taken or given back, to find the oldest one. */
  since: number;
};

/**
 * Keyboard with 1 to 8 voices. With more notes held than voices, the newest ones sound;
 * a note that lost its voice gets one back when a key is released. With one voice this is
 * "the key pressed last wins".
 */
export const keys: ModuleType = {
  type: "keys",
  inputs: [],
  outputs: ["pitch", "gate"],
  params: [
    { name: "octave", min: -2, max: 2, value: 0, integer: true, unit: "oct" },
    { name: "glide", min: 0, max: 0.5, value: 0, unit: "s" },
    { name: "voices", min: 1, max: MAX_VOICES, value: 1, integer: true, unit: "voices" },
  ],
  poly: "source",
  create(sampleRate) {
    const held: number[] = []; // semitones, the newest last
    const voices: Voice[] = Array.from({ length: MAX_VOICES }, () => ({ owner: null, note: 0, pitch: null, shortest: 0, retrigger: false, since: 0 }));
    let count = 1;
    let time = 0;

    function run(voice: Voice, params: Float64Array, outputs: Float64Array): void {
      const target = params[0] + voice.note / 12;
      const seconds = params[1];
      // about 95 % of the way is done after "glide" seconds
      if (voice.pitch === null || seconds <= 0) voice.pitch = target;
      else voice.pitch += (target - voice.pitch) * (1 - Math.exp(-3 / (seconds * sampleRate)));
      outputs[0] = voice.pitch;
      // one low sample between two notes, so that the envelope starts again
      outputs[1] = !voice.retrigger && (voice.owner !== null || voice.shortest > 0) ? AUDIO_VOLTS : 0;
      voice.retrigger = false;
      if (voice.shortest > 0) voice.shortest--;
    }

    function take(semitones: number): void {
      const used = voices.slice(0, count);
      const oldest = (list: Voice[]) => list.sort((a, b) => a.since - b.since)[0];
      // the same note again, else a free voice (the longest silent one), else the oldest is stolen
      const voice =
        used.find((v) => v.note === semitones && v.since > 0) ??
        oldest(used.filter((v) => v.owner === null)) ??
        used.sort((a, b) => held.indexOf(a.owner!) - held.indexOf(b.owner!))[0];
      voice.retrigger = voice.owner !== null || voice.shortest > 0;
      voice.owner = voice.note = semitones;
      voice.since = ++time;
      voice.shortest = Math.ceil(SHORTEST_GATE_SECONDS * sampleRate);
    }

    const process: Process = (_inputs, params, outputs) => run(voices[0], params, outputs);
    process.spread = (params, outputs) => {
      for (let v = 0; v < count; v++) run(voices[v], params, outputs[v]);
    };
    process.setVoices = (n) => {
      count = n;
      for (let v = n; v < MAX_VOICES; v++) Object.assign(voices[v], { owner: null, shortest: 0, since: 0, pitch: null });
    };
    process.note = (semitones, on) => {
      const at = held.indexOf(semitones);
      if (at >= 0) held.splice(at, 1);
      if (on) {
        held.push(semitones);
        take(semitones);
        return;
      }
      const voice = voices.slice(0, count).find((v) => v.owner === semitones);
      if (!voice) return;
      // the newest held note without a voice moves in, without starting the envelope again
      const waiting = held.filter((n) => !voices.slice(0, count).some((v) => v.owner === n)).pop();
      voice.owner = waiting ?? null;
      if (waiting !== undefined) voice.note = waiting;
      voice.since = ++time;
    };
    return process;
  },
};
