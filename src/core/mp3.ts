// A recording as an MP3 file, encoded with lamejs, a JavaScript port of LAME.
import { Mp3Encoder } from "@breezystack/lamejs";

const KBPS = [128, 192]; // mono, stereo
const BLOCK = 1152; // samples of one MP3 frame

/**
 * Encodes in portions and waits for "pause" between them: a long recording takes a while, and the
 * page has to stay usable. With two channels the chunks hold left and right in turn.
 */
export async function encodeMp3(chunks: readonly Float32Array[], sampleRate: number, pause: () => Promise<unknown> = async () => {}, channels = 1): Promise<Uint8Array> {
  // MP3 ends at 48 kHz: a faster audio device is halved until it fits
  let factor = 1;
  while (sampleRate / factor > 48000) factor *= 2;
  const encoder = new Mp3Encoder(channels, sampleRate / factor, KBPS[channels - 1]);
  const parts: Uint8Array[] = [];
  const blocks = Array.from({ length: channels }, () => new Int16Array(BLOCK));
  const sums = new Array<number>(channels).fill(0);
  let channel = 0;
  let filled = 0;
  let summed = 0;
  let count = 0;
  const encode = (length: number) => {
    const [left, right] = blocks.map((b) => b.subarray(0, length));
    parts.push(encoder.encodeBuffer(left, right));
  };
  for (const chunk of chunks) {
    for (const v of chunk) {
      sums[channel] += v;
      if (++channel < channels) continue;
      channel = 0;
      if (++summed < factor) continue;
      for (let c = 0; c < channels; c++) {
        blocks[c][filled] = Math.round(Math.max(-1, Math.min(1, sums[c] / factor)) * 32767);
        sums[c] = 0;
      }
      summed = 0;
      if (++filled < BLOCK) continue;
      encode(BLOCK);
      filled = 0;
      if (++count % 100 === 0) await pause();
    }
  }
  if (filled) encode(filled);
  parts.push(encoder.flush());
  const bytes = new Uint8Array(parts.reduce((length, p) => length + p.length, 0));
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
}
