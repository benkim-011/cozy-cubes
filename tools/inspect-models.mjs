// Prints each model's piece count and a front + side view in letters. Run: node tools/inspect-models.mjs [id]
import { allModels } from '../src/models/catalog.js';
const only = process.argv[2];
const L = { white:'w',black:'k',red:'r',orange:'o',yellow:'y',green:'g',blue:'b',brown:'n',pink:'p',rose:'R',lime:'l',forest:'f',grey:'.',cream:'c',tan:'t',choco:'C',mint:'m',lilac:'L',cherry:'X',sky:'s' };
for (const m of allModels()) {
  console.log(`${m.secretName} = ${m.name}: ${m.pieces} pieces, size ${m.size}`);
  if (only !== m.id && only !== 'all') continue;
  const pts = [...m.cubes].map(([k,c]) => [...k.split(',').map(Number), c]);
  const r = (i) => [Math.min(...pts.map(p=>p[i])), Math.max(...pts.map(p=>p[i]))];
  const [X,Y,Z] = [r(0),r(1),r(2)];
  const view = (h, d, front) => { const out=[]; for (let y=Y[1]; y>=Y[0]; y--) { let line=''; for (let a=(h===0?X:Z)[0]; a<=(h===0?X:Z)[1]; a++) { let best=null; for (const p of pts) if (p[1]===y && p[h]===a && (best===null || (front? p[d]>best[d] : p[d]>best[d]))) best=p; line += best? L[best[3]] : ' '; } out.push(line);} return out; };
  const top = () => { const out=[]; for (let z=Z[0]; z<=Z[1]; z++){ let line=''; for (let x=X[0]; x<=X[1]; x++){ let best=null; for (const p of pts) if (p[0]===x&&p[2]===z&&(!best||p[1]>best[1])) best=p; line+=best?L[best[3]]:' ';} out.push(line);} return out;};
  const f = view(0,2,true), s = view(2,0,true), t = top();
  const w = Math.max(...f.map(l=>l.length));
  console.log('front' + ' '.repeat(w) + 'side(right)');
  f.forEach((l,i)=>console.log(l.padEnd(w+5)+s[i]));
  console.log('top'); t.forEach(l=>console.log(l));
}
