// Hämtar företagets färg ur loggan. Används av build.js.
const fs = require('fs');
const zlib = require('zlib');
const isUrl = u => /^https:/i.test(String(u || ''));

// Läser pixlarna ur en PNG, utan extra paket. Ger [[r, g, b, a], ...] eller null.
function pngPixlar(buf) {
  let p = 8, W, H, djup, typ, pal, gen; const idat = [];
  while (p < buf.length) {
    const n = buf.readUInt32BE(p), namn = buf.toString('latin1', p + 4, p + 8), del = buf.subarray(p + 8, p + 8 + n); p += n + 12;
    if (namn === 'IHDR') { W = del.readUInt32BE(0); H = del.readUInt32BE(4); djup = del[8]; typ = del[9]; if (del[12] || W * H > 4e7) return null; }
    else if (namn === 'PLTE') pal = del; else if (namn === 'tRNS') gen = del; else if (namn === 'IDAT') idat.push(del); else if (namn === 'IEND') break;
  }
  const kan = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[typ], rad = Math.ceil(W * kan * djup / 8), bpp = Math.max(1, kan * djup / 8), raw = zlib.inflateSync(Buffer.concat(idat)), ut = [];
  const steg = Math.max(1, Math.floor(Math.max(W, H) / 150)); let forra = Buffer.alloc(rad);
  for (let y = 0; y < H; y++) {
    const f = raw[y * (rad + 1)], r = raw.subarray(y * (rad + 1) + 1, (y + 1) * (rad + 1));
    for (let x = 0; x < rad; x++) {
      const A = x >= bpp ? r[x - bpp] : 0, B = forra[x], C = x >= bpp ? forra[x - bpp] : 0;
      if (f === 1) r[x] += A; else if (f === 2) r[x] += B; else if (f === 3) r[x] += (A + B) >> 1;
      else if (f === 4) { const q = A + B - C, pa = Math.abs(q - A), pb = Math.abs(q - B), pc = Math.abs(q - C); r[x] += pa <= pb && pa <= pc ? A : pb <= pc ? B : C; }
    }
    forra = r; if (y % steg) continue;
    const v = (x, k) => { const i = x * kan + k; return djup === 8 ? r[i] : djup === 16 ? r[i * 2] : (r[i * djup >> 3] >> (8 - djup - (i * djup) % 8)) & ((1 << djup) - 1); };
    for (let x = 0; x < W; x += steg) {
      if (typ === 3) { const i = v(x, 0); ut.push([pal[i * 3], pal[i * 3 + 1], pal[i * 3 + 2], gen && i < gen.length ? gen[i] : 255]); }
      else if (typ === 2 || typ === 6) ut.push([v(x, 0), v(x, 1), v(x, 2), typ === 6 ? v(x, 3) : 255]);
      else { const g = v(x, 0) * (djup < 8 ? 255 / ((1 << djup) - 1) : 1); ut.push([g, g, g, typ === 4 ? v(x, 1) : 255]); }
    }
  }
  return ut;
}
// Färgerna som står i en SVG
function svgPixlar(t) {
  const inb = t.match(/data:image\/png;base64,([A-Za-z0-9+/=\s]+)/);
  if (inb) return pngPixlar(Buffer.from(inb[1], 'base64'));
  const hx = [...t.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)].map(m => m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1]);
  const rgb = [...t.matchAll(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/gi)].map(m => [+m[1], +m[2], +m[3], 255]);
  return [...hx.map(h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).concat(255)), ...rgb];
}

// Loggans tydligaste färg. Vitt, svart och grått räknas inte. Läser PNG och SVG. För jpg, webp och avif: skriv farg i datafilen.
async function fargUrLogga(url) {
  if (!url) return '';
  try {
    const r = isUrl(url) ? Buffer.from(await (await fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0', accept: 'image/png,image/svg+xml,*/*;q=0.5' } })).arrayBuffer()) : fs.readFileSync(url);
    const px = r.readUInt32BE(0) === 0x89504e47 ? pngPixlar(r) : /<svg[\s>]/i.test(r.toString('utf8', 0, 4000)) ? svgPixlar(r.toString('utf8')) : null;
    if (!px) { console.log('  loggans format kan inte läsas, skriv farg i datafilen'); return ''; }
    const hink = new Map(); let synliga = 0;
    for (const [R, G, B, A] of px) {
      if (A < 200) continue;
      const hi = Math.max(R, G, B), lo = Math.min(R, G, B), m = (hi / 255 - lo / 255);
      if (lo < 240) synliga++;
      if (m < .15) continue;
      const h = hi === R ? ((G - B) / (hi - lo) + 6) % 6 : hi === G ? (B - R) / (hi - lo) + 2 : (R - G) / (hi - lo) + 4;
      const k = Math.round(h * 4) % 24, v = hink.get(k) || [0, 0, 0, 0, 0];
      const w = m * m; v[0] += R * w; v[1] += G * w; v[2] += B * w; v[3] += w; v[4]++; hink.set(k, v);
    }
    const b = [...hink.values()].sort((x, y) => y[3] - x[3])[0];
    if (!b || b[4] < synliga * .04) return '';
    return '#' + b.slice(0, 3).map(x => Math.round(x / b[3]).toString(16).padStart(2, '0')).join('');
  } catch (e) { console.log('  loggans färg kunde inte läsas:', e.message); return ''; }
}

module.exports = { fargUrLogga };
