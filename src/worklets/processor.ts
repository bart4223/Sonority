import { AUDIO_VOLTS, Tone } from "../core/tone.ts";
import type { FromWorklet, ToWorklet } from "../core/messages.ts";

declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, ctor: new () => AudioWorkletProcessor): void;

class SonorityProcessor extends AudioWorkletProcessor {
  private readonly tone = new Tone(sampleRate);
  private peak = 0;
  private samples = 0;

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent<ToWorklet>) => {
      const m = event.data;
      if (m.type === "freq") this.tone.setFreq(m.value);
      else if (m.type === "volume") this.tone.setVolume(m.value);
      else this.tone.setGate(m.on);
    };
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const channels = outputs[0];
    const left = channels[0];
    for (let i = 0; i < left.length; i++) {
      const volts = this.tone.next();
      left[i] = volts / AUDIO_VOLTS;
      this.peak = Math.max(this.peak, Math.abs(volts));
    }
    for (let c = 1; c < channels.length; c++) channels[c].set(left);
    this.samples += left.length;
    if (this.samples >= sampleRate / 10) {
      const message: FromWorklet = { type: "peak", volts: this.peak };
      this.port.postMessage(message);
      this.peak = 0;
      this.samples = 0;
    }
    return true;
  }
}

registerProcessor("sonority", SonorityProcessor);
