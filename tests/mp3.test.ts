import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeMp3 } from "../src/core/mp3.ts";

const tone = (rate: number, seconds: number) => [Float32Array.from({ length: rate * seconds }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / rate))];

test("a recording as MP3: frames of 128 kbit/s mono", async () => {
  const mp3 = await encodeMp3(tone(48000, 2), 48000);
  assert.equal(mp3[0], 0xff);
  assert.equal(mp3[1] & 0xe0, 0xe0); // frame sync
  assert.equal(mp3[2] >> 4, 9); // 128 kbit/s
  assert.equal(mp3[3] >> 6, 3); // mono
  assert.ok(Math.abs(mp3.length - 2 * 16000) < 2000, `${mp3.length} bytes`);
});

test("MP3 stops at 48 kHz, faster devices are halved; long recordings pause", async () => {
  let pauses = 0;
  const mp3 = await encodeMp3(tone(96000, 3), 96000, async () => void pauses++);
  assert.ok(Math.abs(mp3.length - 3 * 16000) < 2000, `${mp3.length} bytes`);
  assert.equal(pauses, 1);
});
