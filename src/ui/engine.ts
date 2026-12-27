import type { Patch } from "../core/patch.ts";
import type { FromWorklet, ToWorklet } from "../core/messages.ts";

declare const WORKLET_SOURCE: string;

async function loadWorklet(target: AudioContext): Promise<void> {
  const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: "text/javascript" }));
  try {
    await target.audioWorklet.addModule(url);
  } catch {
    try {
      // opened as a local file, Chromium refuses blob URLs (origin "null") but accepts a data URL
      await target.audioWorklet.addModule("data:text/javascript;charset=utf-8," + encodeURIComponent(WORKLET_SOURCE));
    } catch {
      // the browser's message would repeat the whole data URL
      throw new Error("This view does not allow the audio engine. Open the Sonority artifact or app, or the file in a browser.");
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type Engine = { context: AudioContext; send(message: ToWorklet): void };

/** Must run inside a click, otherwise the browser keeps the audio context suspended. */
export async function createEngine(patch: Patch, receive: (message: FromWorklet) => void): Promise<Engine> {
  const context = new AudioContext();
  try {
    const resumed = context.resume();
    await loadWorklet(context);
    await resumed;
    const node = new AudioWorkletNode(context, "sonority", { numberOfInputs: 0, outputChannelCount: [2] });
    node.port.onmessage = (event: MessageEvent<FromWorklet>) => receive(event.data);
    node.onprocessorerror = () => receive({ type: "error", message: "The worklet stopped with an error." });
    const send = (message: ToWorklet) => node.port.postMessage(message);
    patch.commands().forEach(send);
    node.connect(context.destination);
    return { context, send };
  } catch (error) {
    await context.close();
    throw error;
  }
}
