"use strict";
(() => {
  // src/core/tone.ts
  var AUDIO_VOLTS = 5;
  var MIN_FREQ = 50;
  var MAX_FREQ = 2e3;
  var SMOOTHING_SECONDS = 0.01;
  function clamp(value, min, max) {
    return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
  }
  var Tone = class {
    sampleRate;
    smooth;
    phase = 0;
    freq = 220;
    level = 0;
    targetFreq = 220;
    volume = 0.3;
    gate = false;
    constructor(sampleRate2) {
      this.sampleRate = sampleRate2;
      this.smooth = 1 - Math.exp(-1 / (SMOOTHING_SECONDS * sampleRate2));
    }
    setFreq(freq) {
      this.targetFreq = clamp(freq, MIN_FREQ, MAX_FREQ);
    }
    setVolume(volume) {
      this.volume = clamp(volume, 0, 1);
    }
    setGate(on) {
      this.gate = on;
    }
    /** Next sample in volts. */
    next() {
      this.freq += (this.targetFreq - this.freq) * this.smooth;
      this.level += ((this.gate ? this.volume : 0) - this.level) * this.smooth;
      const out = Math.sin(2 * Math.PI * this.phase) * AUDIO_VOLTS * this.level;
      this.phase += this.freq / this.sampleRate;
      if (this.phase >= 1) this.phase -= 1;
      return out;
    }
  };

  // src/worklet/processor.ts
  var SonorityProcessor = class extends AudioWorkletProcessor {
    tone = new Tone(sampleRate);
    peak = 0;
    samples = 0;
    constructor() {
      super();
      this.port.onmessage = (event) => {
        const m = event.data;
        if (m.type === "freq") this.tone.setFreq(m.value);
        else if (m.type === "volume") this.tone.setVolume(m.value);
        else this.tone.setGate(m.on);
      };
    }
    process(_inputs, outputs) {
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
        const message = { type: "peak", volts: this.peak };
        this.port.postMessage(message);
        this.peak = 0;
        this.samples = 0;
      }
      return true;
    }
  };
  registerProcessor("sonority", SonorityProcessor);
})();
