// What each module does: shown by the "?" of its panel and by "help <module>" in the console.

export type ModuleHelp = {
  title: string;
  about: string;
  inputs: Record<string, string>;
  outputs: Record<string, string>;
  knobs: Record<string, string>;
  /** Only for modules with more to operate than knobs. */
  more?: string;
  /** Cables that show the module at work, each [from, to]. */
  example: [string, string][];
};

export const moduleHelp: Record<string, ModuleHelp> = {
  clock: {
    title: "Clock",
    about: "Gives the beat: one pulse per sixteenth note.",
    inputs: {},
    outputs: { gate: "the pulses, for a sequencer" },
    knobs: { tempo: "beats per minute" },
    example: [["clock1.gate", "seq1.clock"]],
  },
  seq: {
    title: "Sequencer",
    about: "Plays a pattern of 16 notes, one step per pulse.",
    inputs: { clock: "every pulse moves one step on" },
    outputs: { pitch: "the note of the step, for a VCO", gate: "open while a note plays, for an envelope" },
    knobs: {},
    more: "Click a cell to set the note of a step, click it again for a rest.",
    example: [["clock1.gate", "seq1.clock"], ["seq1.pitch", "vco1.pitch"], ["seq1.gate", "adsr1.gate"]],
  },
  drums: {
    title: "Drum machine",
    about: "Kick, snare, closed and open hi-hat on a grid of 16 steps.",
    inputs: { clock: "every pulse moves one step on" },
    outputs: { mix: "all four together", kick: "the kick alone", snare: "the snare alone", hat: "the closed hi-hat alone", open: "the open hi-hat alone" },
    knobs: { kick: "level of the kick", snare: "level of the snare", hat: "level of the closed hi-hat", open: "level of the open hi-hat", tune: "pitch of the kick", decay: "how long the kick rings" },
    more: "Click a cell to set or remove a hit. The closed hi-hat stops the open one. Console: beat drums1 kick x...",
    example: [["clock1.gate", "drums1.clock"], ["drums1.mix", "out1.left"]],
  },
  keys: {
    title: "Keyboard",
    about: "Play with mouse, computer keys or MIDI.",
    inputs: {},
    outputs: { pitch: "the played note, for a VCO", gate: "open while a key is held, for an envelope" },
    knobs: { octave: "shifts the keys", glide: "slides from note to note", voices: "2 to 8 play chords" },
    example: [["keys1.pitch", "vco1.pitch"], ["keys1.gate", "adsr1.gate"]],
  },
  adsr: {
    title: "ADSR envelope",
    about: "The loudness curve of a note: it rises, falls, holds and fades out.",
    inputs: { gate: "starts the note and holds it" },
    outputs: { env: "0 to 5 V, for a VCA or the cutoff of a filter" },
    knobs: { attack: "time to get loud", decay: "time to fall to the held level", sustain: "level while the gate is open", release: "time to fade out" },
    example: [["seq1.gate", "adsr1.gate"], ["adsr1.env", "vca1.cv"]],
  },
  lfo: {
    title: "LFO",
    about: "A slow oscillator that moves other modules, for tremolo, vibrato or a sweeping filter.",
    inputs: {},
    outputs: { sine: "soft", tri: "even up and down", saw: "rising, then jumping back", square: "switching between two values" },
    knobs: { rate: "how fast", level: "how far" },
    example: [["lfo1.sine", "vcf1.cutoff"]],
  },
  quant: {
    title: "Quantizer",
    about: "Pulls a voltage to the notes of a scale, so that any signal plays in key.",
    inputs: { in: "any voltage, e.g. from an LFO" },
    outputs: { out: "the nearest note, for a VCO", change: "a short pulse for every new note" },
    knobs: { scale: "which notes are allowed", root: "the note the scale starts at" },
    example: [["lfo1.tri", "quant1.in"], ["quant1.out", "vco1.pitch"], ["quant1.change", "adsr1.gate"]],
  },
  vco: {
    title: "VCO oscillator",
    about: "The sound source.",
    inputs: { pitch: "changes the frequency, one volt is one octave" },
    outputs: { sine: "soft and pure", saw: "bright, good for filtering", square: "hollow" },
    knobs: { freq: "the frequency at 0 V" },
    example: [["seq1.pitch", "vco1.pitch"], ["vco1.saw", "vcf1.in"]],
  },
  curve: {
    title: "Curve",
    about: "A formula y = f(x) as waveform or envelope, x from 0 to 2π.",
    inputs: { pitch: "changes the frequency of the wave", gate: "starts the envelope" },
    outputs: { wave: "the curve repeated, as sound", env: "the curve once, as envelope" },
    knobs: { freq: "frequency of the wave", length: "duration of the envelope", a: "factor in the formula", b: "factor in the formula", c: "factor in the formula", d: "factor in the formula" },
    more: "Type a formula such as sin(x) + sin(3x)/a, or pick one from Curves…",
    example: [["keys1.pitch", "curve1.pitch"], ["curve1.wave", "vca1.in"]],
  },
  noise: {
    title: "Noise",
    about: "All frequencies at once, for drums, wind and surf.",
    inputs: {},
    outputs: { white: "bright", pink: "softer" },
    knobs: {},
    example: [["noise1.white", "vcf1.in"]],
  },
  vcf: {
    title: "VCF filter",
    about: "Takes frequencies away and so changes the colour of a sound.",
    inputs: { in: "the sound", cutoff: "moves the cutoff" },
    outputs: { low: "what is below the cutoff", band: "what is around it", high: "what is above it" },
    knobs: { cutoff: "where the filter works", res: "emphasis at the cutoff", depth: "how far the voltage at cutoff moves it" },
    example: [["vco1.saw", "vcf1.in"], ["adsr1.env", "vcf1.cutoff"], ["vcf1.low", "vca1.in"]],
  },
  vca: {
    title: "VCA amplifier",
    about: "Makes a signal louder or quieter, controlled by a voltage.",
    inputs: { in: "the sound", cv: "the controlling voltage, 5 V is full" },
    outputs: { out: "the sound at its new level" },
    knobs: { gain: "level without a voltage", depth: "how much the voltage at cv adds" },
    more: "For notes that start and end: gain 0, depth 1 and an envelope at cv.",
    example: [["vco1.saw", "vca1.in"], ["adsr1.env", "vca1.cv"], ["vca1.out", "out1.left"]],
  },
  mixer: {
    title: "Mixer",
    about: "Adds up to four signals.",
    inputs: { in1: "first signal", in2: "second signal", in3: "third signal", in4: "fourth signal" },
    outputs: { out: "the sum" },
    knobs: { level1: "level of in1", level2: "level of in2", level3: "level of in3", level4: "level of in4" },
    example: [["vco1.saw", "mixer1.in1"], ["vco2.square", "mixer1.in2"], ["mixer1.out", "vcf1.in"]],
  },
  delay: {
    title: "Delay",
    about: "Echoes.",
    inputs: { in: "the sound" },
    outputs: { out: "sound and all echoes", left: "sound and the echoes of the left side", right: "sound and the echoes of the right side" },
    knobs: { time: "time between echoes", feedback: "how many echoes", mix: "share of the echoes" },
    more: "Patch left and right to Out: the echoes jump from side to side (ping-pong).",
    example: [["vca1.out", "delay1.in"], ["delay1.left", "out1.left"], ["delay1.right", "out1.right"]],
  },
  reverb: {
    title: "Reverb",
    about: "The sound of a room.",
    inputs: { in: "the sound" },
    outputs: { out: "sound and room in one signal", left: "the left side of the room", right: "the right side of the room" },
    knobs: { size: "how long it rings", damp: "takes the brightness out of the room", mix: "share of the room" },
    more: "Patch left and right to Out and the room gets wide.",
    example: [["vca1.out", "reverb1.in"], ["reverb1.left", "out1.left"], ["reverb1.right", "out1.right"]],
  },
  pan: {
    title: "Pan",
    about: "Places a sound between left and right.",
    inputs: { in: "the sound", cv: "moves the place, ±5 V reach both sides" },
    outputs: { left: "to Out left", right: "to Out right" },
    knobs: { pan: "the place: left, middle or right", depth: "how far cv moves it" },
    more: "An LFO at cv lets the sound wander.",
    example: [["lfo1.sine", "pan1.cv"], ["vco1.saw", "pan1.in"], ["pan1.left", "out1.left"], ["pan1.right", "out1.right"]],
  },
  scope: {
    title: "Scope",
    about: "Draws the signal, to see what a module does.",
    inputs: { in: "the signal to look at" },
    outputs: {},
    knobs: { time: "how much time one screen shows" },
    example: [["vco1.saw", "scope1.in"]],
  },
  out: {
    title: "Out",
    about: "The way to the speakers. Without it nothing is heard.",
    inputs: { left: "what you hear on the left", right: "what you hear on the right" },
    outputs: {},
    knobs: { volume: "loudness" },
    more: "One cable alone plays on both sides. Several Out modules add up.",
    example: [["vca1.out", "out1.left"]],
  },
};

/** The same as lines of text, for the console. */
export function helpLines(type: string): string[] {
  const help = moduleHelp[type];
  const part = (name: string, entries: Record<string, string>) => Object.entries(entries).map(([key, text]) => `  ${name} ${key}: ${text}`);
  return [
    `${help.title}: ${help.about}`,
    ...part("in", help.inputs),
    ...part("out", help.outputs),
    ...part("knob", help.knobs),
    ...(help.more ? [`  ${help.more}`] : []),
    `  e.g. ${help.example.map(([from, to]) => `${from} -> ${to}`).join(", ")}`,
  ];
}
