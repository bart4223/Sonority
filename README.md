# Sonority

A modular synthesizer in the style of a Eurorack, built as a single-page app by Bart4223.
Every module is a panel with knobs and jacks. Cables and console commands connect them.

It is meant as an **instrument to play**. The [wiki](https://github.com/bart4223/sonority/wiki) shows
in pictures and sound how it grew.

![Sonority](images/title.png)

## Quick start
1. Open `dist/Sonority.html` in a browser. It is a single file and needs no server.
2. Load **Play me** from **Samples**.
3. Play on the keys with the mouse or the row `A S D F G H J K L ;`.

**Start** runs and stops the sound. Some samples, like **Acid line** or **Little band**, play on their own.

## Playing
Load the sample **Play me**, or add a **Keyboard** and patch `pitch` to a VCO and `gate` to an ADSR.
With the VCO at 131 Hz the left key is a C.

- **Mouse or finger:** click or slide over the keys
- **Computer keyboard:** the row `A S D F G H J K L ;` plays the white keys, the row above the black ones.
  The keys are used by their position, the labels on the panel follow your keyboard layout.
  `Z` / `X` (on a German keyboard `Y` / `X`) change the octave.
- **MIDI:** connect a keyboard and press **MIDI**. C3 is the left key. It needs a browser with Web MIDI
  (Chrome) and `dist/Sonority.html`. The artifact offers no MIDI permission, so expect it to be blocked there.
- With one voice (the default) the key pressed last wins. `glide` slides from note to note.
- `voices` 2 to 8 plays chords, see [Polyphony](#polyphony)

A key starts the sound if it is stopped.

### Polyphony
Set `voices` on the Keyboard (console: `set keys1.voices 6`) or load **Chord pad** or **Chord organ**.
The patch is made once; every module behind the keyboard then exists once per voice, shown as `×6`
behind its name.

- Delay, Reverb, Scope and Out exist only once and get all voices added up
- Modules that the keyboard does not reach (an LFO, a drone) exist once and feed every voice. Mixed into a
  per-voice mixer, a drone therefore gets louder with every voice
- A new note takes the voice that was released longest ago; if all keys are still held it takes the oldest
  one (voice stealing). A stolen note comes back when a voice is free and its key is still down
- A chord needs `gate → ADSR → VCA` in the patch. Without it, voices that play nothing are heard as well
- More voices add up: turn down the volume of Out if a chord distorts

### Recording
**Record** writes down what you hear, up to 10 minutes; press it again (or **Stop**) to save it.
The list next to it chooses the format:

- **WAV:** 16 bit stereo, without loss. In the artifact the file comes inside a ZIP.
- **MP3:** 192 kbit/s stereo, much smaller. Encoded with [lamejs](https://github.com/gideonstele/lamejs) (LGPL-3.0).

If you decline the download, **Save recording** offers it again, also in the other format.
Console: `record [on|off|wav|mp3]`, `midi`.

## Patching
- Drag from jack to jack, or click one and then the other (keyboard: Enter on both)
- Pull a plug from an input or drag a cable to replug it, drop it in the open to remove it
- Click a cable and press Delete or ×
- Add modules with the buttons at the top, remove them with the × in their title (their cables go too)
- Move modules by their title (or with the arrow keys), **Arrange** tidies up along the signal flow
- Knobs: drag up and down, Shift for fine, mouse wheel, arrow keys, double click to reset
- **Undo** and **Redo** (Ctrl+Z / ⌘Z, with Shift to redo, or Ctrl+Y) take back changes of the rack, also
  loading another patch, up to 100 steps. The sound goes on. Console: `undo`, `redo`

### Rack
All modules have the same height, as in a Eurorack.
Arrange has two modes: "Packed" puts the modules close together, "Even spacing" leaves the same space between them.
"Fill window" zooms the whole rack (75 % to 220 %) so that the modules use the window. Until a module is
moved by hand, they are also arranged anew when the window or the set of modules changes.
**Dark** and **Modern look** change the appearance.

### Console
Open it with the **Console** button or Ctrl+K / ⌘K, close it with Escape.
```
add vco lead
patch lead.square out1.left
set lead.freq 220hz
set out1.volume 20%
step seq1 3 -
list
```
`application.dark on|off|auto` switches dark mode (also the **Dark** checkbox), `auto` follows the system.
`help` shows all commands. Tab completes, → takes the grey suggestion, ↑ and ↓ repeat earlier lines.
One table in `src/core/console.ts` is the source for running, help, completion and suggestions.

## Modules
The **?** in the title of a module explains its inputs, outputs and knobs and shows an example.
Console: `help vco`, or `help vco1` for a module in the rack.

| Module | Inputs | Outputs | Knobs |
|---|---|---|---|
| Clock | | gate | tempo |
| Sequencer | clock | pitch, gate | 16 steps |
| Drums | clock | mix, kick, snare, hat, open | kick, snare, hat, open, tune, decay, 4 × 16 steps |
| Keyboard | | pitch, gate | octave, glide, voices |
| ADSR | gate | env | attack, decay, sustain, release |
| LFO | | sine, tri, saw, square | rate, level |
| Quantizer | in | out, change | scale, root |
| VCO | pitch | sine, saw, square | freq |
| Curve | pitch, gate | wave, env | freq, length, a to d |
| Noise | | white, pink | |
| VCF | in, cutoff | low, band, high | cutoff, res, depth |
| VCA | in, cv | out | gain, depth |
| Mixer | in1 to in4 | out | level1 to level4 |
| Delay | in | out, left, right | time, feedback, mix |
| Reverb | in | out, left, right | size, damp, mix |
| Pan | in, cv | left, right | pan, depth |
| Scope | in | | time |
| Out | left, right | | volume |

`depth` of the VCF sets how far a voltage at `cutoff` moves the filter: at 100 % one volt is one octave.

### Sequencer
`clock1.gate → seq1.clock`, `seq1.pitch → vco1.pitch`, `seq1.gate → adsr1.gate`, `adsr1.env → vca1.cv`.
The grid has 16 steps (sixteenth notes) and one note per step. Its rows are two octaves of the minor
pentatonic scale above the frequency of the VCO.

### Quantizer
Snaps the voltage at `in` to the nearest note of a scale: `chromatic`, `major`, `minor`, `penta`,
`minorpenta` or `blues`, starting at `root`. `change` sends a short gate for every new note, for an envelope.
`lfo1.tri → quant1.in`, `quant1.out → vco1.pitch`, `quant1.change → adsr1.gate`.
Console: `set quant1.scale minor`, `set quant1.root d#`.

### Curve
A function `y = f(x)` as sound, written as in [Curves2](https://github.com/bart4223/Curves2).
x runs from 0 to 2π.

- **wave** repeats the curve at `freq` (1 V/octave at `pitch`), centred and scaled to ±5 V
- **env** runs through it once in `length` when the gate opens, scaled from 0 V (lowest point) to 5 V (highest),
  and stays at the end while the gate is open
- Type a formula into the field or pick one from **Curves…**; `a` to `d` are the factor knobs
- Console: `formula curve1 sin(x) + sin(3x)/a`
- Patch files keep it as `"formula"`

The waveform has no band limit: jumps and high terms cause aliasing at high notes.

### Drum machine
Kick, snare, closed and open hi-hat, all synthesized. `clock1.gate → drums1.clock`, `drums1.mix → out1.left`.
Click the grid to set hits. Each instrument also has its own output, for example to send only the snare
into a reverb. The closed hi-hat stops the open one. Load the sample **Drum groove** to hear it.
Console: `beat drums1 kick x...` (a shorter pattern repeats). Patch files keep it as
`"pattern": { "kick": "x...x...x...x...", … }`.

### Stereo
- **Out** has `left` and `right`. One cable alone, on either of them, plays on both sides. Several Out modules
  add up, so a dry sound can get its own Out beside a stereo effect
- **Pan** places a sound between the sides, a voltage at `cv` moves it: `lfo1.sine → pan1.cv`
- **Delay** `left` and `right` are a ping-pong: the echoes jump from side to side
- **Reverb** `left` and `right` are two slightly different rooms, which makes it wide
- `out` of Delay and Reverb is one signal for both sides, as before. The Mixer is mono; use two for a stereo mix
- Patches from before stereo load and sound as before: `out1.in` now means `out1.left`
- Load the sample **Wide space** to hear it, best with headphones

## Patches
- **New** starts with an empty rack; **Undo** brings the old one back
- **Samples** loads one of the built-in patches: First steps, Bass line, Arpeggio, Tremolo, Siren, Two voices,
  Acid line, Wind, Drum beat, Echo melody, Little band, Drum groove, Wide space,
  Play me, Solo lead, Key bass, Soft pad, Curve organ, Wandering notes, Mino, Chord pad, Chord organ
  (Play me to Curve organ and the two chord samples are played on the keyboard)
- The folder [samples](samples) holds more patches to open with **Load**: Blue Night, Dub Chords,
  Glass Keys, Music Box, New Waves, Ocean Waves and Slow Strings; with drums and stereo: Night Drive,
  Broken Beat, Berlin Run, Ping Pong Bells, Stereo Rain and Wide Choir (played on the keyboard)
- **Save** and **Load** write and read a patch as a JSON file
- **Editor** shows the rack as JSON, checks it while you type and applies it
- **Restore** brings back the last patch on start (kept by the browser or app on this computer)
- Before unsaved changes are replaced (sample, file, or another patch in the editor), the app asks:
  **Cancel**, **Discard** or **Save first**
- Console: `new`, `save [name]`, `load`, `sample [name]`, `edit` (`clear` only empties the console)

```json
{ "sonority": 1, "name": "Beep",
  "modules": [ { "id": "vco1", "type": "vco", "knobs": { "freq": 440 } }, { "id": "out1", "type": "out" } ],
  "cables": [ ["vco1.sine", "out1.left"] ] }
```

## Glossary
| Term | Meaning |
|---|---|
| VCO | Voltage Controlled Oscillator: the sound source. A voltage at `pitch` changes its frequency. |
| Quantizer | Pulls a voltage to the notes of a scale, so that any signal plays in key. |
| Curve | A function from Curves, used as waveform or envelope. |
| VCA | Voltage Controlled Amplifier: makes a signal louder or quieter, controlled by a voltage at `cv`. |
| Scope | Oscilloscope module: draws the signal at `in`. `time` sets how much time one screen shows. |
| Out | Output module: the way to the speakers. Takes a signal at `left` and `right`, sets the volume and limits it to ±5 V. |
| LFO | Low Frequency Oscillator: a very slow oscillator that modulates other modules, e.g. for tremolo. |
| VCF | Voltage Controlled Filter: takes frequencies away. `low` keeps those below the cutoff, `high` those above, `band` those around it. |
| Resonance | Emphasis of the frequencies at the cutoff, the knob `res`. |
| Noise | All frequencies at once, at random: `white` is bright, `pink` is softer. Used for drums and wind. |
| Mixer | Adds several signals, each with its own level. |
| Delay | Repeats a signal after a time: single echoes. |
| Pan | Panorama: the place of a sound between left and right. |
| Ping-pong | Echoes that jump from one side to the other. |
| Polyphony | Several notes at once, each played by its own voice. |
| Voice stealing | A new note takes over a busy voice when none is free. |
| Reverb | The many dense reflections of a room, which fade out together. |
| Clock | Gives the beat: one pulse per sixteenth note at the chosen tempo (BPM, beats per minute). |
| Sequencer | Plays a pattern of notes, one step per clock pulse, as `pitch` and `gate`. |
| CV | Control Voltage: a signal that controls a module instead of being heard. |
| Gate | A signal that is either on or off, e.g. "a key is held". |
| ADSR | Attack, Decay, Sustain, Release: the four stages of an envelope, the loudness curve of a note. |
| 1 V/octave | Pitch convention: one volt more doubles the frequency. |
| PolyBLEP | Polynomial Band-Limited Step: smooths the jumps of saw and square to reduce aliasing. |
| Aliasing | Unwanted tones caused by frequencies above half the sample rate folding back. |

## Under the hood
For those who want to build or change it.

### Build
```
npm install
npm test        # core tests
npm run check   # type check
npm run build   # dist/Sonority.html
npm run gifs    # record the pictures again, into images/ (needs Python with playwright and pillow)
npm run sounds  # render the sound clips again, into recordings/ (needs ffmpeg)
```

### Architecture
```
src/core      modules, patch graph, DSP, patch files (no DOM, no Web Audio, tested with node:test)
src/worklets  AudioWorklet: runs the whole patch graph in one processor
src/ui        rack, panels, cables, console
dist/Sonority.html   single file built with esbuild
samples/      patch files to load
images/       icon and pictures for README and wiki
recordings/   sound clips
tools/        scripts for pictures and sound clips
```
TypeScript throughout. The UI sends changes (add module, patch, set value) to the worklet as
messages; the worklet sends scope and meter data back. No allocations in the per-sample loop.

### Signal model
- One signal type: audio, CV and gate are all numbers per sample, so anything can be patched anywhere
- Internal scale in volts, like Eurorack: audio about ±5 V, gate 0/5 V, pitch 1 V/octave
- An input takes one cable, an output can feed many
- Feedback loops are allowed and delayed by exactly one sample

### Cables
Cables are splines, taken over from [Splines2](https://github.com/bart4223/Splines2). Each one is a
single cubic Bézier from jack to jack; both handles point down, so longer cables sag more:

```ts
const sag = 40 + 0.25 * Math.hypot(b.x - a.x, b.y - a.y);
g.moveTo(a.x, a.y);
g.bezierCurveTo(a.x, a.y + sag, b.x, b.y + sag, b.x, b.y);
```

- Picking: the cable with the smallest distance to the pointer is the one to replug or remove
- Plugging: the sag swings briefly and settles with an easing curve
- Signal flow: a dot moves along the cable at constant speed (arc length), like the ship in Splines2
- The geometry lives in `src/core` and is tested without DOM

## Goals
- Be an instrument to play
- Build sound synthesis from small modules that can be understood and tested on their own
- Make patching visible (cables) and scriptable (console)
- Look and feel like Grids, Clocks and Curves

### Not (yet) goals
- Emulating real hardware modules or analog circuits
- Plugin formats (AU/VST), DAW integration
