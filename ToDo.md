# Sonority – ToDo (Bart4223) · Phases 0–13 done, 14–16 open

Status: [x] done · [ ] open. Each phase is tested before the next one starts.

## Phase 0 – Preparation  (done)
- [x] Goal and scope
- [x] Signal model and architecture draft
- [x] Phase plan

## Phase 1 – First sound (spike)  (done)
Question: does an AudioWorklet run in the artifact and in the Mac app?
- [x] Start/stop button, sine tone, frequency and volume, level meter
- [x] Worklet code embedded in the single HTML file
- [x] Test in browser, artifact and Mac app: clean tone, worklet loads via blob URL
- Done when: a clean tone plays in all three. If not: decide on another audio route first.

## Phase 2 – Core  (done)
Question: does the module model hold up?
- [x] Remove the loading fallbacks (data URL, `worklet.js`), blob URL is enough (data URL kept for the locally opened file)
- [x] Module definition (inputs, outputs, parameters, process)
- [x] Patch graph with processing order and one-sample feedback
- [x] VCO (sine, saw, square with PolyBLEP), VCA, Output
- [x] Tests, including offline rendering of a patch
- [x] Fixed demo patch in the UI: wave selector, tremolo by a second VCO, list of cables

## Phase 3 – Rack and cables  (done)
Question: does patching feel good?
- [x] Panels in rack rows, knobs, jacks
- [x] Drag cables, remove cables
- [x] Cables drawn as splines: one cubic Bézier per cable, both handles pointing down for the sag
- [x] Click a cable (smallest distance to the curve) to replug or remove it
- [x] Cables swing briefly after plugging and settle with an easing curve
- [x] A dot travels along the cable to show the signal flow (for example in time with clock or gate)
- [x] Scope module
- [x] Dark mode following the system, "Modern look" checkbox
- [x] Add and remove modules
- [x] Free positioning of the panels, Arrange button (order follows the signal flow)

## Phase 4 – Make it move  (done)
Question: can it play a sequence on its own?
- [x] Clock module (idea: borrowed from Clocks)
- [x] Step sequencer (idea: a pixel grid borrowed from Grids)
- [x] ADSR envelope
- [x] Zoom the rack to fill the window ("Fill window")

## Phase 5 – Console  (done)
- [x] Command table as single source (console, help, autocomplete, suggestion)
- [x] Dark mode by hand: `application.dark` and a "Dark" checkbox

## Phase 6 – Patch files and samples  (done)
- [x] Save/load patches as JSON, restore on start
- [x] Several sample patches
- [x] Patch editor with help and live validation
- [x] Question before unsaved changes are replaced

## Phase 7 – More modules and samples  (done)
- [x] VCF (low, band and high pass), LFO, noise, mixer
- [x] Delay and reverb
- [x] Samples: acid line, wind, drum beat, echo melody, little band

## Phase 8 – Play it  (done)
- [x] Keyboard module, played with mouse and computer keyboard
- [x] MIDI input (dist/Sonority.html in Chrome; probably blocked in the artifact)
- [x] Recording to WAV (in the artifact inside a ZIP)
- [x] Keyboard samples: solo lead, key bass, soft pad

## Phase 9 – Quantizer and curve (done)
- [x] Quantizer: snaps a voltage to the notes of a scale
- [x] Curve from Curves, usable as waveform or envelope

## Phase 10 – Polyphony (done)
- [x] Play chords: several voices from the keyboard and MIDI, one patch for all of them
- [x] Voice stealing when all voices are busy
- [x] Chord samples

## Phase 11 – Wiki  (done)
- [x] One short GIF per phase, GitHub wiki
- [x] Sound clips for the phases you can hear
- [x] `tools/make_gifs.py` and `tools/make_sounds.ts` kept in the project

## Extras after Phase 11
- [x] Recording as MP3
- [x] Undo and redo
- [x] New: empty rack
- [x] Help for the modules

## Phase 12 – Drum machine  (done)
Question: is a beat quicker to build than with noise and envelopes?
- [x] Module "Drums": kick, snare, closed and open hi-hat, synthesized (no samples)
- [x] Pattern grid, 4 rows and 16 steps
- [x] Input `clock`, output `mix` and one output per instrument
- [x] Knobs: level per instrument, pitch and decay of the kick
- [x] Pattern readable in the patch file (`x...x...`), undo and module help
- [x] New sample with drums

## Phase 13 – Stereo  (done)
Question: does the sound get wider without making patching harder?
- [x] Out with a left and a right input; one cable alone plays on both sides, so old patches sound as before
- [x] Pan module, position also set by a voltage
- [x] Stereo for delay (ping-pong) and reverb
- [x] Recording to WAV and MP3 in stereo
- [x] Module help and a new sample

## Phase 14 – More groove  (planned)
Question: does the beat sound less like a machine?
- [ ] Drums: clap and tom, each with its own row, level and output
- [ ] Clock: swing knob, every second sixteenth comes later
- [ ] Old patches keep their sound (new rows empty, swing at 0)
- [ ] Module help and a sample

## Phase 15 – Stereo mixer  (planned)
Question: can a whole stereo mix be made in one module?
- [ ] Module "Stereo mixer": per channel a level and a place (pan), outputs left and right
- [ ] A channel takes a stereo pair as well as a single cable
- [ ] The mono mixer stays as it is
- [ ] Module help and a sample

## Phase 16 – Patterns and song  (planned)
Question: does a loop become a piece of music?
- [ ] Several patterns (A to D) in sequencer and drums, copy one to another
- [ ] Switch patterns while playing, at the start of the next bar
- [ ] Song: the order of the patterns, for example AABA
- [ ] Patterns and song in the patch file, with undo and console command
- [ ] Module help and a sample that plays a whole song

## Loose ends
- [ ] Wiki "Play it": recording to WAV and MP3
- [ ] LICENSE file (decide whether others may use the code; MIT would be usual, lamejs stays LGPL)
- [ ] Try MIDI with a real keyboard

## Direction
Sonority is meant as an instrument to play. The lab was the starting point.
