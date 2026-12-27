import { AUDIO_VOLTS, freqToSlider, sliderToFreq } from "../core/tone.ts";
import type { FromWorklet, ToWorklet } from "../core/messages.ts";
import { loadWorklet } from "./load.ts";

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const button = byId<HTMLButtonElement>("power");
const freq = byId<HTMLInputElement>("freq");
const volume = byId<HTMLInputElement>("volume");
const meter = byId<HTMLMeterElement>("meter");

let context: AudioContext | null = null;
let node: AudioWorkletNode | null = null;
let playing = false;
let busy = false;

function send(message: ToWorklet): void {
  node?.port.postMessage(message);
}

function show(id: string, text: string): void {
  byId(id).textContent = text;
}

function sendControls(): void {
  const hz = sliderToFreq(Number(freq.value));
  const level = Number(volume.value);
  show("freqValue", `${hz.toFixed(hz < 100 ? 1 : 0)} Hz`);
  show("volumeValue", `${Math.round(level * 100)} %`);
  send({ type: "freq", value: hz });
  send({ type: "volume", value: level });
}

/** Must run inside a click, otherwise the browser keeps the audio context suspended. */
async function createEngine(): Promise<void> {
  const created = new AudioContext();
  try {
    const resumed = created.resume();
    const { route, failed } = await loadWorklet(created);
    await resumed;
    node = new AudioWorkletNode(created, "sonority", { numberOfInputs: 0, outputChannelCount: [2] });
    node.port.onmessage = (event: MessageEvent<FromWorklet>) => {
      meter.value = event.data.volts;
      show("peak", `${event.data.volts.toFixed(2)} V`);
    };
    node.onprocessorerror = () => show("status", "The worklet stopped with an error.");
    node.connect(created.destination);
    context = created;
    show("route", route);
    show("failed", failed.join("\n"));
    show("rate", `${created.sampleRate} Hz`);
  } catch (error) {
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
    sendControls();
    send({ type: "gate", on: playing });
    button.textContent = playing ? "Stop" : "Start";
    button.setAttribute("aria-pressed", String(playing));
    show("status", playing ? "Playing" : "Stopped");
  } catch (error) {
    show("status", error instanceof Error ? error.message : String(error));
  } finally {
    busy = false;
  }
});

freq.addEventListener("input", sendControls);
volume.addEventListener("input", sendControls);
freq.value = String(freqToSlider(220));
meter.max = AUDIO_VOLTS;
sendControls();

// Desktop app: offer to install, only where the capability exists.
type Desktop = { install?: { state(): Promise<string>; request(): Promise<unknown> } };
const claude = (window as { claude?: { use(name: string): Promise<Desktop | null> } }).claude;
claude?.use("desktop").then(async (desktop) => {
  if ((await desktop?.install?.state()) !== "available") return;
  const install = byId<HTMLButtonElement>("install");
  install.hidden = false;
  install.addEventListener("click", () => void desktop!.install!.request());
}).catch(() => {});
