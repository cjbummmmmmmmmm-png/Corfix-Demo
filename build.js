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

async function main() {
  if (!d.foretag) throw new Error('Fältet "foretag" saknas');
  const slug = d.slug || slugify(d.foretag);
  const accent = /^#[0-9a-f]{6}$/i.test(d.farg || '') ? d.farg : '#2546f0';
  const lum = h => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const onAccent = lum(accent) > .45 ? '#111' : '#fff';
  // Mörkare version av färgen för text på ljus bakgrund om färgen är för ljus
  const accentInk = lum(accent) > .35 ? `color-mix(in srgb,${accent} 55%,#000)` : accent;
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
  const stock = STOCK[kat].map(id => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1400&q=75`);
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

  const farg2 = /^#[0-9a-f]{6}$/i.test(d.farg2 || '') ? d.farg2 : `color-mix(in srgb,${accent} 35%,#fff)`;
  const ord = String(d.rubrik || [d.bransch, ort].filter(Boolean).join(' i ') || kortnamn).split(/\s+/);
  const hlFran = ord.length > 3 ? ord.length - 1 : ord.length; // sista ordet markeras
  const rubrik = ord.map((w, i) => `<span class="w${i >= hlFran ? ' hl' : ''}"><span style="--i:${i}">${esc(w)}</span></span>`).join(' ');
  const spokrader = [kortnamn, tjListor.map(t => t.namn).join(' · '), d.bransch || kortnamn, kortnamn].map(t => `<span>${esc(t)} · ${esc(t)} · ${esc(t)}</span>`).join('');
  const band = [...tjListor.map(t => t.namn), ort].filter(Boolean);

  const html = `<!DOCTYPE html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(kortnamn)} | Förslag på ny hemsida</title>
<meta name="claude:search" content="Förslag på ny hemsida för ${esc(kortnamn)}, gjord av CorFix. Luftig vit företagssida med stora konturord i bakgrunden, bildkort, rullande band, tjänstekort, arbetsgång, om oss och kontakt, med mjuka animationer.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600..800&family=Figtree:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
/* VOICE: luftig, modern och självsäker, i samma stil som Utspring.
   IDEA: företagets namn och tjänster som stora konturord som glider bakom allt.
   PICTURE: tre bildkort i solfjäder under rubriken, mjukt färgsken i företagets färg.
   COLOUR and TYPE: vit grund, företagets färg plus en ljusare markeringsfärg. Bricolage Grotesque + Figtree.
   LAYOUT: centrerad hero, snett band, tjänstekort, tidslinje, om oss, omdömen, kontakt. */
:root{color-scheme:light;--a:${accent};--ai:${accentInk};--on:${onAccent};--b:${farg2};--bg:#fff;--sf:color-mix(in srgb,var(--a) 5%,#f6f7fa);--sf2:color-mix(in srgb,var(--a) 12%,#fff);--ink:#0d1424;--mut:#5d6577;--line:#e3e7ef;--sh:0 24px 48px -24px rgba(13,20,36,.3);--e:cubic-bezier(.2,.8,.2,1);--sp:cubic-bezier(.34,1.56,.64,1);--fd:"Bricolage Grotesque","Arial Black",system-ui,sans-serif}
*{box-sizing:border-box;min-width:0}
html{scroll-behavior:smooth;scroll-padding-top:130px;overflow-x:clip}
body{margin:0;background:var(--bg);color:var(--ink);font:16.5px/1.55 Figtree,system-ui,sans-serif;-webkit-font-smoothing:antialiased;overflow-x:clip}
h1,h2,h3{font-family:var(--fd);margin:0;text-wrap:balance}
h2{font-weight:800;font-size:clamp(38px,5.4vw,68px);line-height:.95;letter-spacing:-.045em}
a{color:inherit;text-decoration:none}
.wrap{max-width:1180px;margin:0 auto;padding:0 max(5vw,18px)}
.band{padding:clamp(72px,10vw,130px) 0}
.kick{display:inline-block;font-weight:700;color:var(--ai);margin-bottom:12px}
.btn{position:relative;overflow:hidden;isolation:isolate;display:inline-flex;align-items:center;gap:8px;padding:15px 26px;border-radius:999px;font-weight:700;transition:transform .4s var(--sp),box-shadow .3s;white-space:nowrap}
.btn::after{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(110deg,transparent 30%,rgba(255,255,255,.45) 50%,transparent 70%);transform:translateX(-130%);transition:transform .8s var(--e)}
.btn:hover{transform:translateY(-3px)}.btn:hover::after{transform:translateX(130%)}
.btn.p{background:var(--a);color:var(--on);box-shadow:0 14px 30px -14px var(--a)}
.btn.g{background:var(--sf2)}
.btn .ar{transition:transform .35s var(--sp)}.btn:hover .ar{transform:translateX(4px)}
.ph{margin:0;overflow:hidden;background:var(--sf2);position:relative}
.ph img{display:block;width:100%;height:100%;object-fit:cover}
.ex::after{content:'Exempelbild';position:absolute;left:10px;bottom:10px;font:600 11px Figtree,sans-serif;color:#fff;background:rgba(0,0,0,.45);padding:3px 8px;border-radius:999px}
.dt{display:inline-block;vertical-align:middle;font:700 10.5px/1 Figtree,sans-serif;letter-spacing:.04em;text-transform:uppercase;padding:5px 9px;border-radius:999px;background:#ffe27a;color:#4a3800;white-space:nowrap}
.demo-txt{opacity:.75}
.rv{transition:translate .9s var(--e),opacity .9s var(--e),scale .9s var(--e)}
.rv.pre{translate:0 40px;opacity:.1;scale:.98}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}.rv.pre{translate:none;opacity:1;scale:1}}
</style>
</head>
<body>

<style>
.hdr{position:sticky;top:0;z-index:20}
.top{background:var(--ink);color:#fff;font-size:14px;line-height:1.3}
.top .wrap{display:flex;align-items:center;justify-content:center;gap:10px 16px;flex-wrap:wrap;min-height:44px;padding-block:7px;text-align:center}
.top .lbl{display:inline-flex;align-items:center;gap:8px;font-weight:600}
.top .lbl::before{content:'';width:9px;height:9px;border-radius:50%;background:#ffe27a;flex:none;box-shadow:0 0 0 0 #ffe27a;animation:pu 2s infinite}
.top b{color:#ffe27a}
.top .by{color:#c9cfdb}.top .by a{color:#fff;font-weight:700;text-decoration:underline}
.top .dt{font-size:10px}
.top .sm{display:none}
@media(max-width:640px){.top{font-size:13px}.top .wrap{gap:2px 10px;padding-block:6px}.top .dtl,.top .lg{display:none}.top .sm{display:inline}.top .by{font-size:12.5px}}
nav{background:color-mix(in srgb,#fff 82%,transparent);backdrop-filter:saturate(1.6) blur(18px);border-bottom:1px solid transparent;transition:border-color .3s,box-shadow .3s}
nav.sc{border-color:var(--line);box-shadow:0 10px 30px -24px rgba(13,20,36,.4)}
nav .wrap{display:flex;align-items:center;gap:16px;height:70px}
.logo{display:flex;align-items:center;gap:10px;margin-right:auto;font:800 22px/1 var(--fd);letter-spacing:-.04em}
.logo i{display:grid;place-items:center;width:40px;height:40px;border-radius:13px;background:var(--a);color:var(--on);font-style:normal;font-size:16px;transition:transform .55s var(--sp)}
.logo:hover i{transform:rotate(-12deg) translateY(-3px)}
.logo img{height:42px;width:auto;max-width:180px;object-fit:contain}
.nl{display:flex;gap:2px}
.nl a{padding:8px 14px;border-radius:999px;font-weight:600;font-size:15px;color:var(--mut);transition:background .25s,color .25s}
.nl a:hover{background:var(--sf);color:var(--ink)}
nav .btn{padding:11px 18px;font-size:15px}
@media(max-width:820px){.nl,.nr{display:none}}
</style>
<div class="hdr" id="hdr">
<div class="top"><div class="wrap"><span class="lbl">Demo hemsida till&nbsp;<b>${esc(kortnamn)}</b></span><span class="by">Gjord av CorFix, inte deras officiella sida. <a href="https://corfix.se">corfix.se</a></span><span class="dtl"><span class="dt">Demotext</span> = fylls i av er</span></div></div>
<nav id="nav"><div class="wrap">
  <a class="logo" href="#top" data-alt="${esc(`<i>${esc(initialer)}</i>${esc(kortnamn)}`)}">${logo ? `<img src="${esc(logo)}" alt="${esc(kortnamn)}" onerror="this.parentNode.innerHTML=this.parentNode.dataset.alt">` : `<i>${esc(initialer)}</i>${esc(kortnamn)}`}</a>
  <div class="nl"><a href="#tjanster">Tjänster</a><a href="#om">Om oss</a><a href="#kontakt">Kontakt</a></div>
  ${tel ? `<a class="btn p" href="tel:${esc(telHref)}">Ring<span class="nr"> ${esc(tel)}</span></a>` : `<a class="btn p" href="#kontakt">Kontakta oss</a>`}
</div></nav>
</div>

<style>
.hero{position:relative;overflow:hidden;min-height:calc(100svh - var(--hh,114px));display:flex;flex-direction:column;justify-content:center;padding:clamp(16px,3.5svh,56px) 0 clamp(24px,4.5svh,64px)}
.ghost{position:absolute;inset:0;display:grid;align-content:space-evenly;pointer-events:none;overflow:hidden}
.ghost span{font:800 clamp(72px,12vw,180px)/.95 var(--fd);letter-spacing:-.045em;white-space:nowrap;color:transparent;-webkit-text-stroke:1.5px color-mix(in srgb,var(--a) 16%,transparent);animation:drift 40s linear infinite alternate}
.ghost span:nth-child(even){animation-direction:alternate-reverse;transform:translateX(-20%)}
.ghost span:nth-child(3){color:color-mix(in srgb,var(--b) 30%,transparent);-webkit-text-stroke:0}
@keyframes drift{to{translate:-14% 0}}
.glow{position:absolute;width:min(640px,90vw);aspect-ratio:1;border-radius:50%;left:50%;top:38%;transform:translate(-50%,-50%);background:radial-gradient(circle,color-mix(in srgb,var(--b) 45%,transparent),transparent 62%);filter:blur(12px);pointer-events:none}
.glow.two{width:min(480px,80vw);left:24%;top:72%;background:radial-gradient(circle,color-mix(in srgb,var(--a) 20%,transparent),transparent 62%);animation:fl 14s ease-in-out infinite alternate}
@keyframes fl{to{transform:translate(-30%,-70%) scale(1.15)}}
.hero::after{content:'';position:absolute;inset:0;background:radial-gradient(ellipse 58% 46% at 50% 34%,#fff 30%,transparent 80%);pointer-events:none}
.hin{position:relative;z-index:1;display:grid;justify-items:center;text-align:center;gap:clamp(12px,2.4svh,24px)}
.pill{display:inline-flex;align-items:center;gap:10px;padding:8px 16px 8px 12px;border-radius:999px;background:#fff;border:1px solid var(--line);box-shadow:0 8px 20px -12px rgba(13,20,36,.22);font-weight:600;font-size:14px;animation:pop .8s var(--sp) both}
.pill b{width:10px;height:10px;border-radius:50%;background:var(--a);box-shadow:0 0 0 0 var(--a);animation:pu 2s infinite}
@keyframes pu{70%{box-shadow:0 0 0 10px transparent}100%{box-shadow:0 0 0 0 transparent}}
@keyframes pop{from{opacity:.2;transform:scale(.8) translateY(10px)}to{opacity:1;transform:none}}
h1{font-weight:800;font-size:clamp(34px,min(7vw,7.8svh),96px);line-height:.94;letter-spacing:-.05em;max-width:14ch}
.w{display:inline-block;overflow:hidden;vertical-align:top;padding-bottom:.08em;margin-bottom:-.08em}
.w>span{display:inline-block;animation:rise 1s var(--e) both;animation-delay:calc(var(--i) * 90ms + 120ms)}
@keyframes rise{from{transform:translateY(60%) rotate(4deg);opacity:.15}to{transform:none;opacity:1}}
.hl{color:var(--ai);background:linear-gradient(transparent 70%,var(--b) 70% 90%,transparent 90%) no-repeat;background-size:0% 100%;animation:mark 1s var(--e) 1s forwards}
@keyframes mark{to{background-size:100% 100%}}
.lead{font-size:clamp(16px,min(1.7vw,2.3svh),20px);color:var(--mut);max-width:40ch;margin:0;animation:fu .9s var(--e) .55s both}
.ctas{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;animation:fu .9s var(--e) .65s both}
@keyframes fu{from{opacity:.15;transform:translateY(16px)}to{opacity:1;transform:none}}
.fan{position:relative;z-index:1;display:flex;justify-content:center;align-items:flex-end;margin-top:clamp(18px,4svh,48px);height:clamp(120px,min(30vw,30svh),380px)}
.fan .ph{height:100%;width:auto;aspect-ratio:4/5;border-radius:26px;border:6px solid #fff;box-shadow:var(--sh);transition:transform .6s var(--sp);animation:fanin 1.1s var(--e) both}
.fan .f1{transform:rotate(-8deg) translate(18%,-3%);animation-delay:.75s}
.fan .f2{z-index:2;transform:translateY(-8%);animation-delay:.85s}
.fan .f3{transform:rotate(8deg) translate(-18%,-3%);animation-delay:.95s}
.fan:hover .f1{transform:rotate(-4deg) translate(6%,0)}.fan:hover .f3{transform:rotate(4deg) translate(-6%,0)}.fan:hover .f2{transform:translateY(-10%) scale(1.03)}
@keyframes fanin{from{opacity:0;translate:0 80px}to{opacity:1;translate:0 0}}
@media(max-width:600px){.fan{height:clamp(120px,46vw,260px)}.fan .f1,.fan .f3{height:84%}}
</style>
<header class="hero" id="top">
  <div class="ghost" aria-hidden="true">${spokrader}</div>
  <div class="glow"></div><div class="glow two"></div>
  <div class="wrap hin">
    <span class="pill"><b></b>${esc([d.bransch, ort].filter(Boolean).join(' i ') || kortnamn)}</span>
    <h1>${rubrik}</h1>
    <p class="lead">${txt(d.intro && (d.intro.match(/^.*?[.!?](\s|$)/) || [d.intro])[0].trim(), `En mening om vad ${kortnamn} gör.`)}</p>
    <div class="ctas">${tel ? `<a class="btn p" href="tel:${esc(telHref)}">Ring oss <span class="ar">→</span></a>` : `<a class="btn p" href="#kontakt">Kontakta oss <span class="ar">→</span></a>`}<a class="btn g" href="#tjanster">Våra tjänster</a></div>
  </div>
  <div class="fan">${[bilder[1], bilder[0], bilder[2]].map((b, i) => img(b, `f${i + 1}` + (b.egen ? '' : ' ex'), kortnamn)).join('')}</div>
</header>

<style>
.mq{background:var(--a);color:var(--on);overflow:hidden;transform:rotate(-1.2deg) scale(1.02);margin:-6px 0}
.mq .tr{display:flex;width:max-content;animation:mq 30s linear infinite}
.mq:hover .tr{animation-play-state:paused}
.mq span{display:flex;align-items:center;gap:28px;padding:16px 14px;font:800 clamp(22px,3vw,34px) var(--fd);letter-spacing:-.02em;white-space:nowrap}
.mq span::after{content:'';width:12px;height:12px;border-radius:50%;background:var(--b)}
@keyframes mq{to{transform:translateX(-50%)}}
</style>
<div class="mq" aria-hidden="true"><div class="tr">${[...band, ...band, ...band, ...band].map(t => `<span>${esc(t)}</span>`).join('')}</div></div>

<style>
.hd{display:grid;gap:4px;margin-bottom:clamp(28px,4vw,52px)}
.cats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
.cat{--rx:0deg;--ry:0deg;position:relative;overflow:hidden;display:grid;gap:18px;padding:28px;border-radius:28px;background:#fff;border:1px solid var(--line);transform:perspective(900px) rotateX(var(--rx)) rotateY(var(--ry));transition:transform .5s var(--e),box-shadow .5s,border-color .5s,translate .9s var(--e),opacity .9s var(--e),scale .9s var(--e)}
.cat::before{content:'';position:absolute;inset:0;background:radial-gradient(240px circle at var(--mx,50%) var(--my,0%),color-mix(in srgb,var(--b) 40%,transparent),transparent 70%);opacity:0;transition:opacity .4s;pointer-events:none}
.cat:hover{box-shadow:var(--sh);border-color:transparent}.cat:hover::before{opacity:1}
.cat>*{position:relative}
.ico{width:56px;height:56px;border-radius:18px;display:grid;place-items:center;background:var(--sf2);color:var(--ai);font:800 20px var(--fd);transition:background .4s,color .4s,transform .6s var(--sp)}
.cat:hover .ico{background:var(--a);color:var(--on);transform:rotate(-10deg) scale(1.08)}
.cat h3{font-size:25px;letter-spacing:-.03em;line-height:1.05}
.cat p{color:var(--mut);margin:6px 0 0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.cat .ft{display:flex;justify-content:space-between;align-items:end;gap:12px}
.go{flex:0 0 44px;height:44px;border-radius:50%;display:grid;place-items:center;background:var(--sf);font-weight:700;transition:background .4s,color .4s,transform .5s var(--sp)}
.cat:hover .go{background:var(--b);color:var(--ink);transform:rotate(-45deg)}
.cat .n{position:absolute;top:22px;right:26px;font:800 15px var(--fd);color:var(--mut);opacity:.6}
.cat.big{grid-column:span 2;min-height:320px;align-content:end;color:#fff;border:0;background:#111}
.cat .tb{margin:-28px -28px 0;aspect-ratio:16/10;border-radius:0}
.cat .tb img{transition:transform 1.2s var(--e)}.cat:hover .tb img{transform:scale(1.07)}
.cat .n{z-index:1;top:16px;right:18px;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,.9);color:var(--ink);opacity:1;font-size:13px}
.cat.big .tb{position:absolute;inset:0;margin:0;aspect-ratio:auto}
.cat.acc.w2,.cat.acc.w3{min-height:260px;align-content:center;padding-right:calc(50% + 28px)}
.cat.acc.w2 .tb,.cat.acc.w3 .tb{position:absolute;top:0;right:0;bottom:0;width:50%;margin:0;aspect-ratio:auto}
.cat.acc.w2 h3,.cat.acc.w3 h3{font-size:clamp(28px,3vw,40px)}
@media(max-width:640px){.cat.acc.w2,.cat.acc.w3{padding-right:28px;min-height:0}.cat.acc.w2 .tb,.cat.acc.w3 .tb{position:relative;width:auto;margin:-28px -28px 0;aspect-ratio:16/10}}
.cat.big .ph img{transition:transform 1.2s var(--e)}.cat.big:hover .ph img{transform:scale(1.06)}
.cat.big::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,transparent 30%,rgba(8,12,22,.82))}
.cat.big>*:not(.ph){z-index:1}
.cat.big h3{font-size:clamp(28px,3vw,40px)}
.cat.big p{color:rgba(255,255,255,.82)}
.cat.big .ico{background:rgba(255,255,255,.16);color:#fff;backdrop-filter:blur(8px)}

.cat.big .go{background:#fff;color:var(--ink)}
.cat.acc{background:var(--a);color:var(--on);border-color:var(--a)}
.cat.acc p{color:var(--on);opacity:.85}
.cat.acc .ico{background:color-mix(in srgb,var(--on) 18%,transparent);color:var(--on)}
.cat.acc .go{background:var(--on);color:var(--a)}
.cat.big::before,.cat.acc::before{z-index:1;mix-blend-mode:soft-light}
.cat.w3{grid-column:1/-1}.cat.w2{grid-column:span 2}
.cat.big .ex::after{top:14px;left:14px;bottom:auto;z-index:2}
@media(max-width:860px){.cat.big,.cat.w3{grid-column:1/-1}.cat.w2{grid-column:span 1}}
@media(max-width:540px){.cat.big,.cat.w2,.cat.w3{grid-column:auto}}
@media(max-width:860px){.cats{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:540px){.cats{grid-template-columns:1fr}}
</style>
<section class="band" id="tjanster"><div class="wrap">
  <div class="hd rv"><span class="kick">Tjänster</span><h2>Vad vi gör</h2></div>
  <div class="cats">${tjListor.map((t, i, arr) => { const sist = i === arr.length - 1 && i > 0, rest = (arr.length + 1) % 3; return `<a class="cat rv${i === 0 ? ' big' : ''}${sist && i > 1 ? ' acc' : ''}${sist && rest ? ' w' + (rest === 1 ? 3 : 2) : ''}" href="#kontakt">${img(bilder[4 + i], 'tb' + (bilder[4 + i].egen ? '' : ' ex'), t.namn)}<span class="n">0${i + 1}</span><div class="ft"><div><h3>${esc(t.namn)}${t.demo ? ' ' + DT : ''}</h3><p>${txt(t.text, 'Kort om tjänsten.')}</p></div><span class="go" aria-hidden="true">→</span></div></a>`; }).join('')}</div>
</div></section>

<style>
.how{background:var(--sf)}
.steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:16px}
.step{display:grid;gap:10px;padding:28px;border-radius:28px;background:#fff;border:1px solid var(--line);box-shadow:0 8px 20px -14px rgba(13,20,36,.25)}
.step i{display:grid;place-items:center;width:46px;height:46px;border-radius:50%;background:var(--a);color:var(--on);font:800 19px var(--fd);font-style:normal}
.step:last-child i{background:var(--b);color:var(--ink)}
.step h3{font-size:24px;letter-spacing:-.03em}
.step p{margin:0;color:var(--mut)}
</style>
<section class="band how"><div class="wrap">
  <div class="hd rv"><span class="kick">Så går det till${steg.length ? '' : ' ' + DT}</span><h2>Så enkelt är det</h2></div>
  <div class="steps">${stegLista.map((s, i) => `<div class="step rv"><i>${i + 1}</i><h3>${esc(s.namn)}</h3><p>${esc(s.text || '')}</p></div>`).join('')}</div>
</div></section>

<style>
.om .wrap{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(32px,5vw,72px);align-items:center}
.om .ph{aspect-ratio:4/5;border-radius:32px;box-shadow:var(--sh)}
.om .ph img{transition:transform 1.2s var(--e)}.om .ph:hover img{transform:scale(1.05)}
.om p.lead{margin:18px 0 24px;animation:none;max-width:none}
.pros{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}
.pros li{display:inline-flex;align-items:center;gap:8px;padding:10px 16px;border-radius:999px;background:var(--sf2);font-weight:600}
.pros li::before{content:'';width:9px;height:9px;border-radius:50%;background:var(--a)}
@media(max-width:860px){.om .wrap{grid-template-columns:1fr}.om .ph{aspect-ratio:4/3}}
</style>
<section class="band om" id="om"><div class="wrap">
  <div class="rv">${img(bilder[3], bilder[3].egen ? '' : 'ex', kortnamn)}</div>
  <div class="rv">
    <span class="kick">Om oss</span><h2>Om ${esc(kortnamn)}</h2>
    <p class="lead">${txt(d.om, `Några rader om ${kortnamn} och vad ni är bäst på.`)}</p>
    <ul class="pros">${(fordelar.length ? fordelar.map(f => ({ f })) : [{ f: 'Det som gör er speciella', demo: 1 }]).map(x => `<li>${esc(x.f)}${x.demo ? ' ' + DT : ''}</li>`).join('')}</ul>
  </div>
</div></section>

<style>
.rev{background:var(--sf)}
.revs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:16px}
.rc{display:grid;gap:12px;padding:28px;border-radius:28px;background:#fff;border:1.5px dashed var(--line)}
.stars{color:#f5b301;font-size:20px;letter-spacing:2px}
.rc p{margin:0;color:var(--mut)}
</style>
<section class="band rev"><div class="wrap">
  <div class="hd rv"><span class="kick">Omdömen ${DT}</span><h2>Nöjda kunder</h2></div>
  <div class="revs">${[1, 2, 3].map(() => `<div class="rc rv"><div class="stars" aria-hidden="true">★★★★★</div><p>Ett omdöme från en kund.</p><b>Kundens namn</b></div>`).join('')}</div>
</div></section>

<style>
.kt{position:relative;overflow:hidden;background:var(--a);color:var(--on)}
.kt::before{content:'';position:absolute;width:520px;height:520px;right:-160px;top:-200px;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--b) 55%,transparent),transparent 65%);animation:fl 9s ease-in-out infinite alternate}
.kt .wrap{position:relative;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:48px;align-items:start}
.kt p{font-size:18px;opacity:.88;margin:16px 0 28px}
.kt .btn.p{background:var(--on);color:var(--a);box-shadow:none}
.rows{display:grid;gap:10px}
.row{display:grid;grid-template-columns:110px minmax(0,1fr);gap:14px;padding:18px 22px;border-radius:20px;background:color-mix(in srgb,var(--on) 12%,transparent);transition:transform .4s var(--sp)}
.row:hover{transform:translateX(4px)}
.row span{opacity:.75;font-size:14.5px}
.row b{overflow-wrap:anywhere;white-space:pre-line}
@media(max-width:860px){.kt .wrap{grid-template-columns:1fr}}
@media(max-width:460px){.row{grid-template-columns:1fr;gap:2px}}
</style>
<section class="band kt" id="kontakt"><div class="wrap">
  <div class="rv"><h2>Hör av dig</h2><p>${esc(d.kontakt_text || 'Vi återkommer så snart vi kan.')}</p>${tel ? `<a class="btn p" href="tel:${esc(telHref)}">Ring ${esc(tel)} <span class="ar">→</span></a>` : d.epost ? `<a class="btn p" href="mailto:${esc(d.epost)}">Mejla oss <span class="ar">→</span></a>` : ''}</div>
  <div class="rows rv">
    <div class="row"><span>Telefon</span><b>${tel ? esc(tel) : `Ert telefonnummer ${DT}`}</b></div>
    <div class="row"><span>E-post</span><b>${d.epost ? esc(d.epost) : `Er e-postadress ${DT}`}</b></div>
    <div class="row"><span>Adress</span><b>${d.adress ? esc(d.adress) : `Er adress ${DT}`}</b></div>
    <div class="row"><span>Öppettider</span><b>${d.oppettider ? esc(d.oppettider) : `Era öppettider ${DT}`}</b></div>
  </div>
</div></section>

<style>
footer{padding:30px 0;font-size:14px;color:var(--mut)}
footer .wrap{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap}
footer a{text-decoration:underline}
</style>
<footer><div class="wrap">
  <span>© ${new Date().getFullYear()} ${esc(d.foretag)}</span>
  <span>Detta är en demo gjord av <a href="https://corfix.se">CorFix</a> och inte ${esc(d.foretag)}s officiella hemsida.${(logo || bilder.some(b => b.egen)) ? ` Logga och bilder visas från ${esc(kortnamn)}s egen hemsida.` : ''}${allaEgna ? '' : ' Exempelbilder från Unsplash.'}</span>
</div></footer>

<script>{
  const nav = document.getElementById('nav'), hdr = document.getElementById('hdr');
  const setH = () => document.documentElement.style.setProperty('--hh', hdr.offsetHeight + 'px'); setH(); addEventListener('resize', setH);
  const fan = document.querySelector('.fan');
  const fit = () => { fan.style.height = ''; const r = fan.getBoundingClientRect(), ledigt = innerHeight - (r.top + scrollY) - 24; if (r.height > ledigt) fan.style.height = Math.max(110, ledigt) + 'px'; };
  fit(); addEventListener('resize', fit);
  // Egna bilder som inte går att visa (blockerade, saknas, tomma eller för långsamma) byts mot en branschbild
  const byt = im => { if (!im.dataset.fb) return; im.src = im.dataset.fb; im.removeAttribute('data-fb'); im.parentNode.classList.add('ex'); };
  document.querySelectorAll('img[data-fb]').forEach(im => {
    const ok = () => im.complete && im.naturalWidth > 40;
    if (im.complete && !ok()) byt(im);
    im.addEventListener('error', () => byt(im));
    im.addEventListener('load', () => { if (!ok()) byt(im); });
    setTimeout(() => { if (im.dataset.fb && !ok() && (im.getBoundingClientRect().top < innerHeight * 2)) byt(im); }, 8000);
  });
  addEventListener('scroll', () => nav.classList.toggle('sc', scrollY > 10), { passive: true });
  const els = document.querySelectorAll('.rv');
  if ('IntersectionObserver' in window) {
    els.forEach(el => { if (el.getBoundingClientRect().top > innerHeight) el.classList.add('pre'); });
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.remove('pre'); io.unobserve(e.target); } }), { threshold: .1 });
    els.forEach(el => io.observe(el));
  }
  if (matchMedia('(hover:hover)').matches) document.querySelectorAll('.cat').forEach(c => {
    c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      c.style.setProperty('--mx', x * 100 + '%'); c.style.setProperty('--my', y * 100 + '%');
      c.style.setProperty('--ry', (x - .5) * 8 + 'deg'); c.style.setProperty('--rx', (.5 - y) * 8 + 'deg'); });
    c.addEventListener('pointerleave', () => { c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); });
  });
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
