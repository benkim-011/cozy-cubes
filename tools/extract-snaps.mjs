// One-off: pulls the three snap sounds out of the original 009 build and saves them as small
// 16-bit mono 48 kHz WAVs (the originals are 24-bit stereo 96 kHz). Run: node tools/extract-snaps.mjs <original.html>
import fs from 'fs';
const html = fs.readFileSync(process.argv[2], 'utf8');
const urls = [...html.matchAll(/"data:audio\/wav;base64,([A-Za-z0-9+/=]+)"/g)].map((m) => m[1]);
console.log('found', urls.length, 'sounds');
urls.slice(0, 3).forEach((b64, n) => {
  const buf = Buffer.from(b64, 'base64');
  let p = 12, fmt, data;
  while (p < buf.length - 8) {
    const id = buf.toString('ascii', p, p + 4), size = buf.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = { ch: buf.readUInt16LE(p + 10), rate: buf.readUInt32LE(p + 12), bits: buf.readUInt16LE(p + 22) };
    if (id === 'data') data = buf.subarray(p + 8, p + 8 + size);
    p += 8 + size + (size % 2);
  }
  const bps = fmt.bits / 8, frame = bps * fmt.ch, frames = Math.floor(data.length / frame);
  const read = (i, c) => {
    const o = i * frame + c * bps;
    if (bps === 3) { let v = data[o] | (data[o + 1] << 8) | (data[o + 2] << 16); if (v & 0x800000) v -= 0x1000000; return v / 0x800000; }
    return data.readInt16LE(o) / 0x8000;
  };
  const step = fmt.rate / 48000, outN = Math.floor(frames / step);
  const out = Buffer.alloc(44 + outN * 2);
  for (let i = 0; i < outN; i++) {
    const a = Math.floor(i * step), b = Math.min(frames - 1, Math.floor((i + 1) * step) - 1);
    let s = 0, k = 0;
    for (let j = a; j <= Math.max(a, b); j++) for (let c = 0; c < fmt.ch; c++) (s += read(j, c)), k++;
    out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((s / k) * 32767))), 44 + i * 2);
  }
  out.write('RIFF', 0); out.writeUInt32LE(36 + outN * 2, 4); out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(48000, 24);
  out.writeUInt32LE(96000, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(outN * 2, 40);
  fs.writeFileSync(`src/assets/snap-${n + 1}.wav`, out);
  console.log(`snap-${n + 1}: ${fmt.ch}ch ${fmt.rate}Hz ${fmt.bits}bit, ${(frames / fmt.rate).toFixed(2)}s -> ${out.length} bytes`);
});
