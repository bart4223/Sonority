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
const lfo = (rate: number, level: number): FileModule => ({ id: "lfo1", type: "lfo", knobs: { rate, level } });
const noise: FileModule = { id: "noise1", type: "noise" };
const keys: FileModule = { id: "keys1", type: "keys", knobs: { octave: 0, glide: 0.02 } };
const vcf = (cutoff: number, res: number, depth: number): FileModule => ({ id: "vcf1", type: "vcf", knobs: { cutoff, res, depth } });
const mixer = (level1: number, level2: number, level3: number, level4: number): FileModule => ({
  id: "mixer1",
  type: "mixer",
  knobs: { level1, level2, level3, level4 },
});
const delay = (time: number, feedback: number, mix: number): FileModule => ({ id: "delay1", type: "delay", knobs: { time, feedback, mix } });
const reverb = (size: number, damp: number, mix: number): FileModule => ({ id: "reverb1", type: "reverb", knobs: { size, damp, mix } });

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
  sample("acid", "Acid line",
    [
      clock(125),
      seq("seq1", [1, 1, 6, _, 1, 4, _, 1, 1, _, 6, 7, _, 1, 4, 3]),
      adsr("adsr1", 0.002, 0.18, 0.1, 0.08),
      lfo(0.08, 1),
      mixer(0.6, 0.25, 0, 0),
      vco("vco1", 55),
      vcf(220, 0.82, 0.8),
      vca("vca1", 0, 1),
      scope(20),
      out("out1", 0.2),
    ],
    [
      ["clock1.gate", "seq1.clock"],
      ["seq1.pitch", "vco1.pitch"],
      ["seq1.gate", "adsr1.gate"],
      ["adsr1.env", "mixer1.in1"],
      ["lfo1.sine", "mixer1.in2"],
      ["mixer1.out", "vcf1.cutoff"],
      ["vco1.saw", "vcf1.in"],
      ["vcf1.low", "vca1.in"],
      ["adsr1.env", "vca1.cv"],
      ["vca1.out", "out1.in"],
      ["vca1.out", "scope1.in"],
    ]),
  sample("wind", "Wind",
    [noise, lfo(0.12, 1), vcf(600, 0.75, 0.25), reverb(0.85, 0.4, 0.4), scope(100), out("out1", 0.3)],
    [
      ["noise1.pink", "vcf1.in"],
      ["lfo1.sine", "vcf1.cutoff"],
      ["vcf1.band", "reverb1.in"],
      ["reverb1.out", "out1.in"],
      ["reverb1.out", "scope1.in"],
    ]),
  sample("drums", "Drum beat",
    [
      clock(120),
      seq("seq1", [1, _, _, _, 1, _, _, _, 1, _, _, _, 1, _, 1, _]),
      seq("seq2", [_, _, 1, _, _, _, 1, _, _, _, 1, _, _, 1, 1, _]),
      adsr("adsr1", 0.001, 0.25, 0, 0.2),
      adsr("adsr2", 0.001, 0.05, 0, 0.04),
      vca("vca1", 0.3, 0), // how far the envelope bends the pitch of the kick
      vco("vco1", 48),
      vca("vca2", 0, 1),
      noise,
      vcf(8000, 0.2, 0),
      vca("vca3", 0, 1),
      mixer(1, 0.35, 0, 0),
      scope(100),
      out("out1", 0.35),
    ],
    [
      ["clock1.gate", "seq1.clock"],
      ["clock1.gate", "seq2.clock"],
      ["seq1.gate", "adsr1.gate"],
      ["adsr1.env", "vca1.in"],
      ["vca1.out", "vco1.pitch"],
      ["vco1.sine", "vca2.in"],
      ["adsr1.env", "vca2.cv"],
      ["seq2.gate", "adsr2.gate"],
      ["noise1.white", "vcf1.in"],
      ["vcf1.high", "vca3.in"],
      ["adsr2.env", "vca3.cv"],
      ["vca2.out", "mixer1.in1"],
      ["vca3.out", "mixer1.in2"],
      ["mixer1.out", "out1.in"],
      ["mixer1.out", "scope1.in"],
    ]),
  sample("echo", "Echo melody",
    [
      clock(100),
      seq("seq1", [6, _, _, _, 8, _, 9, _, _, _, 4, _, _, _, _, _]),
      adsr("adsr1", 0.005, 0.25, 0.2, 0.2),
      vco("vco1", 220),
      vca("vca1", 0, 1),
      delay(0.45, 0.5, 0.4), // three sixteenths at 100 BPM
      reverb(0.75, 0.5, 0.25),
      scope(20),
      out("out1", 0.3),
    ],
    [
      ["clock1.gate", "seq1.clock"],
      ["seq1.pitch", "vco1.pitch"],
      ["seq1.gate", "adsr1.gate"],
      ["vco1.sine", "vca1.in"],
      ["adsr1.env", "vca1.cv"],
      ["vca1.out", "delay1.in"],
      ["delay1.out", "reverb1.in"],
      ["reverb1.out", "out1.in"],
      ["reverb1.out", "scope1.in"],
    ]),
  sample("band", "Little band",
    [
      clock(110),
      seq("seq1", [1, _, 1, _, _, 1, _, _, 3, _, 3, _, _, 4, _, _]), // bass
      seq("seq2", [_, _, 8, _, 9, _, _, 11, _, _, 9, _, 8, _, 6, _]), // melody
      seq("seq3", [1, _, _, _, 1, _, _, _, 1, _, _, _, 1, _, _, _]), // kick
      seq("seq4", [_, _, 1, _, _, _, 1, _, _, _, 1, _, _, _, 1, 1]), // hi-hat
      adsr("adsr1", 0.005, 0.15, 0.3, 0.08),
      adsr("adsr2", 0.005, 0.2, 0.2, 0.3),
      adsr("adsr3", 0.001, 0.22, 0, 0.18),
      adsr("adsr4", 0.001, 0.05, 0, 0.04),
      vco("vco1", 55),
      vco("vco2", 220),
      vco("vco3", 48),
      vca("vca1", 0, 1),
      vca("vca2", 0, 1),
      vca("vca3", 0.3, 0),
      vca("vca4", 0, 1),
      noise,
      vcf(8000, 0.2, 0),
      vca("vca5", 0, 1),
      mixer(0.45, 0.35, 0.8, 0.2),
      reverb(0.5, 0.5, 0.18),
      out("out1", 0.3),
    ],
    [
      ["clock1.gate", "seq1.clock"],
      ["clock1.gate", "seq2.clock"],
      ["clock1.gate", "seq3.clock"],
      ["clock1.gate", "seq4.clock"],
      ["seq1.pitch", "vco1.pitch"],
      ["seq1.gate", "adsr1.gate"],
      ["vco1.square", "vca1.in"],
      ["adsr1.env", "vca1.cv"],
      ["seq2.pitch", "vco2.pitch"],
      ["seq2.gate", "adsr2.gate"],
      ["vco2.saw", "vca2.in"],
      ["adsr2.env", "vca2.cv"],
      ["seq3.gate", "adsr3.gate"],
      ["adsr3.env", "vca3.in"],
      ["vca3.out", "vco3.pitch"],
      ["vco3.sine", "vca4.in"],
      ["adsr3.env", "vca4.cv"],
      ["seq4.gate", "adsr4.gate"],
      ["noise1.white", "vcf1.in"],
      ["vcf1.high", "vca5.in"],
      ["adsr4.env", "vca5.cv"],
      ["vca1.out", "mixer1.in1"],
      ["vca2.out", "mixer1.in2"],
      ["vca4.out", "mixer1.in3"],
      ["vca5.out", "mixer1.in4"],
      ["mixer1.out", "reverb1.in"],
      ["reverb1.out", "out1.in"],
    ]),
  sample("keys", "Play me",
    [
      keys,
      adsr("adsr1", 0.01, 0.3, 0.6, 0.4),
      vco("vco1", 130.8), // C3, so that the left key is a C
      vcf(700, 0.4, 0.4),
      vca("vca1", 0, 1),
      delay(0.3, 0.3, 0.2),
      reverb(0.6, 0.5, 0.2),
      scope(20),
      out("out1", 0.3),
    ],
    [
      ["keys1.pitch", "vco1.pitch"],
      ["keys1.gate", "adsr1.gate"],
      ["vco1.saw", "vcf1.in"],
      ["adsr1.env", "vcf1.cutoff"],
      ["vcf1.low", "vca1.in"],
      ["adsr1.env", "vca1.cv"],
      ["vca1.out", "delay1.in"],
      ["delay1.out", "reverb1.in"],
      ["reverb1.out", "out1.in"],
      ["reverb1.out", "scope1.in"],
    ]),
];
