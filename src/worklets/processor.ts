import { AUDIO_VOLTS } from "../core/module.ts";
import { Patch } from "../core/patch.ts";
import type { FromWorklet, ToWorklet } from "../core/messages.ts";

declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, ctor: new () => AudioWorkletProcessor): void;

class SonorityProcessor extends AudioWorkletProcessor {
  private readonly patch = new Patch(sampleRate);
  private peak = 0;
  private samples = 0;

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent<ToWorklet>) => {
      try {
        this.patch.apply(event.data);
      } catch (error) {
        this.send({ type: "error", message: error instanceof Error ? error.message : String(error) });
      }
    };
  }

  private send(message: FromWorklet): void {
    this.port.postMessage(message);
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const channels = outputs[0];
    const left = channels[0];
    for (let i = 0; i < left.length; i++) {
      const volts = this.patch.next();
      left[i] = volts / AUDIO_VOLTS;
      this.peak = Math.max(this.peak, Math.abs(volts));
    }
    for (let c = 1; c < channels.length; c++) channels[c].set(left);
    this.samples += left.length;
    if (this.samples >= sampleRate / 10) {
      this.send({ type: "peak", volts: this.peak });
      this.peak = 0;
      this.samples = 0;
    }
    return true;
  }
}

registerProcessor("sonority", SonorityProcessor);
