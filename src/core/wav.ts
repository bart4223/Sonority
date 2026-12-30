// A recording as a file: 16 bit WAV, and a ZIP around it where ".wav" is not allowed.

/** With two channels the chunks hold left and right in turn. */
export function encodeWav(chunks: readonly Float32Array[], sampleRate: number, channels = 1): Uint8Array {
  const length = chunks.reduce((sum, c) => sum + c.length, 0);
  const bytes = new Uint8Array(44 + 2 * length);
  const view = new DataView(bytes.buffer);
  const text = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + 2 * length, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true); // size of this block
  view.setUint16(20, 1, true); // uncompressed
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, 2 * channels * sampleRate, true); // bytes per second
  view.setUint16(32, 2 * channels, true); // bytes per sample of all channels
  view.setUint16(34, 16, true); // bits per sample
  text(36, "data");
  view.setUint32(40, 2 * length, true);
  let at = 44;
  for (const chunk of chunks) {
    for (const v of chunk) {
      view.setInt16(at, Math.round(Math.max(-1, Math.min(1, v)) * 32767), true);
      at += 2;
    }
  }
  return bytes;
}

function crc32(data: Uint8Array): number {
  const table = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  let crc = 0xffffffff;
  for (const byte of data) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** A ZIP file holding one file, without compression. */
export function zipOne(name: string, data: Uint8Array): Uint8Array {
  const filename = new TextEncoder().encode(name);
  const crc = crc32(data);
  const record = (size: number, fields: [at: number, bytes: 2 | 4, value: number][]) => {
    const bytes = new Uint8Array(size + filename.length);
    const view = new DataView(bytes.buffer);
    for (const [at, width, value] of fields) width === 2 ? view.setUint16(at, value, true) : view.setUint32(at, value, true);
    bytes.set(filename, size);
    return bytes;
  };
  const UTF8 = 0x0800;
  const local = record(30, [[0, 4, 0x04034b50], [4, 2, 20], [6, 2, UTF8], [12, 2, 0x21], [14, 4, crc], [18, 4, data.length], [22, 4, data.length], [26, 2, filename.length]]);
  const central = record(46, [[0, 4, 0x02014b50], [4, 2, 20], [6, 2, 20], [8, 2, UTF8], [14, 2, 0x21], [16, 4, crc], [20, 4, data.length], [24, 4, data.length], [28, 2, filename.length]]);
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, 1, true);
  view.setUint16(10, 1, true);
  view.setUint32(12, central.length, true);
  view.setUint32(16, local.length + data.length, true);
  const zip = new Uint8Array(local.length + data.length + central.length + end.length);
  let at = 0;
  for (const part of [local, data, central, end]) {
    zip.set(part, at);
    at += part.length;
  }
  return zip;
}
