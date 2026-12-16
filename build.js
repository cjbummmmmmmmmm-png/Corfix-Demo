#!/usr/bin/env node
// CorFix demosidor
// Användning: node build.js <data.json> [utmapp] [--inline]
// Skapar <utmapp>/<slug>/index.html. --inline laddar ner bilderna till <slug>/img/ (för förhandsvisning).
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const inline = args.includes('--inline');
const [dataFile, outDir = 'site'] = args.filter(a => !a.startsWith('--'));
if (!dataFile) { console.error('Användning: node build.js data.json [utmapp] [--inline]'); process.exit(1); }
const d = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
const STOCK = JSON.parse(fs.readFileSync(path.join(__dirname, 'bilder.json'), 'utf8'));

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugify = s => String(s).toLowerCase()
  .replace(/[åä]/g, 'a').replace(/ö/g, 'o').replace(/é/g, 'e')
  .replace(/\b(ab|hb|kb)\b/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const isUrl = u => /^https:\/\/[^\s"'<>]+$/i.test(String(u || ''));
const DT = '<span class="dt">Demotext</span>';
// Text eller tydligt markerad demotext
const txt = (v, demo) => v ? esc(v) : `<span class="demo-txt">${esc(demo)}</span> ${DT}`;

// Stil per bransch: layout, typsnitt och reservfärg
const T = {
  kontor: ['Newsreader:opsz,wght@6..72,400..600', 'Newsreader', 'Public+Sans:wght@400;600', 'Public Sans', 500, '-.02em', 1.02],
  hantverk: ['Barlow+Condensed:wght@600;700', 'Barlow Condensed', 'Barlow:wght@400;600', 'Barlow', 700, '-.005em', .95],
  neutral: ['Schibsted+Grotesk:wght@400;600;700', 'Schibsted Grotesk', 'Schibsted+Grotesk:wght@400;600;700', 'Schibsted Grotesk', 700, '-.03em', 1],
  salong: ['Marcellus', 'Marcellus', 'Mulish:wght@400;600', 'Mulish', 400, '-.01em', 1.06],
  mat: ['Young+Serif', 'Young Serif', 'Karla:wght@400;600', 'Karla', 400, '-.015em', 1.04]
};
const s_ = (layout, farg, typ = layout) => ({ layout, farg, typ: T[typ] });
const STIL = {
  redovisning: s_('kontor', '#1d5c4a'), kontor: s_('hantverk', '#5a3d5c', 'neutral'), ovrigt: s_('hantverk', '#3f4a45', 'neutral'),
  elektriker: s_('hantverk', '#f2b91d'), rormokare: s_('hantverk', '#0f5f66'), malare: s_('hantverk', '#c4472d'),
  bygg: s_('hantverk', '#d9772b'), bilverkstad: s_('hantverk', '#a8231f'), stad: s_('hantverk', '#2c7a57'),
  frisor: s_('salong', '#6b2f45'), skonhet: s_('salong', '#9c5464'), klinik: s_('salong', '#2f6b60'),
  cafe: s_('mat', '#7a4423'), restaurang: s_('mat', '#7d2030'), butik: s_('mat', '#42602f'), gym: s_('mat', '#dd4122', 'hantverk')
};

// Loggans tydligaste färg. Vitt, svart och grått räknas inte. Kräver paketet sharp, annars används branschfärgen.
async function fargUrLogga(url) {
  if (!url) return '';
  try {
    const sharp = require('sharp');
    const r = isUrl(url) ? Buffer.from(await (await fetch(url, { signal: AbortSignal.timeout(15000) })).arrayBuffer()) : fs.readFileSync(url);
    const { data } = await sharp(r).resize(120, 120, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const hink = new Map(); let synliga = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [R, G, B, A] = data.subarray(i, i + 4);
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
  } catch { return ''; }
}

async function main() {
  if (!d.foretag) throw new Error('Fältet "foretag" saknas');
  const slug = d.slug || slugify(d.foretag);
  const lum = h => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const stil = STIL[d.bildkategori] || STIL.ovrigt;
  const hex = h => /^#[0-9a-f]{6}$/i.test(h || '') ? h : '';
  // Färgen hämtas i tur och ordning från: datafilen, företagets logga, branschens färg. Aldrig CorFix blå.
  const loggfarg = hex(d.farg) ? '' : await fargUrLogga(d.logo);
  const accent = hex(d.farg) || loggfarg || stil.farg;
  console.log('  färg:', accent, hex(d.farg) ? '(datafil)' : loggfarg ? '(logga)' : '(bransch)');
  const onAccent = lum(accent) > .2 ? '#141414' : '#fff';
  // Mörkare version av färgen för text på ljus bakgrund om färgen är för ljus
  const accentInk = lum(accent) > .17 ? `color-mix(in srgb,${accent} 55%,#000)` : accent;
  const kortnamn = d.kortnamn || d.foretag.replace(/\s+(AB|HB|KB)$/i, '');
  const initialer = kortnamn.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const tel = d.telefon ? String(d.telefon) : '';
  const telHref = tel.replace(/[^\d+]/g, '');
  const ort = d.ort || '';

  const tjanster = (Array.isArray(d.tjanster) ? d.tjanster : []).filter(t => t && t.namn);
  const fordelar = (Array.isArray(d.fordelar) ? d.fordelar : []).filter(Boolean);
  const steg = (Array.isArray(d.steg) ? d.steg : []).filter(s => s && s.namn);

  // Bilder: företagets egna först, sedan exempelbilder från branschen
  const kat = STOCK[d.bildkategori] ? d.bildkategori : 'kontor';
  // Okänd bransch utan egna bilder får mönster i företagets färg i stället för foton som inte passar
  const blanda = (t, mot) => '#' + [1, 3, 5].map(i => Math.round(parseInt(accent.slice(i, i + 2), 16) * t + mot * (1 - t)).toString(16).padStart(2, '0')).join('');
  const monster = i => { const f = [blanda(.22, 255), blanda(.5, 255), accent, blanda(.62, 20)], c = k => f[(i + k) % 4], x = 200 + (i * 370) % 900, y = 150 + (i * 290) % 700; return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1000" preserveAspectRatio="xMidYMid slice"><rect width="1200" height="1000" fill="${c(0)}"/><circle cx="${x}" cy="${y}" r="470" fill="${c(1)}"/><circle cx="${1200 - x}" cy="${1000 - y}" r="330" fill="${c(2)}"/><circle cx="${x}" cy="${y}" r="170" fill="${c(3)}"/></svg>`); };
  const stock = !STOCK[d.bildkategori] ? [0, 1, 2, 3, 4, 5, 6, 7].map(monster) : STOCK[kat].map(id => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1400&q=75`);
  const egna = (Array.isArray(d.bilder) ? d.bilder : []).filter(isUrl);
  const bilder = [];
  egna.forEach((src, i) => bilder.push({ src, fallback: stock[i % stock.length], egen: true }));
  const antalTj = Math.max(tjanster.length, 3);
  const behov = 4 + antalTj;
  stock.forEach(src => { if (bilder.length < behov) bilder.push({ src, egen: false }); });
  while (bilder.length < behov) bilder.push({ src: stock[bilder.length % stock.length], egen: false });
  // En bild per tjänst: egen bild för tjänsten (fältet "bild") går före
  for (let i = 0; i < antalTj; i++) { const t = tjanster[i]; if (t && isUrl(t.bild)) bilder[4 + i] = { src: t.bild, fallback: stock[(4 + i) % stock.length], egen: true }; }

  // Inbäddning för förhandsvisning
  const cache = new Map();
  let n = 0;
  async function toData(url) {
    if (cache.has(url)) return cache.get(url);
    let out = null;
    try {
      const r = await fetch(url.replace('auto=format&', '').replace('w=1400', 'w=1100'), { signal: AbortSignal.timeout(15000) });
      const ct = r.headers.get('content-type') || '';
      if (r.ok && /jpeg|png|webp/.test(ct)) {
        const name = `img/${++n}.${ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg'}`;
        fs.mkdirSync(path.join(outDir, slug, 'img'), { recursive: true });
        fs.writeFileSync(path.join(outDir, slug, name), Buffer.from(await r.arrayBuffer()));
        out = name;
      }
    } catch { }
    cache.set(url, out); return out;
  }
  if (inline) for (const b of bilder) {
    if (b.src.startsWith('data:')) continue;
    let s = await toData(b.src);
    if (!s && b.fallback) { s = await toData(b.fallback); b.egen = false; }
    b.src = s || ''; b.fallback = null;
  }
  let logo = isUrl(d.logo) ? d.logo : '';
  if (inline && logo) logo = (await toData(logo)) || '';

  const img = (b, cls = '', alt = '') => `<figure class="ph ${cls}"><img src="${esc(b.src)}" alt="${esc(alt)}" loading="${cls.includes('m') ? 'eager' : 'lazy'}"${b.fallback ? ` data-fb="${esc(b.fallback)}"` : ''}></figure>`;
  const ikon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const allaEgna = bilder.every(b => b.egen);

  const tjListor = tjanster.length ? tjanster : [1, 2, 3].map(n => ({ namn: `Tjänst ${n}`, text: '', demo: true }));
  const stegLista = steg.length ? steg : [
    { namn: 'Hör av dig', text: 'Ring eller mejla oss.', demo: true },
    { namn: 'Få ett pris', text: 'Tydligt pris innan vi börjar.', demo: true },
    { namn: 'Klart', text: 'Vi gör jobbet, du blir nöjd.', demo: true }
  ];

  const [fDisp, nDisp, fText, nText, vikt, sparr, rad] = stil.typ;
  const L = stil.layout;
  const rubrik = d.rubrik || [d.bransch, ort].filter(Boolean).join(' i ') || kortnamn;
  const ring = cls => tel ? `<a class="btn ${cls}" href="tel:${esc(telHref)}">Ring ${esc(tel)}</a>` : d.epost ? `<a class="btn ${cls}" href="mailto:${esc(d.epost)}">Mejla oss</a>` : `<a class="btn ${cls}" href="#kontakt">Kontakta oss</a>`;
  const foto = (b, cls, alt) => img(b, cls + (b.egen ? '' : ' ex'), alt);
  const tjText = t => `<h3>${esc(t.namn)}${t.demo ? ' ' + DT : ''}</h3><p>${txt(t.text, 'Kort om tjänsten.')}</p>`;
  const rutor = L === 'hantverk' || L === 'mat', bok = L === 'kontor';
  const ordvis = t => String(t).split(/\s+/).map((w, i) => `<span class="o"><span style="--i:${i}">${esc(w)}</span></span>`).join(' ');
  // Öppningseffekt per bransch: bilden i toppen visas på ett sätt som hör till yrket
  const FX = { redovisning: 'papper', kontor: 'rida', ovrigt: 'rida', elektriker: 'ljus', bilverkstad: 'stral', malare: 'roll', bygg: 'tegel', rormokare: 'vatten', stad: 'tvatt', frisor: 'snitt', skonhet: 'snitt', klinik: 'cirkel', butik: 'dorr', gym: 'dorr', cafe: 'anga', restaurang: 'anga' }[d.bildkategori] || 'rida';
  const fxHtml = {
    papper: '', rida: '<i></i><i></i><i></i>',
    roll: [0, 1, 2, 3, 4].map(i => `<i style="--i:${i}"></i>`).join(''),
    tegel: Array.from({ length: 8 }, (_, y) => Array.from({ length: 5 }, (_, x) => `<i style="left:${x * 25 - (y % 2 ? 12.5 : 0)}%;top:${y * 12.5}%;--d:${(y * .13 + ((x * 7 + y * 3) % 5) * .07).toFixed(2)}s;--v:${((x * 5 + y * 3) % 7 - 3) * 5}deg"></i>`).join('')).join(''),
    vatten: '<svg viewBox="0 0 200 120" preserveAspectRatio="none"><path class="v2" d="M0 8Q12.5 0 25 8T50 8T75 8T100 8T125 8T150 8T175 8T200 8T225 8T250 8V130H0Z"/><path class="v1" d="M0 14Q12.5 6 25 14T50 14T75 14T100 14T125 14T150 14T175 14T200 14T225 14T250 14V130H0Z"/></svg>',
    tvatt: '<i class="lodder"></i><i class="blad"></i>',
    snitt: '<i></i><i></i><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path pathLength="1" d="M64 0L36 100"/></svg>',
    dorr: '<i></i><i></i>', anga: '<i></i><i></i><b></b><b></b><b></b><b></b>', ljus: '', stral: '<i></i>', cirkel: ''
  }[FX];
  const fx = `<div class="fx ${FX}" aria-hidden="true">${fxHtml}</div>`;

  const html = `<!DOCTYPE html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(kortnamn)} | Förslag på ny hemsida</title>
<meta name="claude:search" content="Förslag på ny hemsida för ${esc(kortnamn)}, gjord av CorFix. Företagssida med stor bild, tjänster, om oss och kontakt i företagets egna färger.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=${[...new Set([fDisp, fText])].join("&family=")}&display=swap" rel="stylesheet">
<script>if(!matchMedia('(prefers-reduced-motion:reduce)').matches)document.documentElement.className='js'</script>
<style>
:root{color-scheme:light;--a:${accent};--ai:${accentInk};--on:${onAccent};--bg:#fff;--ton:color-mix(in srgb,var(--a) 9%,#fff);--ink:color-mix(in srgb,var(--a) 14%,#161616);--mut:color-mix(in srgb,var(--ink) 74%,#fff);--line:color-mix(in srgb,var(--ink) 18%,#fff);--fd:"${nDisp}",${stil.typ === T.hantverk ? '"Arial Narrow",sans-serif' : 'Georgia,serif'};--r:${{ kontor: '3px', hantverk: '0px', salong: '2px', mat: '10px' }[L]}}
*{box-sizing:border-box;min-width:0}
html{scroll-behavior:smooth;scroll-padding-top:90px}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 "${nText}",system-ui,sans-serif;overflow-x:clip}
h1,h2,h3{font-family:var(--fd);font-weight:${vikt};letter-spacing:${sparr};line-height:${rad};margin:0;text-wrap:balance}
h1{font-size:clamp(42px,${stil.typ === T.hantverk ? '7.4vw,104px' : '6vw,82px'})}
h2{font-size:clamp(34px,4.4vw,${stil.typ === T.hantverk ? 68 : 56}px)}
h3{font-size:${stil.typ === T.hantverk ? 30 : 25}px;line-height:1.12}
p{margin:0}a{color:inherit;text-decoration:none}a:focus-visible{outline:3px solid var(--ai);outline-offset:3px}
.in{max-width:1240px;margin:0 auto;padding-inline:max(5vw,20px)}
section{padding-block:clamp(64px,9vw,120px)}
.btn{display:inline-flex;align-items:center;min-height:50px;padding:0 24px;border-radius:var(--r);font-weight:600;background:var(--a);color:var(--on);transition:filter .2s}
.btn:hover{filter:brightness(.9)}.btn.inv{background:var(--on);color:${onAccent === '#fff' ? 'var(--ink)' : '#fff'}}
.txt{font-weight:600;text-decoration:underline;text-underline-offset:5px;text-decoration-thickness:2px}
.act{display:flex;flex-wrap:wrap;align-items:center;gap:14px 26px}
.lead{font-size:clamp(18px,1.6vw,21px);max-width:44ch}
.ph{margin:0;overflow:hidden;position:relative;background:var(--ton)}
.ph img{display:block;width:100%;height:100%;object-fit:cover}
.ex::after{content:'Exempelbild';position:absolute;right:10px;bottom:10px;font-size:12px;line-height:1;color:#fff;background:rgba(0,0,0,.6);padding:5px 8px}
.dt{display:inline-block;vertical-align:middle;font:600 12px/1 "${nText}",sans-serif;letter-spacing:0;padding:4px 7px;background:#fff3c4;color:#4a3800;white-space:nowrap}
.demo-txt{opacity:.8}
.info{background:var(--ton);font-size:13.5px;line-height:1.4}.info .in{padding-block:8px}.info a{text-decoration:underline}
nav{position:sticky;top:0;z-index:9;background:#fff;border-bottom:1px solid var(--line)}
nav .in{display:flex;align-items:center;gap:30px;height:76px}
.logo{margin-right:auto;font:${vikt} 27px/1 var(--fd)}.logo img{display:block;height:50px;max-width:190px;object-fit:contain}
.nl{display:flex;gap:28px}.nl a:hover{text-decoration:underline;text-underline-offset:6px}
nav .btn{min-height:44px;padding-inline:18px}
@media(max-width:820px){.nl{display:none}nav .in{height:66px}.logo{font-size:23px}nav .btn{font-size:15px;padding-inline:14px}}
/* Öppning: allt väntar tills bilden är laddad (klassen go) */
.js .hero:not(.go) *{animation-play-state:paused!important}
.o{display:inline-block;overflow:hidden;vertical-align:top;padding:.16em .04em .14em 0;margin:-.16em -.04em -.14em 0}.o>span{display:inline-block}
.js .o>span{animation:upp 1s cubic-bezier(.2,.9,.2,1) calc(var(--i)*.09s + .55s) both}@keyframes upp{from{transform:translateY(115%) rotate(6deg)}}
.js .hero .lead,.js .hero .act{animation:in .9s 1.15s both}.js .hero .act{animation-delay:1.35s}@keyframes in{from{opacity:0;transform:translateY(22px)}}
.js .hero .ph img{scale:1.1;will-change:translate}
.fx{display:none;position:absolute;inset:0;z-index:1;pointer-events:none;overflow:hidden;--cv:${{ kontor: '#fff', hantverk: 'var(--a)', salong: 'var(--a)', mat: 'var(--ink)' }[L]}}.js .fx{display:block}.fx i{position:absolute}
.hero .ex::after{z-index:3}
${{
papper: '',
rida: `.fx i{inset:0;background:var(--a);animation:ri 1.25s cubic-bezier(.76,0,.2,1) .2s both}.fx i:nth-child(1){background:color-mix(in srgb,var(--a) 22%,#fff);animation-delay:.56s}.fx i:nth-child(2){background:color-mix(in srgb,var(--a) 58%,#fff);animation-delay:.38s}@keyframes ri{to{transform:translateX(101%)}}`,
roll: `.fx i{left:calc(var(--i)*20%);width:calc(20% + 1px);top:0;height:100%}.fx i::before,.fx i::after{content:'';position:absolute;inset:0}.fx i::before{background:#e8e4dd;animation:puts 1.5s steps(1) calc(var(--i)*.22s + .2s) both}.fx i::after{background:linear-gradient(90deg,rgba(0,0,0,.1),transparent 12%,transparent 88%,rgba(255,255,255,.18)),var(--a);animation:rl 1.5s cubic-bezier(.65,0,.35,1) calc(var(--i)*.22s + .2s) both}
.fx i:nth-child(even)::after{animation-name:rl2}@keyframes puts{50%,100%{opacity:0}}@keyframes rl{0%{clip-path:inset(0 0 100% 0)}50%{clip-path:inset(0)}100%{clip-path:inset(100% 0 0 0)}}@keyframes rl2{0%{clip-path:inset(100% 0 0 0)}50%{clip-path:inset(0)}100%{clip-path:inset(0 0 100% 0)}}`,
tegel: `.fx i{width:25.2%;height:12.7%;background:var(--a);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--a) 78%,#000);animation:tg .8s cubic-bezier(.5,0,.8,.4) calc(var(--d) + .35s) both}@keyframes tg{to{transform:translateY(260px) rotate(var(--v));opacity:0}}`,
vatten: `.fx svg{position:absolute;left:0;top:-18%;width:100%;height:140%;animation:vt 2.6s cubic-bezier(.6,0,.3,1) .25s both}.fx path{fill:var(--a);animation:vg 1.3s linear infinite}.fx .v2{opacity:.45;animation-duration:1.9s;animation-direction:reverse}@keyframes vt{to{transform:translateY(86%)}}@keyframes vg{to{transform:translateX(-50px)}}`,
tvatt: `.fx .lodder{inset:0;background:radial-gradient(circle at 30% 40%,#fff9 0 14px,transparent 15px) 0 0/74px 66px,radial-gradient(circle at 70% 60%,#fff7 0 22px,transparent 23px) 20px 10px/112px 98px,radial-gradient(circle,#fff8 0 7px,transparent 8px) 0 0/43px 51px,rgba(255,255,255,.42);backdrop-filter:blur(13px);-webkit-backdrop-filter:blur(13px);animation:tv 1.9s cubic-bezier(.6,0,.3,1) .5s both}@keyframes tv{from{clip-path:polygon(-20% 0,100% 0,100% 100%,-40% 100%)}to{clip-path:polygon(125% 0,125% 0,125% 100%,105% 100%)}}
.fx .blad{top:-5%;height:110%;width:12px;background:var(--ink);transform:skewX(-9deg);animation:bl 1.9s cubic-bezier(.6,0,.3,1) .5s both}@keyframes bl{from{left:-30%}to{left:115%}}`,
snitt: `.fx i{inset:0;background:var(--cv);animation:sn 1.2s cubic-bezier(.75,0,.2,1) .85s both;clip-path:polygon(0 0,64.2% 0,36.2% 100%,0 100%);--x:-70%}.fx i+i{clip-path:polygon(64% 0,100% 0,100% 100%,36% 100%);--x:70%}@keyframes sn{to{transform:translateX(var(--x));opacity:0}}.fx svg{position:absolute;inset:0;width:100%;height:100%;animation:bort .2s .95s both}.fx path{fill:none;stroke:#fff;stroke-width:3;vector-effect:non-scaling-stroke;stroke-dasharray:1;animation:kl .6s .3s ease-in both}@keyframes kl{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}@keyframes bort{to{opacity:0}}`,
cirkel: `.js .hero .ph img{animation:ck 1.9s cubic-bezier(.6,0,.2,1) .2s both}@keyframes ck{0%{clip-path:circle(0)}45%,55%{clip-path:circle(24%)}100%{clip-path:circle(75%)}}`,
dorr: `.fx i{top:0;width:50.2%;height:100%;left:0;background:var(--cv);animation:do 1.5s cubic-bezier(.75,0,.2,1) .4s both;--x:-101%}.fx i+i{left:auto;right:0;--x:101%}@keyframes do{to{transform:translateX(var(--x))}}`,
anga: `.fx i{top:0;width:50.2%;height:100%;left:0;background:var(--cv);animation:do 1.5s cubic-bezier(.75,0,.2,1) .3s both;--x:-101%}.fx i+i{left:auto;right:0;--x:101%}@keyframes do{to{transform:translateX(var(--x))}}
.fx b{position:absolute;bottom:-12%;left:56%;width:90px;height:46%;border-radius:50%;background:#fff;filter:blur(30px);opacity:0;animation:ag 7s ease-in-out 1.4s infinite}.fx b:nth-of-type(2){left:68%;animation-delay:3.2s}.fx b:nth-of-type(3){left:80%;animation-delay:2.2s}.fx b:nth-of-type(4){left:62%;animation-delay:5s}@keyframes ag{20%{opacity:.3}60%{transform:translate(38px,-110%) scaleX(1.8) rotate(10deg);opacity:.2}100%{transform:translate(-26px,-200%) scaleX(2.6) rotate(-8deg);opacity:0}}`,
ljus: `.js .hero .ph img{animation:tand 2s cubic-bezier(.4,0,.2,1) .4s both}@keyframes tand{from{filter:brightness(.06)}to{filter:brightness(1)}}`,
stral: `@property --sx{syntax:'<percentage>';inherits:true;initial-value:-30%}.fx i{inset:0;background:radial-gradient(ellipse 24% 34% at var(--sx) 52%,transparent 20%,transparent 45%,rgba(6,6,8,.95));animation:sl 2.3s cubic-bezier(.4,0,.3,1) .3s both}@keyframes sl{0%{--sx:-30%;opacity:1}75%{--sx:70%;opacity:1}100%{--sx:70%;opacity:0}}`
}[FX]}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}html{scroll-behavior:auto}}
${{
kontor: `.hero{padding:0;background:var(--a);color:var(--on);overflow:hidden}.hero .in{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(24px,5vw,80px);align-items:center;min-height:min(700px,calc(100svh - 112px));padding-block:clamp(40px,5vw,70px)}
.ht{display:grid;gap:26px}h1{font-size:clamp(40px,5vw,72px)}
.hog{width:100%;max-width:62svh;justify-self:end;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(10px,1.4vw,20px)}
.lapp{position:relative;aspect-ratio:4/5;background:#fff;color:#1c1c1c;padding:13% 12%;font-size:clamp(11.5px,1.15vw,16px);font-weight:600;line-height:1.1;box-shadow:0 10px 24px -14px rgba(0,0,0,.5)}
.lapp u{display:block;height:5px;margin-top:9%;background:#dedede}.lapp u:first-of-type{margin-top:18%}.lapp u:nth-of-type(2){width:72%}.lapp u:nth-of-type(3){width:86%}
.lapp svg{position:absolute;right:9%;bottom:8%;width:27%;border-radius:50%;background:var(--a);color:var(--on)}.lapp path{fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1}
.js .lapp{will-change:transform;animation:sort 2.9s calc(var(--i)*.045s + .15s) both}
@keyframes sort{0%{transform:translate(calc(var(--x)*2.2),calc(var(--y)*1.4 - 130vh)) rotate(calc(var(--r)*3));animation-timing-function:cubic-bezier(.2,.8,.3,1)}34%,50%{transform:translate(var(--x),var(--y)) rotate(var(--r));animation-timing-function:cubic-bezier(.7,0,.15,1)}100%{transform:none}}
.js .lapp svg{animation:bock .5s cubic-bezier(.3,1.5,.5,1) calc(var(--i)*.09s + 2.9s) both}@keyframes bock{from{transform:scale(0)}}.js .lapp path{animation:dra .35s calc(var(--i)*.09s + 3.1s) both}@keyframes dra{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@media(max-width:820px){.hero .in{grid-template-columns:1fr;gap:38px;min-height:0}.hog{gap:10px;max-width:none}}`,
hantverk: `.hero{padding:0;display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);min-height:min(720px,calc(100svh - 112px));background:var(--a);color:var(--on)}
.ht{display:grid;align-content:end;gap:26px;padding:clamp(36px,5vw,72px) clamp(24px,4vw,64px) clamp(36px,5vw,72px) max(5vw,calc((100vw - 1240px)/2 + 62px))}
@media(max-width:820px){.hero{grid-template-columns:1fr;min-height:0}.hero .ph{height:46vw;min-height:220px;order:-1}.ht{padding:32px 20px 40px}}`,
salong: `.hero{padding:0;background:var(--ton)}.hero .in{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:clamp(32px,7vw,110px);align-items:center;padding-block:clamp(36px,5vw,72px)}
.hero .ph{height:min(640px,74vh);border-radius:999px 999px 0 0}.ht{display:grid;gap:28px;justify-items:start}
@media(max-width:820px){.hero .in{grid-template-columns:1fr}.hero .ph{height:88vw;max-height:460px;width:min(100%,340px);margin-inline:auto}}`,
mat: `.hero{padding:0;position:relative;display:grid;align-items:end;min-height:min(740px,calc(100svh - 112px));color:#fff;background:var(--ink)}
.hero .ph{position:absolute;inset:0}.hero .ph::before{content:'';position:absolute;inset:0;z-index:1;background:linear-gradient(transparent 5%,rgba(0,0,0,.78) 88%)}
.hero .ex::after{top:12px;bottom:auto;z-index:2}.hero .in{position:relative;z-index:2;width:100%;padding-block:120px clamp(36px,5vw,64px)}
.ht{display:grid;gap:22px;max-width:820px}`
}[L]}
${rutor ? `.tj .g{margin-top:clamp(28px,4vw,52px)}.kort{position:sticky;top:96px;padding-bottom:22px}
.kort>div{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);height:min(580px,calc(100svh - 150px));background:var(--ton);border-radius:var(--r);overflow:hidden;transform-origin:50% 0;will-change:transform}
.kort:nth-child(3n+2)>div{background:var(--a);color:var(--on)}.kort:nth-child(3n)>div{background:var(--ink);color:#fff}
.kort:not(:last-child){margin-bottom:14svh}.kort .t{align-self:start;padding:clamp(24px,4vw,56px)}.kort h3{font-size:clamp(34px,4.6vw,${stil.typ === T.hantverk ? 76 : 58}px);line-height:1;margin-bottom:14px}.kort p{font-size:18px;max-width:34ch}
.js .kort img{transform:scale(1.22);transition:transform 1.5s cubic-bezier(.2,.8,.2,1)}.js .kort.syns img{transform:none}
@media(max-width:820px){.kort{top:82px}.kort>div{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) auto;grid-template-rows:auto minmax(0,1fr);height:min(540px,calc(100svh - 130px))}}`
: bok ? `.bok{list-style:none;margin:clamp(28px,4vw,52px) 0 0;padding:0}.bok li{position:relative;border-top:1px solid var(--line)}.bok li:last-child{border-bottom:1px solid var(--line)}
.bok li::before{content:'';position:absolute;inset:0;background:var(--a);transform:scaleX(0);transform-origin:0 50%;transition:transform .6s cubic-bezier(.7,0,.15,1)}.bok li.pa::before{transform:none}
.bok .in{position:relative;display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:8px 40px;align-items:center;padding-block:clamp(24px,3.2vw,46px);transition:color .4s}.bok li.pa .in{color:var(--on)}
.bok h3{font-size:clamp(29px,4vw,56px);line-height:1.05}.bok p{font-size:18px}@media(max-width:820px){.bok .in{grid-template-columns:1fr}}`
: `.tj .g{display:grid;grid-template-columns:${L === 'salong' ? 'minmax(0,7fr) minmax(0,5fr)' : 'minmax(0,5fr) minmax(0,7fr)'};gap:clamp(24px,6vw,90px);align-items:start;margin-top:clamp(28px,4vw,52px)}
.tj.salong .s{order:2}.s{position:sticky;top:110px;height:min(600px,calc(100vh - 170px))}.s .ph{position:absolute;inset:0;border-radius:var(--r);opacity:0;will-change:opacity}.s .ph.sedd{opacity:1}
.tj ul{list-style:none;margin:0;padding:0}.tj li{padding-block:clamp(26px,3.4vw,44px);border-top:1px solid var(--line);color:var(--mut);transition:color .4s}.tj li:last-child{border-bottom:1px solid var(--line)}
.tj li h3{font-size:clamp(28px,3.6vw,46px);margin-bottom:8px;transition:transform .6s cubic-bezier(.2,.8,.2,1)}.tj li.pa{color:var(--ink)}.tj li.pa h3{color:var(--ai);transform:translateX(14px)}
@media(max-width:820px){.tj .g{grid-template-columns:1fr}.tj.salong .s{order:0}.s{top:66px;height:36svh;z-index:2;margin-inline:-20px}.s .ph{border-radius:0}}`}
.om{background:var(--ton)}.om .in{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(32px,6vw,90px);align-items:center}
.om .ph{aspect-ratio:5/4;border-radius:var(--r);}.js .om .ph{clip-path:inset(22%);transition:clip-path 1.3s cubic-bezier(.7,0,.15,1)}.js .om .ph.syns{clip-path:inset(0)}.om .lead{font-size:clamp(22px,2.3vw,32px);line-height:1.4;max-width:none}.js .om .lead span.l{opacity:.18;transition:opacity .35s}.js .om .lead span.l.pa{opacity:1}.om .t{display:grid;gap:22px}.om ul{margin:0;padding-left:20px;display:grid;gap:6px}.om li::marker{color:var(--ai)}
.kt{background:var(--a);color:var(--on);}.js .kt{clip-path:inset(0 12%);transition:clip-path 1.1s cubic-bezier(.7,0,.15,1)}.js .kt.syns{clip-path:inset(0)}.nr{display:block;font:${vikt} clamp(40px,7.2vw,112px)/1.05 var(--fd);letter-spacing:${sparr};margin-bottom:clamp(28px,4vw,56px);white-space:nowrap}.js .nr span{display:inline-block;transition:transform .7s cubic-bezier(.2,.9,.2,1) calc(var(--i)*35ms),opacity .4s calc(var(--i)*35ms)}.js .nr:not(.pa) span{transform:translateY(60%) rotate(12deg);opacity:0}.kt h2{margin-bottom:12px;font-size:clamp(26px,2.6vw,36px)}
dl{margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:22px 30px}dd{margin:0;font-weight:600;white-space:pre-line;overflow-wrap:anywhere}
footer{padding-block:26px;font-size:14px;color:var(--mut)}footer .in{display:flex;flex-wrap:wrap;gap:6px 24px;justify-content:space-between}footer a{text-decoration:underline}
@media(max-width:820px){.om .in{grid-template-columns:1fr}}
</style>
</head>
<body id="top">
<div class="info"><div class="in">Demo hemsida till ${esc(kortnamn)}, gjord av <a href="https://corfix.se">CorFix</a>. Inte deras officiella sida.</div></div>
<nav><div class="in">
  <a class="logo" href="#top" data-alt="${esc(esc(kortnamn))}">${logo ? `<img src="${esc(logo)}" alt="${esc(kortnamn)}" onerror="this.parentNode.innerHTML=this.parentNode.dataset.alt">` : esc(kortnamn)}</a>
  <div class="nl"><a href="#tjanster">Tjänster</a><a href="#om">Om oss</a><a href="#kontakt">Kontakt</a></div>
  ${tel ? `<a class="btn" href="tel:${esc(telHref)}">Ring oss</a>` : `<a class="btn" href="#kontakt">Kontakta oss</a>`}
</div></nav>
${(() => {
    const h1 = `<h1>${ordvis(rubrik)}</h1>`;
    const lead = `<p class="lead">${txt(d.intro, `En mening om vad ${kortnamn} gör.`)}</p>`;
    const act = c => `<div class="act">${ring(c)}<a class="txt" href="#tjanster">Se våra tjänster</a></div>`;
    const f = foto(bilder[0], 'm', kortnamn).replace('</figure>', fx + '</figure>');
    if (bok) {
      const lappar = [['Kvitto', 40, 30, -24], ['Faktura', -20, 90, 17], ['Lön', -90, 20, 31], ['Moms', 90, -20, 12], ['Kvitto', 15, 25, -38], ['Faktura', -70, -60, -15], ['Bokslut', 60, -90, 26], ['Kvitto', -45, -40, 9], ['Skatt', -80, -80, -29]];
      return `<header class="hero"><div class="in"><div class="ht">${h1}${lead}${act('inv')}</div><div class="hog" aria-hidden="true">${lappar.map(([n, x, y, v], i) => `<div class="lapp" style="--i:${i};--x:${x}%;--y:${y}%;--r:${v}deg">${n}<u></u><u></u><u></u><svg viewBox="0 0 24 24"><path pathLength="1" d="M7 12.5l3.4 3.4L17 9"/></svg></div>`).join('')}</div></div></header>`;
    }
    if (L === 'hantverk') return `<header class="hero"><div class="ht">${h1}${lead}${act('inv')}</div>${f}</header>`;
    if (L === 'salong') return `<header class="hero"><div class="in">${f}<div class="ht">${h1}${lead}${act('')}</div></div></header>`;
    return `<header class="hero">${f}<div class="in"><div class="ht">${h1}${lead}${act('')}</div></div></header>`;
  })()}
${bok ? `<section class="tj bokf" id="tjanster"><div class="in"><h2>Det här hjälper vi till med</h2></div><ul class="bok">${tjListor.map((t, i) => `<li${i ? '' : ' class="pa"'}><div class="in">${tjText(t)}</div></li>`).join('')}</ul></section>` : `<section class="tj ${L}" id="tjanster"><div class="in">
<h2>${L === 'kontor' ? 'Det här hjälper vi till med' : 'Det här gör vi'}</h2>
${rutor ? `<div class="g">${tjListor.map((t, i) => `<div class="kort"><div><div class="t">${tjText(t)}</div>${foto(bilder[4 + i], '', t.namn)}</div></div>`).join('')}</div>`
    : `<div class="g"><div class="s">${tjListor.map((t, i) => foto(bilder[4 + i], i ? 'm' : 'm sedd', t.namn)).join('')}</div><ul>${tjListor.map((t, i) => `<li${i ? '' : ' class="pa"'}>${tjText(t)}</li>`).join('')}</ul></div>`}
</div></section>`}
<section class="om" id="om"><div class="in">
  <div class="t"><h2>Om ${esc(kortnamn)}</h2><p class="lead">${d.om ? esc(d.om).split(/\s+/).map(w => `<span class="l">${w}</span>`).join(' ') : txt('', `Några rader om ${kortnamn} och vad ni är bäst på.`)}</p>${fordelar.length ? `<ul>${fordelar.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}</div>
  ${foto(bok && egna.length ? bilder[0] : bilder[3], '', kortnamn)}
</div></section>
${steg.length ? `<section class="tj"><div class="in" style="display:block"><h2>Så går det till</h2><ol>${steg.map(s => `<li style="display:list-item"><h3>${esc(s.namn)}</h3><p>${esc(s.text || '')}</p></li>`).join('')}</ol></div></section>` : ''}
<section class="kt" id="kontakt"><div class="in"><h2>Kontakta oss</h2>
  ${tel ? `<a class="nr" href="tel:${esc(telHref)}" aria-label="Ring ${esc(tel)}">${[...tel].map((c, i) => `<span style="--i:${i}">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('')}</a>` : `<p style="margin-bottom:40px">${ring('inv')}</p>`}
  <dl>${[tel ? '' : ['Telefon', '', 'Ert telefonnummer'], ['E-post', d.epost, 'Er e-postadress'], ['Adress', d.adress, 'Er adress'], ['Öppettider', d.oppettider, 'Era öppettider']].filter(Boolean).map(([n, v, demo]) => `<div><dt>${n}</dt><dd>${v ? esc(v) : `${demo} ${DT}`}</dd></div>`).join('')}</dl>
</div></section>
<footer><div class="in"><span>© ${new Date().getFullYear()} ${esc(d.foretag)}</span><span>Demo gjord av <a href="https://corfix.se">CorFix</a>.${(logo || egna.length) ? ' Logga och egna bilder visas från företagets hemsida.' : ''}${allaEgna ? '' : (STOCK[d.bildkategori] ? ' Exempelbilder från Unsplash.' : '')}</span></div></footer>
<script>{
  // Egna bilder som inte går att visa byts mot en branschbild
  const byt = im => { if (!im.dataset.fb) return; im.src = im.dataset.fb; im.removeAttribute('data-fb'); im.parentNode.classList.add('ex'); };
  document.querySelectorAll('img[data-fb]').forEach(im => {
    const ok = () => im.complete && im.naturalWidth > 40;
    if (im.complete && !ok()) byt(im);
    im.addEventListener('error', () => byt(im));
    im.addEventListener('load', () => { if (!ok()) byt(im); });
    setTimeout(() => { if (im.dataset.fb && !ok() && im.getBoundingClientRect().top < innerHeight * 2) byt(im); }, 8000);
  });
  const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)], klam = x => Math.max(0, Math.min(1, x));
  const rorelse = document.documentElement.classList.contains('js'), hero = $('.hero'), hb = $('.hero .ph'), hi = $('.hero img');
  // Starta öppningen när bilden finns, senast efter 2,5 sekunder
  const start = () => hero.classList.add('go');
  if (!hi || hi.complete) start(); else { hi.addEventListener('load', start); hi.addEventListener('error', start); setTimeout(start, 2500); }
  // Tjänstelista: raden i fokus markeras, och byter bild om det finns bilder. Nya bilden tonas in ovanpå den förra.
  const rader = $$('.bok li,.tj.salong li'), bilder = $$('.s .ph'); let nu = 0, lager = 1;
  const visa = i => {
    if (i === nu) return;
    rader[nu].classList.remove('pa'); rader[i].classList.add('pa'); nu = i;
    const b = bilder[i]; if (!b) return;
    b.style.zIndex = ++lager; b.classList.add('sedd');
    if (rorelse) b.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' });
  };
  rader.forEach((l, i) => l.addEventListener('pointerenter', e => e.pointerType === 'mouse' && visa(i)));
  const kort = $$('.kort'), lys = $$('.l'), omt = $('.om .lead'), mus = matchMedia('(hover:hover) and (min-width:821px)').matches;
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { const m = { om: $('.om .ph'), kontakt: $('.kt') }[e.target.id] || e.target; m.classList.add('syns'); if (e.target.id === 'kontakt') setTimeout(() => $('.nr') && $('.nr').classList.add('pa'), 450); io.unobserve(e.target); } }), { threshold: .22 });
  [...kort, $('#om'), $('#kontakt')].forEach(e => io.observe(e));
  let vantar = 0, senast = -1;
  const rita = () => {
    vantar = 0; const H = innerHeight, y = scrollY;
    if (rader.length && senast !== y && senast >= 0) { const m = H * (innerWidth > 820 ? .48 : .66); let b = 0, d = 1e9; rader.forEach((l, i) => { const r = l.getBoundingClientRect(), a = Math.abs(r.top + r.height / 2 - m); if (a < d) { d = a; b = i; } }); visa(b); }
    senast = y;
    if (!rorelse) return;
    // Bara förflyttning och skala per bildruta, och bara på dator, så att skrollen flyter
    if (mus && hi && y < H) hi.style.translate = '0 ' + (y * .07).toFixed(1) + 'px';
    if (mus) kort.forEach((k, i) => { const n = kort[i + 1]; if (!n) return; const a = k.getBoundingClientRect(), t = klam(1 - (n.getBoundingClientRect().top - a.top) / a.height); k.firstElementChild.style.transform = 'scale(' + (1 - t * .06).toFixed(4) + ')'; });
    const n = y + H > document.documentElement.scrollHeight - 4 ? 1e4 : klam((H * .88 - omt.getBoundingClientRect().top) / (H * .42)) * lys.length; lys.forEach((l, i) => l.classList.toggle('pa', i < n));
  };
  const be = () => { if (!vantar) vantar = requestAnimationFrame(rita); };
  addEventListener('scroll', be, { passive: true }); addEventListener('resize', be); rita();
}</script>
</body>
</html>
`;

  const dir = path.join(outDir, slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  console.log(path.join(dir, 'index.html'), Math.round(html.length / 1024) + ' kB');
}
main().catch(e => { console.error(e.message); process.exit(1); });
