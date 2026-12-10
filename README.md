# CorFix demosidor

Demohemsidor som CorFix bygger åt företag i säljutskicken. Sidorna publiceras med GitHub Pages på demo.corfix.se, till exempel demo.corfix.se/foretagsnamn. Exempelsidan finns på demo.corfix.se/exempel.

## Skapa en demosida

1. Lägg företagets uppgifter i `data/<slug>.json` (se `data/exempel.json`).
2. Pusha till main. GitHub Actions bygger alla sidor och publicerar dem inom ett par minuter.
3. Sidan finns sedan på demo.corfix.se/<slug>.

För att testa lokalt: `node build.js data/<slug>.json _site`

## Fält i datafilen

- `foretag`, `kortnamn`, `slug`, `bransch`, `ort`
- `bildkategori`: elektriker, rormokare, malare, bygg, frisor, skonhet, klinik, redovisning, bilverkstad, stad, butik, gym, cafe, restaurang eller kontor
- `farg` (huvudfärg från logga eller hemsida, t.ex. #2546f0) och `farg2` (andra färgen i loggan, valfri)
- `logo`: adress till loggan. Saknas den, eller går den inte att ladda, visas förkortningen.
- `bilder`: adresser till företagets egna bilder. Saknas de används exempelbilder från Unsplash.
- `rubrik`, `intro`, `om`, `fordelar`, `steg`
- `tjanster`: lista med `namn`, `text` och `bild` (bild per tjänst, valfri)
- `telefon`, `epost`, `adress`, `oppettider`

Uppgifter som saknas visas som tydligt märkt demotext. Sidan hittar aldrig på recensioner, erfarenhet eller andra påståenden.

Alla sidor har `noindex` och syns inte på Google.
