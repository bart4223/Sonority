// The sound clips of the wiki: the patches of the pictures, rendered with the core (no browser) to MP3.
//   npm run sounds        needs ffmpeg
//   npm run sounds -- 12 13    only these phases
// recordings/SonorityR0.mp3, R1 and so on are numbered in the order of the clips below, not by phase.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { Patch } from "../src/core/patch.ts";
import { checkPatch, toCommands, type PatchFile } from "../src/core/patchfile.ts";
import { samples } from "../src/core/samples.ts";

const RATE = 48000;
const out = new URL("../recordings/", import.meta.url);
/** At "at" seconds: something changes while the patch plays. */
type Event = { at: number; set?: [string, number]; on?: number; off?: number };

const builtIn = (id: string) => samples.find((s) => s.id === id)!.file;
const own = (modules: object[], cables: string) => {
  const result = checkPatch(JSON.stringify({ sonority: 1, name: "wiki", modules, cables: cables.split(" ").map((c) => c.split(">")) }));
  if (!result.file) throw new Error(result.errors.join("; "));
  return result.file;
};
/** Keys held from "at" for "length" seconds. */
const hold = (at: number, length: number, ...notes: number[]): Event[] =>
  notes.flatMap((note) => [{ at, on: note }, { at: at + length, off: note }]);

const clips: { phase: number; seconds: number; file: PatchFile; events?: Event[]; stereo?: boolean }[] = [
  {
    phase: 1, seconds: 4,
    file: own([{ id: "vco1", type: "vco", knobs: { freq: 110 } }, { id: "out1", type: "out", knobs: { volume: 0.3 } }], "vco1.sine>out1.in"),
    events: [220, 330, 440].map((freq, i) => ({ at: i + 1, set: ["vco1.freq", freq] })),
  },
  { phase: 2, seconds: 4, file: builtIn("tremolo") },
  { phase: 4, seconds: 8, file: builtIn("first") },
  { phase: 7, seconds: 10, file: builtIn("acid") },
  {
    phase: 8, seconds: 7, file: builtIn("keys"),
    events: [0, 4, 7, 12, 7, 4, 2, 5, 9, 5, 4, 0].flatMap((note, i) => hold(0.2 + i * 0.45, 0.35, note)),
  },
  { phase: 9, seconds: 12, file: builtIn("wander") },
  {
    phase: 10, seconds: 11, file: builtIn("chords"),
    events: [[0, 4, 7], [5, 9, 12], [2, 5, 9], [-1, 2, 7], [0, 4, 7, 12]].flatMap((chord, i) => hold(0.1 + i * 1.8, 1.5, ...chord)),
  },
  { phase: 12, seconds: 14, file: builtIn("groove") },
  { phase: 13, seconds: 16, file: builtIn("wide"), stereo: true },
];
const wanted = process.argv.slice(2).map(Number);

mkdirSync(out, { recursive: true });
for (const [number, { phase, seconds, file, events = [], stereo = false }] of clips.entries()) {
  if (wanted.length && !wanted.includes(phase)) continue;
  const channels = stereo ? 2 : 1;
  const name = `SonorityR${number}.mp3`;
  const patch = new Patch(RATE);
  for (const command of toCommands(file)) patch.apply(command);
  for (const { id, type } of file.modules) if (type === "out") patch.apply({ op: "set", target: `${id}.on`, value: 1 });
  const keyboard = file.modules.find((m) => m.type === "keys")?.id;
  const waiting = [...events].sort((a, b) => a.at - b.at);
  const length = seconds * RATE;
  const pcm = new Int16Array(length * channels); // stereo: left and right in turn
  for (let i = 0; i < length; i++) {
    while (waiting.length && waiting[0].at * RATE <= i) {
      const { set, on, off } = waiting.shift()!;
      if (set) patch.apply({ op: "set", target: set[0], value: set[1] });
      if (on !== undefined) patch.apply({ op: "note", id: keyboard!, note: on, on: true });
      if (off !== undefined) patch.apply({ op: "note", id: keyboard!, note: off, on: false });
    }
    const fade = Math.min(1, (length - i) / (0.3 * RATE));
    pcm[i * channels] = Math.round((patch.next() / 5) * fade * 32767);
    if (stereo) pcm[i * channels + 1] = Math.round((patch.right / 5) * fade * 32767);
  }
  const path = new URL(name, out).pathname;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "s16le", "-ar", String(RATE), "-ac", String(channels), "-i", "-", "-b:a", stereo ? "192k" : "128k", decodeURIComponent(path)], {
    input: Buffer.from(pcm.buffer),
  });
  const peak = pcm.reduce((max, v) => Math.max(max, Math.abs(v)), 0) / 32767;
  console.log(`${name}: phase ${phase}, ${seconds} s, peak ${peak.toFixed(2)}`);
}
