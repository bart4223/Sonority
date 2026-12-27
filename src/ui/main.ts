import { AUDIO_VOLTS } from "../core/module.ts";
import { Patch, type Command } from "../core/patch.ts";
import { freqToSlider, sliderToFreq } from "../core/scale.ts";
import type { FromWorklet } from "../core/messages.ts";

declare const WORKLET_SOURCE: string;

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const button = byId<HTMLButtonElement>("power");
const wave = byId<HTMLSelectElement>("wave");
const freq = byId<HTMLInputElement>("freq");
const volume = byId<HTMLInputElement>("volume");
const tremolo = byId<HTMLInputElement>("tremolo");
const rate = byId<HTMLInputElement>("speed");
const meter = byId<HTMLMeterElement>("meter");

/** Mirror of the patch in the worklet, for display and to fill a new engine. */
const patch = new Patch(48000);
let context: AudioContext | null = null;
let node: AudioWorkletNode | null = null;
let playing = false;
let busy = false;

function run(command: Command): void {
  patch.apply(command);
  node?.port.postMessage(command);
}

const set = (target: string, value: number) => run({ op: "set", target, value });

function show(id: string, text: string): void {
  byId(id).textContent = text;
}

function updateControls(): void {
  const hz = sliderToFreq(Number(freq.value));
  show("freqValue", `${hz.toFixed(hz < 100 ? 1 : 0)} Hz`);
  show("volumeValue", `${Math.round(Number(volume.value) * 100)} %`);
  show("speedValue", `${Number(rate.value).toFixed(1)} Hz`);
  set("vco1.freq", hz);
  set("vco2.freq", Number(rate.value));
  set("out1.volume", Number(volume.value));
}

function updateCables(): void {
  run({ op: "patch", from: `vco1.${wave.value}`, to: "vca1.in" });
  if (tremolo.checked) run({ op: "patch", from: "vco2.sine", to: "vca1.cv" });
  else run({ op: "unpatch", to: "vca1.cv" });
  // the LFO swings ±5 V: 0.6 ± 0.4 keeps the whole swing audible without clipping the gain
  set("vca1.gain", tremolo.checked ? 0.6 : 1);
  set("vca1.depth", 0.4);
  show("cables", patch.cables().map(([from, to]) => `${from} → ${to}`).join("\n"));
}

async function loadWorklet(target: AudioContext): Promise<void> {
  const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: "text/javascript" }));
  try {
    await target.audioWorklet.addModule(url);
  } catch {
    // opened as a local file, Chromium refuses blob URLs (origin "null") but accepts a data URL
    try {
      await target.audioWorklet.addModule("data:text/javascript;charset=utf-8," + encodeURIComponent(WORKLET_SOURCE));
    } catch {
      // the browser's message would repeat the whole data URL
      throw new Error("This view does not allow the audio engine. Open the Sonority artifact or app, or the file in a browser.");
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Must run inside a click, otherwise the browser keeps the audio context suspended. */
async function createEngine(): Promise<void> {
  const created = new AudioContext();
  try {
    const resumed = created.resume();
    await loadWorklet(created);
    await resumed;
    node = new AudioWorkletNode(created, "sonority", { numberOfInputs: 0, outputChannelCount: [2] });
    node.port.onmessage = (event: MessageEvent<FromWorklet>) => {
      const m = event.data;
      if (m.type === "error") return show("status", m.message);
      meter.value = m.volts;
      show("peak", `${m.volts.toFixed(2)} V`);
    };
    node.onprocessorerror = () => show("status", "The worklet stopped with an error.");
    for (const command of patch.commands()) node.port.postMessage(command);
    node.connect(created.destination);
    context = created;
  } catch (error) {
    node = null;
    await created.close();
    throw error;
  }
}

button.addEventListener("click", async () => {
  if (busy) return;
  busy = true;
  try {
    if (!context) await createEngine();
    await context!.resume();
    playing = !playing;
    set("out1.on", playing ? 1 : 0);
    button.textContent = playing ? "Stop" : "Start";
    button.setAttribute("aria-pressed", String(playing));
    show("status", playing ? "Playing" : "Stopped");
  } catch (error) {
    show("status", error instanceof Error ? error.message : String(error));
  } finally {
    busy = false;
  }
});

for (const [type, id] of [["vco", "vco1"], ["vco", "vco2"], ["vca", "vca1"], ["out", "out1"]]) {
  run({ op: "add", type, id });
}
run({ op: "patch", from: "vca1.out", to: "out1.in" });
freq.value = String(freqToSlider(220));
meter.max = AUDIO_VOLTS;
updateControls();
updateCables();
for (const input of [freq, volume, rate]) input.addEventListener("input", updateControls);
for (const input of [wave, tremolo]) input.addEventListener("change", updateCables);

// Desktop app: offer to install, only where the capability exists.
type Desktop = { install?: { state(): Promise<string>; request(): Promise<unknown> } };
const claude = (window as { claude?: { use(name: string): Promise<Desktop | null> } }).claude;
// Outside the artifact (file opened directly, previews) window.claude can be missing or lack use().
if (typeof claude?.use === "function") claude.use("desktop").then(async (desktop) => {
  if ((await desktop?.install?.state()) !== "available") return;
  const install = byId<HTMLButtonElement>("install");
  install.hidden = false;
  install.addEventListener("click", () => void desktop!.install!.request());
}).catch(() => {});
