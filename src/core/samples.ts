// Patches that come with the app. The first one is the rack on the very first start.
import type { FileModule, PatchFile } from "./patchfile.ts";

export type Sample = { id: string; file: PatchFile };

const _ = null;
const sample = (id: string, name: string, modules: FileModule[], cables: PatchFile["cables"]): Sample => ({
  id,
  file: { sonority: 1, name, modules, cables },
});

const clock = (tempo: number): FileModule => ({ id: "clock1", type: "clock", knobs: { tempo } });
const seq = (id: string, steps: (number | null)[]): FileModule => ({ id, type: "seq", steps });
const adsr = (id: string, attack: number, decay: number, sustain: number, release: number): FileModule => ({
  id,
  type: "adsr",
  knobs: { attack, decay, sustain, release },
});
const vco = (id: string, freq: number): FileModule => ({ id, type: "vco", knobs: { freq } });
const vca = (id: string, gain: number, depth: number): FileModule => ({ id, type: "vca", knobs: { gain, depth } });
const scope = (time: number): FileModule => ({ id: "scope1", type: "scope", knobs: { time } });
const out = (id: string, volume: number): FileModule => ({ id, type: "out", knobs: { volume } });

/** clock → sequencer → VCO, envelope → VCA → out and scope. */
const voice = (wave: "sine" | "saw" | "square"): PatchFile["cables"] => [
  ["clock1.gate", "seq1.clock"],
  ["seq1.pitch", "vco1.pitch"],
  ["seq1.gate", "adsr1.gate"],
  [`vco1.${wave}`, "vca1.in"],
  ["adsr1.env", "vca1.cv"],
  ["vca1.out", "out1.in"],
  ["vca1.out", "scope1.in"],
];

const chain = (wave: "sine" | "saw" | "square", tempo: number, steps: (number | null)[], freq: number, envelope: FileModule, volume: number) => [
  clock(tempo),
  seq("seq1", steps),
  envelope,
  vco("vco1", freq),
  vca("vca1", 0, 1),
  scope(20),
  out("out1", volume),
];

export const samples: Sample[] = [
  sample("first", "First steps",
    chain("saw", 110, [1, _, 3, 4, _, 6, 4, _, 1, _, 8, 6, _, 4, 3, _], 110, adsr("adsr1", 0.005, 0.15, 0.4, 0.2), 0.25),
    voice("saw")),
  sample("bass", "Bass line",
    chain("square", 120, [1, 1, _, 1, 3, _, 1, _, 1, 1, _, 6, _, 4, 3, 2], 55, adsr("adsr1", 0.002, 0.08, 0.2, 0.05), 0.2),
    voice("square")),
  sample("arpeggio", "Arpeggio",
    chain("sine", 160, [1, 3, 4, 6, 8, 9, 11, 9, 8, 6, 4, 3, 2, 4, 5, 7], 220, adsr("adsr1", 0.002, 0.2, 0.15, 0.6), 0.3),
    voice("sine")),
  sample("tremolo", "Tremolo",
    [vco("vco1", 220), vco("lfo1", 5), vca("vca1", 0.6, 0.4), scope(100), out("out1", 0.2)],
    [["vco1.sine", "vca1.in"], ["lfo1.sine", "vca1.cv"], ["vca1.out", "out1.in"], ["vca1.out", "scope1.in"]]),
  sample("siren", "Siren",
    [vco("lfo1", 0.4), vca("vca1", 0.15, 0), vco("vco1", 440), scope(10), out("out1", 0.15)],
    [["lfo1.sine", "vca1.in"], ["vca1.out", "vco1.pitch"], ["vco1.sine", "out1.in"], ["vco1.sine", "scope1.in"]]),
  sample("duo", "Two voices",
    [
      clock(100),
      seq("seq1", [1, _, _, _, 4, _, _, _, 3, _, _, _, 2, _, _, _]),
      seq("seq2", [_, 6, 8, _, _, 9, 8, _, _, 6, 7, _, _, 8, 6, 4]),
      adsr("adsr1", 0.01, 0.4, 0.5, 0.3),
      adsr("adsr2", 0.002, 0.1, 0.2, 0.3),
      vco("vco1", 110),
      vco("vco2", 220),
      vca("vca1", 0, 1),
      vca("vca2", 0, 1),
      out("out1", 0.2),
      out("out2", 0.15),
    ],
    [
      ["clock1.gate", "seq1.clock"],
      ["clock1.gate", "seq2.clock"],
      ["seq1.pitch", "vco1.pitch"],
      ["seq2.pitch", "vco2.pitch"],
      ["seq1.gate", "adsr1.gate"],
      ["seq2.gate", "adsr2.gate"],
      ["vco1.saw", "vca1.in"],
      ["vco2.sine", "vca2.in"],
      ["adsr1.env", "vca1.cv"],
      ["adsr2.env", "vca2.cv"],
      ["vca1.out", "out1.in"],
      ["vca2.out", "out2.in"],
    ]),
];
