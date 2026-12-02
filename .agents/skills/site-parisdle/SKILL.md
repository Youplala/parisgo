---
name: site-parisdle
description: The Paris GO public site (GitHub Pages, apps/web/) and Parisdle, the daily 1970 geo-guessing game — structure, data generation, design identity, privacy and copy facts. Use for any change under apps/web/.
---

# Public site and Parisdle

Everything published lives in `apps/web/public/`; paths below are relative to it.

- `index.html` + `assets/site.{css,js}`: landing in four parts (before/after hero
  slider, mission with the live 250 m grid, the app told through iPhone screenshots, the game).
  Data: `assets/data/vitrine.json` (generated).
- `play/`: **Parisdle**. A 1970 photo, a map of Paris, guess the exact spot; the reveal is
  the before/after slider. `/daily/` redirects to the daily game. Daily numbering starts at
  `EPOCH` in `play/daily.mjs` (currently 2026-11-24): set it to the public launch date.
- `apps/web/scripts/build-game-data.mjs` (`npm run build:web`) generates `play/photos.json` and `vitrine.json` from the
  snapshot with a field allowlist; `pages.yml` reruns it on every deploy and after each daily
  snapshot. Names are always « Prénom I. » (`apps/web/test/site-game.test.mjs` enforces it).
- Map: MapLibre GL JS vendored in `play/vendor/` (the only lint exclusion) with OpenFreeMap
  tiles: no API key, no tracking. System fonts only (Avenir Next Condensed, New York); palette
  from `apps/mobile/src/constants/theme.ts`. No Google Fonts or remote fonts.
- Canonical URLs point to `https://youplala.github.io/parisgo/`; only `404.html` uses absolute
  `/parisgo/` paths (`apps/web/test/site-pages.test.mjs`). The public URL is declared in App Store Connect
  and Play Console: changing it means updating the store listings too.

## Design identity

Keep Parisdle's own look: 1970 slide mount, « Plan de Paris » card, result stamps, « un bout
d'aujourd'hui » hint, « Y aller » menu (Plans, Google Maps, Citymapper). It was inspired by
TimeGuessr's flow; never copy its UI.

- The landing and Parisdle share one design language: same nav, pill buttons, plain-text
  labels (no spaced capitals), headings without a final period, the same photo caption, the
  « Une aventure collective » block and the same footer. `apps/web/test/site-pages.test.mjs`
  fails if their shared copy drifts. Keep the landing's Parisdle quiz.
- The before/after comparators share `public/assets/compare.mjs` and `public/assets/compare.css`.
  Put shared interaction and styling there. Keep each page's framing and loading states in its own files.
- Guess screen: the photo fills the stage and the « Plan de Paris » opens on hover or tap.
  Pin it to keep it open. It preserves its extent while resizing. Valider stays in place and
  Entrée validates and continues.
- Results: choosing a recap thumbnail refits the map around the photo and guess. A single
  « Y aller » menu offers the location on Google Maps and walking directions.

## Security

No `console.*` output and no debug globals in shipped site code; keep the browser console empty
during a game. The public GitHub Pages build serves the classic game and its answer catalog.
For the protected Worker preview, see [local development](../../../docs/DEVELOPPEMENT.md#parisdle-protégé-en-local).
Keep the catalog and daily draw out of the Worker’s static assets. Deliver only the current image
before validation and return the location after D1 records the guess.

## Copy facts

- Paris GO is made **in partnership with the Bibliothèque historique de la Ville de Paris** (written
  agreement, confirmed by the owner on 2026-12-01). The Observatoire photo participatif, the CAUE
  de Paris and the Ville de Paris are not partners: describe them factually and keep « ni éditée
  ni approuvée par la Ville de Paris ou le CAUE de Paris ». Never add an institution's logo without
  its explicit consent.
- The Observatoire campaign was extended by six months beyond 30 November 2026: never announce an
  end date.
- iOS and Android are both « bientôt » on the stores.
- A friendly independent web version of the Observatoire exists
  (`https://paris-1970-2026.legras.me/`, by Cyrille Legras, still a mockup): link it with a
  button, never print the raw URL.
- Backlog: publish the protected game; « carnet de tampons » (one stamp per arrondissement).
