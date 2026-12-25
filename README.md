# Sonority

A modular synthesizer in the style of a Eurorack, built as a single-page app by Bart4223.
Every module is a panel with knobs and jacks. Cables and console commands connect them.

This project is **exploratory**. The plan is a direction, not a contract: each phase answers
a question, and the answer may change what comes next.

## Goals
- Build sound synthesis from small modules that can be understood and tested on their own
- Make patching visible (cables) and scriptable (console)
- Look and feel like Grids, Clocks and Curves

## Not (yet) goals
- Emulating real hardware modules or analog circuits
- Plugin formats (AU/VST), DAW integration
- Polyphony

## Signal model
- One signal type: audio, CV and gate are all numbers per sample, so anything can be patched anywhere
- Internal scale in volts, like Eurorack: audio about ±5 V, gate 0/5 V, pitch 1 V/octave
- An input takes one cable, an output can feed many
- Feedback loops are allowed and delayed by exactly one sample

## Architecture
```
src/core      modules, patch graph, DSP, patch files (no DOM, no Web Audio, tested with node:test)
src/worklet   AudioWorklet: runs the whole patch graph in one processor
src/ui        rack, panels, cables, console
dist/Sonority.html   single file built with esbuild
```
TypeScript throughout. The UI sends changes (add module, patch, set value) to the worklet as
messages; the worklet sends scope and meter data back. No allocations in the per-sample loop.

## Console (draft)
```
add vco
add out
patch vco1.saw out1.in
set vco1.freq 220
```
The same commands describe what the buttons and cables do.
