// One-off: saves the three snap sounds embedded in the original 009 build as real .wav files,
// byte for byte (no re-encoding). The original maps "./sounds/snap-N.wav" to base64 data URIs
// (s0, o0, a0 in the minified bundle); this follows that map so each file keeps its name.
// Run: node tools/extract-snaps.mjs <original 009-cozy-cubes.html>
import fs from 'fs';
const html = fs.readFileSync(process.argv[2], 'utf8');
const map = html.match(/Object\.assign\(\{\s*"\.\/sounds\/snap-1\.wav":\s*(\w+),\s*"\.\/sounds\/snap-2\.wav":\s*(\w+),\s*"\.\/sounds\/snap-3\.wav":\s*(\w+)\s*\}\)/);
if (!map) throw new Error('sound map not found');
map.slice(1, 4).forEach((name, n) => {
  const def = html.match(new RegExp(`[,;\\s]${name.replace('$', '\\$')}\\s*=\\s*"data:audio\\/wav;base64,([A-Za-z0-9+/=]+)"`));
  if (!def) throw new Error(`data URI for ${name} not found`);
  const buf = Buffer.from(def[1], 'base64');
  fs.writeFileSync(`src/sounds/snap-${n + 1}.wav`, buf);
  console.log(`snap-${n + 1}.wav <- ${name}: ${buf.length} bytes, ${buf.readUInt16LE(22)}ch ${buf.readUInt32LE(24)}Hz ${buf.readUInt16LE(34)}bit`);
});
