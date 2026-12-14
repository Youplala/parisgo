---
name: official-form
description: Work on the Observatoire photo participatif official contribution flow — the WebView form, prefill, photo injection, receipts and publication tracking — and test it without real submissions (fixture, fixture server, dry run). Use for anything under src/services/official-* or src/screens/official-submission.
---

# Official contribution form

The Observatoire form (GoGoCarto at `opppp.cartes.xyz/elements/add`) is a plain multipart
POST with no public API. Paris GO opens it in a WebView, prefills location and address, injects the
photos, and the **user** fills identity, gives consent and presses Envoyer.

## Hard rules

- Never automate a real deposit, never POST to the site directly, never press Envoyer yourself.
- Keep navigation and attachment authorization checks (`official-navigation.ts`,
  `official-capture-authority.ts`, `official-file-injection.ts`) and their tests.
- Keep the sole trusted HTTPS origin and opening URL together in `official-navigation.ts`;
  `official-submission.ts` re-exports the URL. Reject the former contribution origin
  `observatoire-photo.paris`, sibling hosts and production origins in local fixture mode.
  After an origin migration, update form/receipt happy paths and preserve old-origin rejection tests.
- Never claim a publication that did not happen: receipt states and public-ID matching are
  deliberate (`official-submission-lifecycle.ts`, `official-publication.ts`).

## Test modes (development builds only)

| Mode | Start Metro with | Effect |
| --- | --- | --- |
| Local fixture | `EXPO_PUBLIC_OFFICIAL_SUBMISSION_FIXTURE=1` | local copy of the form, marked « TEST LOCAL », no network |
| Fixture + HTTP server | add `EXPO_PUBLIC_OFFICIAL_SUBMISSION_FIXTURE_SERVER=1` and run `node --experimental-strip-types apps/mobile/scripts/official-submission-fixture-server.mjs` | real upload to 127.0.0.1:8791; stats at `/__stats` |
| Dry run | `EXPO_PUBLIC_OFFICIAL_SUBMISSION_DRY_RUN=1` | the real form loads, the final send is intercepted and reported |

Always add `--dev-client --clear`. On Android, `adb reverse tcp:8791 tcp:8791` for the server.
Open the flow directly with:

```text
reprise://official-submit?id=fixture-e2e&simulated=1&latitude=48.856614&longitude=2.352222&fixtureScenario=success
```

Scenarios: `success`, `http500`, `slow` (receipt after 50 s). Use a fictional identity.

## Known behaviours of the real site

- Cancelling the site's file chooser empties the injected input without a `change` event, so the
  app polls the inputs it owns.
- The site's own geocoder may relabel `fullAddress` in the browser language after our prefill.
- A « Élément en cours de saisie » dialog appears when a draft exists: dismiss it first.
- Injected scripts are template literals: never put backticks in their comments.
- Address prefill comes from `reverse-geocoding` against api-adresse.data.gouv.fr, declared in
  `docs/CONFIDENTIALITE.md` and `apps/web/public/confidentialite/`. Any new data flow must be declared too.
- The site has had outages; an unreachable form is not an app bug.
