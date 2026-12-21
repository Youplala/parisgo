---
name: site-parisdle
description: The Paris GO public site (GitHub Pages, apps/web/) and Parisdle, the daily 1970 geo-guessing game — structure, data generation, design identity, privacy and copy facts. Use for any change under apps/web/.
---

# Public site and Parisdle

Everything published lives in `apps/web/public/`; paths below are relative to it.

- `index.html` + `assets/site.{css,js}`: landing in four parts (before/after hero
  slider, mission with the live 250 m grid, the app told through iPhone screenshots, the game).
  Data: `assets/data/vitrine.json` (generated).
- `play/`: **Parisdle**. `/play/today/` opens the current Paris edition and `/daily/` redirects
  there. `scripts/build-today.mjs` generates the route from the shared game page. `/play/history/`
  lists every edition from `EPOCH` in `play/game-rules.mjs`. Links for a specific edition keep
  its date in `?jour=YYYY-MM-DD` so an older link reopens the same draw.
- `play/salon/`: private rooms for up to eight players (five-letter code, synchronized rounds, chat).
  The Worker owns the clock, guesses and scores (`worker/room*.mjs`, one Durable Object per room);
  the page only shows what it receives. Never send a photo's place or another player's guess before
  the reveal, and keep names, messages and codes out of D1 and analytics. The daily game stays out.
- `apps/web/scripts/build-game-data.mjs` (`npm run build:web`) generates `play/photos.json` and `vitrine.json` from the
  snapshot with a field allowlist; `pages.yml` reruns it on every deploy and after each daily
  snapshot. Names are always « Prénom I. » (`apps/web/test/site-game.test.mjs` enforces it).
- Map: MapLibre GL JS vendored in `play/vendor/` (the only lint exclusion) with OpenFreeMap
  tiles: no API key, no tracking. `play/paris-map.mjs` holds the setup shared by the game and the rooms. Use the system fonts Avenir Next Condensed and New York.
  Parisdle's campaign palette lives in `public/play/game.css`.
- Parisdle publishes under `https://parisdle.eliebrosset.com/`. Keep its canonicals, sitemap and
  entry links on that host. See [référencement de Parisdle](../../../apps/web/README.md#référencement-de-parisdle).
  The app’s store listings still use `https://youplala.github.io/parisgo/`.

## Design identity

Keep Parisdle's own look: 1970 slide mount, « Plan de Paris » card, result stamps, « un bout
d'aujourd'hui » hint, « Y aller » menu (Plans, Google Maps, Citymapper). It was inspired by
TimeGuessr's flow; never copy its UI.

- The landing and Parisdle share nav, pill buttons, plain-text labels, headings without a final
  period and the same photo caption. Keep the landing's Parisdle quiz and « Une aventure collective »
  block. On Parisdle, put institution logos and image credits in the footer.
- The before/after comparators share `public/assets/compare.mjs` and `public/assets/compare.css`.
  Put shared interaction and styling there. Keep each page's framing and loading states in its own files.
- Guess screen: the photo fills the stage and the « Plan de Paris » opens on hover or tap.
  Pin it to keep it open. It preserves its extent while resizing. Valider stays in place and
  Entrée validates and continues.
- Results: choosing a recap thumbnail refits the map around the photo and guess. A single
  « Y aller » menu offers the location on Google Maps and walking directions.

## Security

No `console.*` output and no debug globals in shipped site code. The protected site uses the Worker
when `PARISDLE_API_ORIGIN` is configured. Keep the answer catalog and daily draw out of its static
assets, deliver the current photo and paid joker crop, and return the location after D1 records the
guess. The Worker bundles the catalog and keeps it in memory: `pages.yml` redeploys it only when
its fingerprint changes (`apps/web/scripts/api-fingerprint.mjs`), never store the catalog where a
request would have to fetch and parse it (Workers free plan: 10 ms CPU per request). See [local development](../../../docs/DEVELOPPEMENT.md#parisdle-protégé-en-local).

## Copy facts

- The Paris GO app is independently published by Élie Brosset. Its partnership with the CAUE de
  Paris for the Observatoire photo participatif campaign applies to the app. In Parisdle, credit the
  Bibliothèque historique de la Ville de Paris for the 1970 archive photos and the Observatoire for
  contemporary photos. Use approved institution logos and seek explicit consent for any new logo.
- The Observatoire campaign was extended by six months beyond 30 November 2026: never announce an
  end date.
- Paris GO is free on the [French App Store](https://apps.apple.com/fr/app/paris-go/id6799068813)
  for iPhone. Android is not yet publicly available. Keep the official
  [French badge](https://toolbox.marketingtools.apple.com/api/v2/badges/download-on-the-app-store/black/fr-fr)
  and [GitHub mark](https://brand.github.com/foundations/logo) in `assets/`.
- A friendly independent web version of the Observatoire exists
  (`https://paris-1970-2026.legras.me/`, by Cyrille Legras, still a mockup): link it with a
  button, never print the raw URL.
- Backlog: « carnet de tampons » (one stamp per arrondissement).
