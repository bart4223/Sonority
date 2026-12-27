// A recording as an MP3 file (mono), encoded with lamejs, a JavaScript port of LAME.
import { Mp3Encoder } from "@breezystack/lamejs";

const KBPS = 128;
const BLOCK = 1152; // samples of one MP3 frame

/**
 * Encodes in portions and waits for "pause" between them: a long recording takes a while, and the
 * page has to stay usable.
 */
export async function encodeMp3(chunks: readonly Float32Array[], sampleRate: number, pause: () => Promise<unknown> = async () => {}): Promise<Uint8Array> {
  // MP3 ends at 48 kHz: a faster audio device is halved until it fits
  let factor = 1;
  while (sampleRate / factor > 48000) factor *= 2;
  const encoder = new Mp3Encoder(1, sampleRate / factor, KBPS);
  const parts: Uint8Array[] = [];
  const block = new Int16Array(BLOCK);
  let filled = 0;
  let sum = 0;
  let summed = 0;
  let blocks = 0;
  for (const chunk of chunks) {
    for (const v of chunk) {
      sum += v;
      if (++summed < factor) continue;
      block[filled++] = Math.round(Math.max(-1, Math.min(1, sum / factor)) * 32767);
      sum = summed = 0;
      if (filled < BLOCK) continue;
      parts.push(encoder.encodeBuffer(block));
      filled = 0;
      if (++blocks % 100 === 0) await pause();
    }
  }
  if (filled) parts.push(encoder.encodeBuffer(block.subarray(0, filled)));
  parts.push(encoder.flush());
  const bytes = new Uint8Array(parts.reduce((length, p) => length + p.length, 0));
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
}
