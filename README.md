# CorFix demosidor

Demohemsidor som CorFix bygger åt företag i säljutskicken. Sidorna publiceras med GitHub Pages på demo.corfix.se, till exempel demo.corfix.se/foretagsnamn. Exempelsidan finns på demo.corfix.se/exempel.

## Skapa en demosida

1. Lägg företagets uppgifter i `data/<slug>.json` (se `data/exempel.json`).
2. Pusha till main. GitHub Actions bygger alla sidor och publicerar dem inom ett par minuter.
3. Sidan finns sedan på demo.corfix.se/<slug>.

För att testa lokalt: `node build.js data/<slug>.json _site`

## Fält i datafilen

- `foretag`, `kortnamn`, `slug`, `bransch`, `ort`
- `bildkategori`: elektriker, rormokare, malare, bygg, frisor, skonhet, klinik, redovisning, bilverkstad, stad, butik, gym, cafe, restaurang, kontor eller ovrigt (neutral sida för alla andra branscher). Styr layout, typsnitt, öppningsanimation och exempelbilder.
- `farg`: företagets huvudfärg som hexkod, t.ex. #c8102e. Saknas den hämtas färgen ur loggan när sidan byggs, och går inte det används en branschfärg. Aldrig CorFix blå.
- `logo`: adress till loggan. Saknas den, eller går den inte att ladda, visas förkortningen.
- `bilder`: adresser till företagets egna bilder. Saknas de används exempelbilder från Unsplash, eller mönster i företagets färg för ovrigt.
- `rubrik`, `intro`, `om`, `fordelar`, `steg`
- `tjanster`: lista med `namn`, `text` och `bild` (bild per tjänst, valfri)
- `telefon`, `epost`, `adress`, `oppettider`

Uppgifter som saknas visas som tydligt märkt demotext. Sidan hittar aldrig på recensioner, erfarenhet eller andra påståenden.

Alla sidor har `noindex` och syns inte på Google.
