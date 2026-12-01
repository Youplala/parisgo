---
name: data-snapshot
description: Paris GO public data pipeline — Observatoire snapshot ingestion, privacy guard, daily snapshot workflow, 1970 archive metadata, image delivery and the rights attached to each source. Use for changes to scripts/, assets/data/, src/data/ or anything touching contributor data or archive photos.
---

# Data and snapshot

## Pipeline

1. `packages/data/scripts/ingest-observatoire.mjs` fetches the public Observatoire data (`observatoire-source.mjs`
   holds the source contract), keeps an **allowlist** of fields and refuses to write if an e-mail
   address survives (`privacy-guard.mjs`).
2. `.github/workflows/snapshot.yml` runs it daily at 04:00 UTC, re-checks the produced file for
   e-mail addresses and commits `packages/data/snapshot/observatoire-snapshot.json` to `main`.
3. Apps download that file at launch (`app.json` → `snapshotUrl`) and fall back to the bundled
   copy (`apps/mobile/src/data/`, imported as `@parisgo/data/snapshot.json`).
4. `pages.yml` then runs `apps/web/scripts/build-game-data.mjs` (`npm run build:web`) to regenerate the site and Parisdle data
   with its own allowlist.

Tests: `npm run data:test`, plus `apps/mobile/test/snapshot-sync.test.mjs` and `snapshot.test.ts`.

## Rules

- Run the ingestion only for data work; it rewrites the snapshot. Feature PRs must not carry a
  snapshot refresh: `git checkout -- packages/data/snapshot/`.
- Never log, print or publish raw upstream contact data. Extend the allowlist only for fields the
  app needs and that are public; add a privacy test with it.
- People are credited « Prénom I. » on the site (`formatContributorName`, in `packages/data/src/contributor-name.ts`).

## Archive metadata

`packages/data/snapshot/paris1970-metadata.json` is a < 300 KB index built from the
[paris-1970](https://framagit.org/dohseven/paris-1970) project:

```bash
npm run data:import-paris1970 -- /path/to/paris-1970
```

## Rights (do not get these wrong)

- **Observatoire data**: no public licence. Its rules (art. 10.1–10.2) authorise only the CAUE de
  Paris and the Ville de Paris; art. 10.3 requires attribution. Never describe it as ODbL (only
  the OpenStreetMap base map is).
- **1970 photographs**: BHVP « C'était Paris en 1970 » collection, still under their authors'
  copyright. Never bundle them; load them from the BHVP viewer by ARK permalink with credits.
  `EXPO_PUBLIC_BHVP_PREVIEWS=0` disables previews.
- Uploading an archive copy into the official form has no written authorization yet; keep the
  existing wording in `docs/` and on the site.
