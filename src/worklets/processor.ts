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
  private samples = 0;
  /** Left and right in turn. Filled while recording and sent when full, nothing is allocated per sample. */
  private readonly tape = new Float32Array(8192);
  private recorded = 0;
  private recording = false;

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent<ToWorklet>) => {
      try {
        if (event.data.op === "record") this.record(event.data.on);
        else this.patch.apply(event.data);
      } catch (error) {
        this.send({ type: "error", message: error instanceof Error ? error.message : String(error) });
      }
    };
  }

  private send(message: FromWorklet): void {
    this.port.postMessage(message);
  }

  private record(on: boolean): void {
    if (!on) {
      this.sendTape();
      this.send({ type: "recorded" });
    }
    this.recording = on;
    this.recorded = 0;
  }

  private sendTape(): void {
    if (this.recorded) this.send({ type: "audio", samples: this.tape.slice(0, this.recorded) });
    this.recorded = 0;
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const channels = outputs[0];
    const left = channels[0];
    const right = channels[1];
    for (let i = 0; i < left.length; i++) {
      const volts = this.patch.next();
      left[i] = volts / AUDIO_VOLTS;
      if (right) right[i] = this.patch.right / AUDIO_VOLTS;
      if (this.recording) {
        this.tape[this.recorded++] = left[i];
        this.tape[this.recorded++] = this.patch.right / AUDIO_VOLTS;
        if (this.recorded === this.tape.length) this.sendTape();
      }
    }
    this.samples += left.length;
    if (this.samples >= sampleRate / 30) {
      this.send({ type: "frame", levels: this.patch.readLevels(), scopes: this.patch.readScopes(), positions: this.patch.readPositions() });
      this.samples = 0;
    }
    return true;
  }
}

registerProcessor("sonority", SonorityProcessor);
