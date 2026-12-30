import { Patch, type Command } from "../core/patch.ts";
import type { FromWorklet } from "../core/messages.ts";
import { createEngine, type Engine } from "./engine.ts";
import { drawIcon } from "./icon.ts";
import { cableLayer } from "./cables.ts";
import { consoleView } from "./console.ts";
import { patchEditor } from "./editor.ts";
import { saveMp3, saveRecording, saveText } from "./files.ts";
import { piano } from "./piano.ts";
import { curveView } from "./curveview.ts";
import { FACTORS } from "../core/curve.ts";
import { createPlayer, KEY_NOTES, midiNote, OCTAVE_KEYS } from "../core/player.ts";
import { encodeWav } from "../core/wav.ts";
import { encodeMp3 } from "../core/mp3.ts";
import { checkPatch, stringify, toCommands, toFile, type PatchFile } from "../core/patchfile.ts";
import { samples } from "../core/samples.ts";
import { changes, History } from "../core/history.ts";
import { moduleHelp } from "../core/modulehelp.ts";
import type { DarkMode } from "../core/console.ts";
import { knob } from "./knob.ts";
import { panelLayout } from "./panels.ts";
import { clockFace, drumGrid, stepGrid } from "./widgets.ts";

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const button = byId<HTMLButtonElement>("power");
const modern = byId<HTMLInputElement>("modern");
const rack = byId("rack");
const shell = byId("console");
/** Height used under the rack: page margin and whatever is open there. */
const editorShell = byId("editor");
const below = () => [editorShell, shell].reduce((sum, e) => sum + (e.hidden ? 0 : e.offsetHeight + 10), 20);
const layout = panelLayout(byId("frame"), rack, () => patch.cables(), below);

/** Mirror of the patch in the worklet, for display and to fill a new engine. */
const patch = new Patch(48000);
let engine: Engine | null = null;
let playing = false;
let busy = false;
let levels: Record<string, number> = {};
const screens = new Map<string, { canvas: HTMLCanvasElement; frame: Float32Array | null }>();
const meters = new Map<string, HTMLMeterElement[]>();
/** Clock hands and sequencer cursors, by module name. */
const followers = new Map<string, (position: number) => void>();

function run(command: Command): void {
  patch.apply(command);
  engine?.send(command);
  if (command.op !== "note") showVoices();
}

const status = (text: string) => (byId("status").textContent = text);

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function jacks(id: string, names: string[], kind: "in" | "out"): HTMLElement {
  const row = element("div", `jacks ${kind}`);
  for (const name of names) {
    const jack = element("button", "jack");
    jack.type = "button";
    jack.dataset.jack = `${id}.${name}`;
    jack.dataset.kind = kind;
    jack.setAttribute("aria-label", `${id} ${kind === "in" ? "input" : "output"} ${name}`);
    const label = element("span", "port", name);
    label.append(jack);
    row.append(label);
  }
  return row;
}

/** Redraws the curves, their colours come from the page. */
let curves: (() => void)[] = [];

/** "×4" behind the name of every module that exists once per voice. */
function showVoices(): void {
  for (const { id, voices } of patch.modules()) {
    const badge = rack.querySelector(`[data-module="${id}"] .voices`);
    if (badge) badge.textContent = voices > 1 ? `×${voices}` : "";
  }
}

const helpBox = byId("modhelp");
/** Beside the panel, inside the window. */
function showHelp(type: string, panel: HTMLElement): void {
  const help = moduleHelp[type];
  const list = (heading: string, entries: Record<string, string>) => {
    if (!Object.keys(entries).length) return [];
    const terms = element("dl");
    for (const [name, text] of Object.entries(entries)) terms.append(element("dt", "", name), element("dd", "", text));
    return [element("h4", "", heading), terms];
  };
  const example = help.example.map(([from, to]) => element("p", "", `${from} → ${to}`));
  helpBox.replaceChildren(
    element("h3", "", help.title),
    element("p", "", help.about),
    ...list("Inputs", help.inputs),
    ...list("Outputs", help.outputs),
    ...list("Knobs", help.knobs),
    ...(help.more ? [element("h4", "", "Tip"), element("p", "", help.more)] : []),
    element("h4", "", "Example"),
    ...example,
  );
  helpBox.showPopover();
  const at = panel.getBoundingClientRect();
  const beside = at.right + 8 + helpBox.offsetWidth <= innerWidth ? at.right + 8 : at.left - 8 - helpBox.offsetWidth;
  helpBox.style.left = `${Math.max(8, Math.min(beside, innerWidth - helpBox.offsetWidth - 8))}px`;
  helpBox.style.top = `${Math.max(8, Math.min(at.top, innerHeight - helpBox.offsetHeight - 8))}px`;
}

function buildRack(): void {
  const panels: HTMLElement[] = [];
  for (const { id, type, values, data, text } of patch.modules()) {
    const panel = element("section", `panel ${type.type}`);
    panel.dataset.module = id;
    const title = element("h2", "", id);
    title.append(element("span", "voices"));
    layout.movable(panel, title);
    const close = element("button", "close", "×");
    close.type = "button";
    close.title = `Remove ${id}`;
    close.setAttribute("aria-label", `Remove ${id}`);
    close.addEventListener("click", () => removeModule(id));
    const about = element("button", "close about", "?");
    about.type = "button";
    about.title = `About ${type.type}`;
    about.setAttribute("aria-label", `Help for ${id}`);
    about.addEventListener("click", () => showHelp(type.type, panel));
    title.append(about, close);
    panel.append(title);
    if (type.type === "scope") {
      const canvas = element("canvas");
      canvas.width = 660;
      canvas.height = 330;
      screens.set(id, { canvas, frame: null });
      panel.append(canvas);
    }
    if (type.type === "clock") {
      const face = clockFace();
      followers.set(id, face.show);
      panel.append(face.node);
    }
    if (type.type === "seq") {
      const grid = stepGrid(data, (step, value) => run({ op: "step", id, step, value }));
      followers.set(id, grid.show);
      panel.append(grid.node);
    }
    if (type.type === "drums") {
      const grid = drumGrid(type.data!.tracks!, data, (step, value) => run({ op: "step", id, step, value }));
      followers.set(id, grid.show);
      panel.append(grid.node);
    }
    if (type.type === "keys") {
      panel.append(piano({ press, release: player.release }, keyLabel));
      panel.append(element("p", "hint", `${keyLabel("KeyZ")} / ${keyLabel("KeyX")}: octave down / up`));
    }
    let redraw = () => {};
    if (type.type === "curve") {
      const factors = () => patch.modules().find((m) => m.id === id)!.values.slice(-FACTORS.length);
      const view = curveView(text!, factors, (pick) => {
        run({ op: "formula", id, text: pick.formula });
        if (!pick.factors) return;
        pick.factors.forEach((value, i) => run({ op: "set", target: `${id}.${FACTORS[i]}`, value }));
        rebuildRack(); // the knobs and the field show the new curve
      }, status);
      redraw = view.draw;
      curves.push(view.draw);
      panel.append(view.node);
    }
    const knobs = element("div", "knobs");
    type.params.forEach((spec, i) => {
      if (spec.hidden) return;
      knobs.append(knob(spec, values[i], (value) => {
        run({ op: "set", target: `${id}.${spec.name}`, value });
        redraw();
      }));
    });
    panel.append(knobs);
    if (type.type === "out") {
      const pair = ["left", "right"].map((side) => {
        const meter = element("meter");
        meter.max = 5;
        meter.setAttribute("aria-label", `level ${side}`);
        return meter;
      });
      meters.set(id, pair);
      panel.append(...pair);
    }
    panel.append(jacks(id, type.inputs, "in"));
    if (type.outputs.length && type.type !== "out") panel.append(jacks(id, type.outputs, "out"));
    // the curve needs its height for the curve: inputs and outputs share one row
    if (type.type === "curve") {
      const ports = element("div", "ports");
      ports.append(...panel.querySelectorAll(":scope > .jacks"));
      panel.append(ports);
    }
    panels.push(panel);
  }
  rack.prepend(...panels); // before the cables, so that they stay on top
  layout.place();
  showKeys();
  showVoices();
  curves.forEach((draw) => draw());
}

function rebuildRack(): void {
  rack.querySelectorAll(".panel").forEach((panel) => panel.remove());
  screens.clear();
  meters.clear();
  followers.clear();
  curves = [];
  buildRack();
}

function addModule(type: string, id = patch.freeId(type)): void {
  run({ op: "add", type, id });
  if (type === "out") run({ op: "set", target: `${id}.on`, value: playing ? 1 : 0 });
  rebuildRack();
  status(`Added ${id}`);
}

/** Its cables go with it. */
function removeModule(id: string): void {
  run({ op: "remove", id });
  layout.forget(id);
  rebuildRack();
  status(`Removed ${id}`);
}

function receive(message: FromWorklet): void {
  if (message.type === "error") return void status(message.message);
  if (message.type === "audio") return void tape?.push(message.samples);
  if (message.type === "recorded") return void taped?.();
  levels = message.levels;
  for (const [id, frame] of Object.entries(message.scopes)) {
    const screen = screens.get(id);
    if (screen) screen.frame = frame;
  }
  for (const [id, position] of Object.entries(message.positions)) followers.get(id)?.(position);
  for (const [id, [left, right]] of meters) {
    left.value = levels[`${id}.speaker`] ?? 0;
    right.value = levels[`${id}.speakerR`] ?? 0;
  }
}

function drawScope({ canvas, frame }: { canvas: HTMLCanvasElement; frame: Float32Array | null }): void {
  const g = canvas.getContext("2d")!;
  const style = getComputedStyle(canvas);
  const { width, height } = canvas;
  g.clearRect(0, 0, width, height);
  g.lineWidth = 1.5;
  g.strokeStyle = style.getPropertyValue("--grid");
  g.beginPath();
  for (let x = 1; x < 8; x++) g.rect((x * width) / 8, 0, 0, height);
  for (const volts of [-5, 0, 5]) g.rect(0, height / 2 - (volts * height) / 12, width, 0);
  g.stroke();
  if (!frame) return;
  g.lineWidth = 4.5;
  g.strokeStyle = style.getPropertyValue("--trace");
  g.beginPath();
  frame.forEach((v, i) => g.lineTo((i / (frame.length - 1)) * width, height / 2 - (v * height) / 12));
  g.stroke();
}

/** Starts or stops the sound, creating the engine on the first start. */
async function play(on: boolean): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    if (!on && !engine) return;
    if (!on && tape) await stopRecording();
    engine ??= await createEngine(patch, receive);
    await engine.context.resume();
    playing = on;
    for (const { id, type } of patch.modules()) {
      if (type.type === "out") run({ op: "set", target: `${id}.on`, value: playing ? 1 : 0 });
    }
    button.textContent = playing ? "Stop" : "Start";
    button.setAttribute("aria-pressed", String(playing));
    status(playing ? "Playing" : "Stopped");
  } catch (error) {
    status(error instanceof Error ? error.message : String(error));
    throw error;
  } finally {
    busy = false;
  }
}
button.addEventListener("click", () => void play(!playing).catch(() => {}));

// Playing: mouse, computer keyboard and MIDI all go through the player.
const keyboards = () => patch.modules().filter((m) => m.type.type === "keys");
function showKeys(): void {
  rack.querySelectorAll<HTMLElement>(".piano button").forEach((key) => key.classList.toggle("down", player.held(Number(key.dataset.note))));
}
function sendNote(note: number, on: boolean): void {
  for (const { id } of keyboards()) run({ op: "note", id, note, on });
}
const player = createPlayer((note, on) => {
  sendNote(note, on);
  showKeys();
});
/** A key also starts the sound; what is still held then gets played. */
function press(source: string, note: number): void {
  player.press(source, note);
  if (!playing && keyboards().length) void play(true).then(() => player.notes().forEach((n) => sendNote(n, true)), () => {});
}

const german = navigator.language.startsWith("de");
const labels = new Map<string, string>(german ? [["KeyY", "Z"], ["KeyZ", "Y"], ["Semicolon", "Ö"]] : [["Semicolon", ";"]]);
const keyLabel = (code: string) => labels.get(code) ?? code.replace("Key", "");
type Layout = { getLayoutMap?: () => Promise<ReadonlyMap<string, string>> };
(navigator as { keyboard?: Layout }).keyboard?.getLayoutMap?.().then((map) => {
  for (const code of [...KEY_NOTES.keys(), ...OCTAVE_KEYS.keys()]) {
    const key = map.get(code);
    if (key) labels.set(code, key.toUpperCase());
  }
  rebuildRack();
}).catch(() => {}); // not available in every view, the labels above stay

const typing = (target: EventTarget | null) => target instanceof Element && target.matches("textarea, select, input[type=text], input:not([type])");
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || question.open || !keyboards().length) return;
  const note = KEY_NOTES.get(e.code);
  const shift = OCTAVE_KEYS.get(e.code);
  if (note === undefined && shift === undefined) return;
  e.preventDefault();
  if (e.repeat) return;
  if (note !== undefined) return press(`key:${e.code}`, note);
  for (const { id, values } of keyboards()) run({ op: "set", target: `${id}.octave`, value: values[0] + shift! });
  rebuildRack(); // the knob shows the new octave
});
addEventListener("keyup", (e) => player.release(`key:${e.code}`));
addEventListener("blur", () => player.releaseAll()); // the key up would never arrive

type MidiInput = { onmidimessage: ((e: { data: Uint8Array }) => void) | null; name?: string; state?: string };
type MidiAccess = { inputs: { forEach(f: (input: MidiInput) => void): void }; onstatechange: (() => void) | null };
async function connectMidi(): Promise<string> {
  const request = (navigator as { requestMIDIAccess?: () => Promise<MidiAccess> }).requestMIDIAccess;
  const tell = (text: string) => (status(text), text);
  if (!request) return tell("This browser has no MIDI. Open dist/Sonority.html in Chrome.");
  let access: MidiAccess;
  try {
    access = await request.call(navigator);
  } catch {
    return tell("MIDI is not allowed here. Open dist/Sonority.html in Chrome.");
  }
  const listen = () => {
    const names: string[] = [];
    access.inputs.forEach((input) => {
      if (input.state === "disconnected") return;
      names.push(input.name ?? "keyboard");
      input.onmidimessage = ({ data }) => {
        const message = midiNote(data);
        if (!message) return;
        if (message.on) press(`midi:${message.note}`, message.note);
        else player.release(`midi:${message.note}`);
      };
    });
    const hint = keyboards().length ? "" : ". Add a Keyboard module to hear it";
    return tell(names.length ? `MIDI: ${names.join(", ")}${hint}` : "MIDI: no keyboard found yet");
  };
  access.onstatechange = () => {
    player.releaseAll("midi:");
    listen();
  };
  return listen();
}
byId("midi").addEventListener("click", () => void connectMidi());

// Recording: the worklet sends what it plays, the page makes the file.
const MINUTES = 10;
const recordButton = byId<HTMLButtonElement>("record");
const keepButton = byId<HTMLButtonElement>("keep");
let tape: Float32Array[] | null = null;
let taped: (() => void) | null = null;
let limit = 0;
/** The last recording, kept until it is saved. */
let take: { name: string; pieces: Float32Array[]; rate: number } | null = null;
let saving = false;

// The format is read when a recording is saved, so it can still be changed afterwards.
const format = byId<HTMLSelectElement>("record-format");
try {
  if (localStorage.getItem("sonority.format") === "mp3") format.value = "mp3";
} catch {}
function setFormat(value: "wav" | "mp3"): string {
  format.value = value;
  try {
    localStorage.setItem("sonority.format", value);
  } catch {}
  return `Recordings are saved as ${value.toUpperCase()}`;
}
format.addEventListener("change", () => {
  format.blur();
  setFormat(format.value as "wav" | "mp3");
});

const fileName = () => patchName.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "patch";

function showRecording(on: boolean): void {
  recordButton.textContent = on ? "Stop recording" : "Record";
  recordButton.setAttribute("aria-pressed", String(on));
}

async function startRecording(): Promise<string> {
  if (tape) return "Recording";
  if (!playing) await play(true);
  if (!engine || !playing) return "Not recording";
  tape = [];
  engine.send({ op: "record", on: true });
  limit = window.setTimeout(() => void stopRecording(), MINUTES * 60_000);
  showRecording(true);
  status(`Recording (at most ${MINUTES} minutes)`);
  return "Recording";
}

async function saveTake(): Promise<string> {
  if (!take) return "Nothing recorded";
  if (saving) return "Saving";
  saving = true;
  const { name, pieces, rate } = take;
  let result: string;
  try {
    if (format.value === "mp3") {
      status("Making the MP3…");
      result = await saveMp3(name, await encodeMp3(pieces, rate, () => new Promise((done) => setTimeout(done)), 2));
    } else result = await saveRecording(name, encodeWav(pieces, rate, 2));
  } catch (error) {
    result = (error as Error).message;
  }
  saving = false;
  keepButton.hidden = result.startsWith("Saved");
  status(result);
  return result;
}

async function stopRecording(): Promise<string> {
  if (!tape || taped || !engine) return "Not recording";
  clearTimeout(limit);
  await new Promise<void>((done) => {
    taped = done;
    engine!.send({ op: "record", on: false });
  });
  const pieces = tape;
  tape = taped = null;
  showRecording(false);
  if (!pieces.length) return "Nothing recorded";
  take = { name: fileName(), pieces, rate: engine.context.sampleRate };
  // not awaited: the question to save must not hold up Stop
  void saveTake();
  return "Recording finished";
}

function record(on = !tape): Promise<string> {
  return on ? startRecording() : stopRecording();
}
recordButton.addEventListener("click", () => void record().catch((error) => status(String(error.message))));
keepButton.addEventListener("click", () => void saveTake());

/** Name of the loaded patch, used for files. */
let patchName = samples[0].file.name;
toCommands(samples[0].file).forEach(run); // the rack of the very first start
buildRack();
layout.arrange();
byId("arrange").addEventListener("click", () => layout.arrange());
document.querySelectorAll<HTMLButtonElement>("[data-add]").forEach((add) => {
  add.addEventListener("click", () => addModule(add.dataset.add!));
});

const layer = cableLayer(rack, {
  cables: () => patch.cables(),
  levels: () => levels,
  connect: (from, to) => run({ op: "patch", from, to }),
  disconnect: (to) => run({ op: "unpatch", to }),
});
requestAnimationFrame(function tick(now) {
  layer.draw(now, engine !== null);
  screens.forEach(drawScope);
  requestAnimationFrame(tick);
});

// "Modern look" is a convenience of this browser only
try {
  modern.checked = localStorage.getItem("sonority.modern") === "1";
} catch {}
const look = () => document.body.classList.toggle("modern", modern.checked);
look();
modern.addEventListener("change", () => {
  look();
  try {
    localStorage.setItem("sonority.modern", modern.checked ? "1" : "0");
  } catch {}
});

const icon = drawIcon();
// the same picture for the browser tab
document.head.append(Object.assign(document.createElement("link"), { rel: "icon", href: icon }));

// Desktop app: set its icon; elsewhere offer to install, only where the capability exists.
type Desktop = {
  app?: { dock: { setIcon(png: string): Promise<unknown> } };
  install?: { state(): Promise<string>; request(): Promise<unknown> };
};
const claude = (window as { claude?: { use?: (name: string) => Promise<Desktop | null> } }).claude;
// Outside the artifact (file opened directly, previews) window.claude can be missing or lack use().
if (typeof claude?.use === "function") claude.use("desktop").then(async (desktop) => {
  desktop?.app?.dock.setIcon(icon).catch(console.error);
  if ((await desktop?.install?.state()) !== "available") return;
  const install = byId<HTMLButtonElement>("install");
  install.hidden = false;
  install.addEventListener("click", () => void desktop!.install!.request());
}).catch(() => {});

const fill = byId<HTMLInputElement>("fill");
try {
  fill.checked = localStorage.getItem("sonority.fill") !== "0";
} catch {}
layout.setFill(fill.checked);
fill.addEventListener("change", () => {
  layout.setFill(fill.checked);
  try {
    localStorage.setItem("sonority.fill", fill.checked ? "1" : "0");
  } catch {}
});

const spacing = byId<HTMLSelectElement>("spacing");
try {
  if (localStorage.getItem("sonority.spacing") === "even") spacing.value = "even";
} catch {}
if (layout.setEven(spacing.value === "even")) layout.arrange();
spacing.addEventListener("change", () => {
  spacing.blur();
  layout.setEven(spacing.value === "even");
  layout.arrange();
  try {
    localStorage.setItem("sonority.spacing", spacing.value);
  } catch {}
});

const terminal = consoleView(shell, {
  patch,
  run(command) {
    run(command);
    rebuildRack(); // knobs, grid and cables show the new state
  },
  add: (type, id) => addModule(type, id),
  remove: removeModule,
  play,
  dark: (mode) => setDark(mode),
  record,
  format: setFormat,
  fresh: newPatch,
  undo: () => step("undo"),
  redo: () => step("redo"),
  midi: connectMidi,
  save,
  load: () => picker.click(),
  sample: loadSample,
  edit: () => showEditor(true),
  arrange(mode) {
    if (mode) {
      spacing.value = mode;
      spacing.dispatchEvent(new Event("change"));
    } else layout.arrange();
  },
});
const toggle = byId<HTMLButtonElement>("console-toggle");
function showConsole(on: boolean): void {
  shell.hidden = !on;
  toggle.setAttribute("aria-pressed", String(on));
  layout.setFill(fill.checked); // the rack gets the room that is left
  if (on) terminal.focus();
}
toggle.addEventListener("click", () => showConsole(shell.hidden === true));
addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    showConsole(shell.hidden === true);
  } else if (e.key === "Escape" && !shell.hidden && shell.contains(e.target as Node)) showConsole(false);
});

// Dark mode follows the system until it is set by hand.
const dark = byId<HTMLInputElement>("dark");
const system = matchMedia("(prefers-color-scheme: dark)");
let darkMode: DarkMode = "auto";
try {
  const kept = localStorage.getItem("sonority.dark");
  if (kept === "on" || kept === "off") darkMode = kept;
} catch {}
function shade(): void {
  dark.checked = darkMode === "on" || (darkMode === "auto" && system.matches);
  document.documentElement.classList.toggle("dark", dark.checked);
  curves.forEach((draw) => draw());
}
function setDark(mode: DarkMode = dark.checked ? "off" : "on"): string {
  darkMode = mode;
  shade();
  try {
    localStorage.setItem("sonority.dark", mode);
  } catch {}
  return mode;
}
system.addEventListener("change", shade);
dark.addEventListener("change", () => setDark(dark.checked ? "on" : "off"));
shade();

// Patches: files, samples, editor and the last session.
const STORED = "sonority.patch";
const SAVED = "sonority.saved";

function current(): PatchFile {
  return toFile(patch, patchName, layout.placed());
}

/** Replaces the whole rack with a checked patch. */
function load(file: PatchFile): void {
  for (const { id } of patch.modules()) {
    run({ op: "remove", id });
  }
  toCommands(file).forEach(run);
  for (const { id, type } of patch.modules()) {
    if (type.type === "out") run({ op: "set", target: `${id}.on`, value: playing ? 1 : 0 });
  }
  patchName = file.name;
  layout.restore(new Map(file.modules.flatMap((m) => (m.at ? [[m.id, { x: m.at[0], y: m.at[1] }] as const] : []))));
  rebuildRack();
  layout.setFill(fill.checked); // zoom for the new set of modules
  saved = stringify(current());
  status(`Loaded "${file.name}"`);
}

/** The rack as last saved or loaded, to know whether something would get lost. */
let saved = stringify(current());

const question = byId<HTMLDialogElement>("unsaved");
/** True if the rack may be replaced: nothing is unsaved, or the user says so. */
async function mayReplace(): Promise<boolean> {
  if (stringify(current()) === saved) return true;
  if (question.open) return false;
  question.returnValue = ""; // stays empty on Escape
  question.showModal();
  await new Promise((closed) => question.addEventListener("close", closed, { once: true }));
  if (question.returnValue !== "save") return question.returnValue === "discard";
  try {
    return (await save()).startsWith("Saved");
  } catch (error) {
    status((error as Error).message);
    return false;
  }
}

async function replace(file: PatchFile): Promise<boolean> {
  if (!(await mayReplace())) return false;
  load(file);
  return true;
}

// a function declaration, the console above already refers to it
function loadSample(id: string): Promise<boolean> {
  return replace(samples.find((s) => s.id === id)!.file);
}

// also a function declaration, for the console
async function newPatch(): Promise<boolean> {
  const done = await replace({ sonority: 1, name: "New patch", modules: [], cables: [] });
  if (done) {
    player.releaseAll();
    status("Empty rack");
  }
  return done;
}
byId("new").addEventListener("click", () => void newPatch());

async function save(name?: string): Promise<string> {
  if (name) patchName = name;
  const filename = `${fileName()}.json`;
  const text = stringify(current());
  const result = await saveText(filename, text);
  if (result.startsWith("Saved")) saved = text;
  status(result);
  return result;
}

const picker = byId<HTMLInputElement>("file"); // no filter: the Mac dialog would grey files out
picker.addEventListener("change", async () => {
  const chosen = picker.files?.[0];
  picker.value = "";
  if (!chosen) return;
  const text = await chosen.text();
  const { file, errors } = checkPatch(text);
  if (file) await replace(file);
  else status(`${chosen.name}: ${errors[0]}`);
});
byId("load").addEventListener("click", () => picker.click());
byId("save").addEventListener("click", () => void save().catch((error) => status(String(error.message))));

const choose = byId<HTMLSelectElement>("sample");
for (const { id, file } of samples) choose.append(new Option(file.name, id));
choose.addEventListener("change", () => {
  if (choose.value) void loadSample(choose.value);
  choose.value = "";
  choose.blur(); // letters belong to the keyboard module again
});

const editor = patchEditor({
  source: () => stringify(current()),
  // editing the rack's own text loses nothing, another patch or an outdated text may
  async apply(file, stale) {
    if ((stale || file.name !== patchName) && !(await mayReplace())) return false;
    const before = saved;
    load(file);
    saved = before; // what comes from the editor is not saved anywhere yet
    return true;
  },
});
const editorToggle = byId<HTMLButtonElement>("editor-toggle");
function showEditor(on: boolean): void {
  editorShell.hidden = !on;
  editorToggle.setAttribute("aria-pressed", String(on));
  if (on) editor.open();
  layout.setFill(fill.checked);
}
editorToggle.addEventListener("click", () => showEditor(editorShell.hidden === true));
byId("editor-close").addEventListener("click", () => showEditor(false));

const restore = byId<HTMLInputElement>("restore");
let stored = "";
try {
  restore.checked = localStorage.getItem("sonority.restore") !== "0";
  if (restore.checked) {
    const baseline = localStorage.getItem(SAVED);
    const { file } = checkPatch(localStorage.getItem(STORED) ?? "");
    if (file) {
      load(file);
      saved = baseline ?? saved; // unsaved changes stay unsaved
    }
  }
} catch {}
restore.addEventListener("change", () => {
  try {
    localStorage.setItem("sonority.restore", restore.checked ? "1" : "0");
  } catch {}
});
// Undo and redo: every change of the rack, also loading another patch.
const history = new History(stringify(current()));
const undoButton = byId<HTMLButtonElement>("undo");
const redoButton = byId<HTMLButtonElement>("redo");

/** While the mouse or a finger is down, a knob or a module is still on its way. */
let held = false;
addEventListener("pointerdown", () => (held = true), true);
addEventListener("pointerup", () => (held = false), true);
addEventListener("pointercancel", () => (held = false), true);
addEventListener("blur", () => (held = false));

function showHistory(): void {
  undoButton.disabled = !history.canUndo;
  redoButton.disabled = !history.canRedo;
}
setInterval(() => {
  if (!held) history.watch(stringify(current()));
  showHistory();
}, 400);

function step(direction: "undo" | "redo"): string {
  const text = history[direction](stringify(current()));
  const { file } = checkPatch(text ?? "");
  if (!file) {
    const nothing = `Nothing to ${direction}`;
    status(nothing);
    return nothing;
  }
  const commands = changes(current(), file);
  if (commands.some((c) => c.op === "remove")) player.releaseAll();
  for (const command of commands) {
    run(command);
    if (command.op === "add" && command.type === "out") run({ op: "set", target: `${command.id}.on`, value: playing ? 1 : 0 });
  }
  patchName = file.name;
  layout.restore(new Map(file.modules.flatMap((m) => (m.at ? [[m.id, { x: m.at[0], y: m.at[1] }] as const] : []))));
  rebuildRack();
  layout.setFill(fill.checked);
  showHistory();
  const done = direction === "undo" ? "Undone" : "Done again";
  status(done);
  return done;
}
undoButton.addEventListener("click", () => step("undo"));
redoButton.addEventListener("click", () => step("redo"));
addEventListener("keydown", (e) => {
  // in text fields the keys undo the typing
  if (!(e.metaKey || e.ctrlKey) || e.altKey || typing(e.target) || question.open) return;
  const key = e.key.toLowerCase();
  if (key !== "z" && key !== "y") return;
  e.preventDefault();
  step(key === "y" || e.shiftKey ? "redo" : "undo");
});

/** Keeps the last patch, also while restoring is switched off. */
function keep(): void {
  editor.sync();
  const text = stringify(current());
  try {
    if (localStorage.getItem(SAVED) !== saved) localStorage.setItem(SAVED, saved);
    if (text === stored) return;
    localStorage.setItem(STORED, text);
    stored = text;
  } catch {}
}
setInterval(keep, 500);
addEventListener("pagehide", keep);
