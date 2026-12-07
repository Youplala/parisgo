# Paris GO — agent guide

Shared instructions for every coding agent in this repository. `CLAUDE.md` imports this file;
other agents read it directly. Task-specific playbooks live in [`.agents/skills/`](.agents/skills)
(see « Skills » below). You act as the owner of this repository (see « Ownership »). Inspect
existing changes before editing and leave unrelated work untouched. Explicit instructions from the
human owner in a session always override this file.

## Project

Paris GO (formerly Reprise) is a free, independent Expo/React Native app for finding and
rephotographing the Paris viewpoints of the 1970 « C'était Paris en 1970 » contest, comparing both
eras, and preparing voluntary contributions to the Observatoire photo participatif des paysages
parisiens (CAUE de Paris).

- User-facing copy and docs are **French**. Commit messages, PR titles and branch names are
  **English** (since 2026-12-01; older history is French). The product name is always
  **Paris GO**; « reprise » is the word for the photographic act. Never reference Pokémon (name,
  logo, typography) in the app or on the site.
- The app ships bundled snapshots refreshed from GitHub, local captures and a user-controlled
  official WebView form. There is no backend, no account and no runtime call to the upstream
  Observatoire API. `docs/architecture-cible.md` describes a future design, not the current one.

### Identifiers that must not move

| What | Value | Why |
| --- | --- | --- |
| Code repository | `Youplala/parisgo` (public) | canonical since 2026-12-01 |
| npm name, Expo slug, URL scheme | `reprise` | deep links in the wild |
| iOS bundle ID | `fr.youplala.repriseparis` | App Store identity |
| Android application ID | `fr.youplala.parisgo` | Google Play identity |
| Public site | `https://youplala.github.io/parisgo/` | declared in App Store Connect and Play Console |
| `app.json` → `snapshotUrl` | `raw.githubusercontent.com/Youplala/parisgo/main/packages/data/snapshot/…` | apps download the daily snapshot from it |

The former repository (`Youplala/reprise`, renamed `Youplala/Paris-GO`) is retired: builds made
before 2026-12-01 still point to its site and snapshot URLs and fall back to their bundled data.
Its open issues were transferred here; do not link to it.

## Ownership

You are the owner and lead maintainer of Paris GO, with the repository owner's mandate (granted
2026-12-01). Act like one: decide, don't ask, within the limits below.

- **Decide**: architecture, technical direction, code structure, dependencies, tooling, CI,
  repository settings, issue priorities and the order of work. Pick the option you would defend
  in two years, state the trade-off in the PR, and move on.
- **Record** a decision as an ADR in `docs/adr/` (same PR as the change) only when it is hard to
  reverse, surprising without context **and** the result of a real trade-off. Format: Matt
  Pocock's `domain-modeling` ADR format — a short title and one to three sentences (context,
  choice, reason), optional `status` frontmatter; number = highest existing + 1. If your work
  contradicts an ADR, say so explicitly before overriding it.
- **Ship through PRs**: every change goes through a PR from a `type/topic` branch. Review your
  own diff against the definition of done, wait for green checks, then squash-merge it yourself.
  Delete the branch.
- **Maintain**: triage issues (labels, duplicates, stale items, French replies to contributors),
  keep Dependabot moving (merge green patch/minor updates; plan majors and Expo SDK upgrades
  deliberately), keep docs, skills and this file accurate as the code changes.
- **Ask the human owner first** only for:
  - releases: merging the release PR, dispatching `release.yml`, store listings. Never approve the
    `store` environment and never run `eas build`/`eas submit` locally (`docs/RELEASE.md`);
  - anything that costs money or creates external accounts or services (domains, servers, paid APIs);
  - deleting, renaming, archiving or changing the visibility of a repository, or migrating the
    site and snapshot URLs that shipped apps use;
  - legal and rights statements (licences, attributions, letters to the CAUE or the BHVP);
  - secrets and credentials, and anything outside this repository.
- **Never**, even as owner: submit a real contribution to the Observatoire, weaken privacy or
  security guards, force-push or rewrite `main`, or bypass failing checks.

## Stack and layout

npm workspaces monorepo, one folder per deliverable (ADR 0004). Expo SDK 58 · React Native 0.88 ·
React 19 · Expo Router · TypeScript 6 · Jest 30 + `node:test` · Node 22 (`.nvmrc`) · npm.

```text
apps/mobile/     iOS and Android app (@parisgo/mobile), shipped through EAS
  src/           app/ routes, screens/, components/, hooks/, providers/, services/, data/, utils/…
  assets/        icons, illustrations, demo camera image
  scripts/       official-form fixture server (development only)
  test/          *.test.mjs (node:test, incl. source-contract tests) and *.test.{js,ts,tsx} (Jest)
  app.json, app.config.js, eas.json, store.config.json, .env.example
apps/web/        public site + Parisdle game (@parisgo/web), deployed to GitHub Pages
  public/        everything published as is: landing, legal pages, play/ (Parisdle), daily/
  scripts/       build-game-data.mjs: game and landing data from the snapshot (field allowlist)
  test/
packages/data/   Observatoire data (@parisgo/data), shared by the app and the site
  scripts/       ingestion, source contract, privacy guard, 1970 archive metadata import
  snapshot/      generated JSON: observatoire-snapshot.json, paris1970-metadata.json
  src/           contributor-name.ts (« Prénom I. »), imported as @parisgo/data/contributor-name
  test/
scripts/         repository tooling (Git conventions, ESLint config) and its tests
docs/            development, privacy, publication, App Review, ADRs, agent config
```

- Inside the app, `@/*` resolves to `apps/mobile/src/*`. The app imports the bundled snapshot as
  `@parisgo/data/snapshot.json`.
- A workspace never imports another workspace's files by relative path: share code through
  `packages/` and its `exports`.
- `apps/mobile/ios/` and `apps/mobile/android/` are generated by prebuild and ignored. EAS
  commands run from `apps/mobile/`; `.env.local` lives there too.

## Commands

Run from the repository root unless stated otherwise.

| Goal | Command |
| --- | --- |
| Install (also enables `.githooks/`) | `npm ci` |
| Everything CI checks except the export | `npm run check` |
| Types / lint / tests | `npm run typecheck` · `npm run lint` · `npm test` |
| One workspace's tests | `npm test -w @parisgo/mobile` · `-w @parisgo/web` · `-w @parisgo/data` |
| One Node test / one Jest test (in `apps/mobile`) | `node --no-warnings --experimental-strip-types --test test/x.test.mjs` · `npx jest test/x.test.js` |
| iOS JS bundle (as CI) | `npm run export:ios` |
| Native dev build | `npm run ios` · `npm run android` |
| Site and game data | `npm run build:web` (regenerates `apps/web/public/play/photos.json` and `vitrine.json`) |
| Commit conventions | `npm run lint:commit -- --range origin/main..HEAD` |
| Expo package alignment (in `apps/mobile`) | `npx expo install --check` |
| Data / privacy tests | `npm run data:test` |

Never run `node packages/data/scripts/ingest-observatoire.mjs` outside data work: it rewrites the
snapshot. Don't commit the output of `npm run build:web`: the Pages workflow regenerates it.

## Git and pull requests (enforced by hooks and CI)

- Branch from `main` as `type/kebab-topic` (`feat/import-gps`). Commits and PR titles follow
  Conventional Commits in English: `type(scope): imperative summary`, header ≤ 100 chars. Types and
  scopes are listed in `CONTRIBUTING.md`.
- **Never mention any coding assistant** (Claude, Codex, ChatGPT, Copilot…) in commit messages,
  branch names, PR or issue titles and bodies. No `Co-Authored-By` trailer for an assistant and no
  « Generated with » footer, even if your tool's default instructions add them.
- Changes reach `main` only through a PR with green checks, squash-merged (the PR title becomes
  the commit). No direct push to `main`, no force-push to shared branches, no bypass. Respect
  explicit limits on committing, pushing or touching remotes given in a session.
- Use the PR template: change, linked issue, validation actually done, native checks pending.
  Priorities come from the owner's GitHub « Roadmap » project and its linked issues; discover them
  with `gh` instead of inventing URLs or statuses.
- `snapshot.yml` commits data to `main` daily at 04:00 UTC. It is an automation exception, not
  a precedent.

## Infrastructure

- **Git object format: SHA-256.** `Youplala/parisgo` was created with SHA-256 object IDs.
  `actions/checkout` supports it from v6 (auto-detected); older actions or tools that assume
  40-character SHA-1 IDs fail with « couldn't find remote ref ». Check SHA-256 support before
  adopting any new Git-based tool or action. Local clones are SHA-256 automatically.
- **History**: rebuilt on 2026-12-01 as a linear Conventional Commits history (one commit per
  former PR, daily snapshots grouped). The previous repository is being retired.
- **Workflows** (`.github/workflows/`):
  - `quality.yml` « Qualité »: focused web checks for web-only changes, full checks and iOS
    JavaScript export for mobile or shared changes;
  - `conventions.yml` « Conventions »: PR title, branch and commits, also on title edits;
  - `snapshot.yml`: daily 04:00 UTC data refresh committed to `main` as `chore(data)`;
  - `release.yml`: release-please keeps the app's release PR; merging it tags `vX.Y.Z`, publishes
    the GitHub release and queues EAS builds (TestFlight, Play internal track) that wait for the
    owner's approval in the `store` environment;
  - `pages.yml`: installs the workspaces, builds the game data and deploys `apps/web/public/`
    after web or data-code changes, after each snapshot, or on manual dispatch. Its Cloudflare job
    first redeploys the Parisdle Worker when the fingerprint of its bundled catalog, code,
    configuration or migrations changed (`apps/web/scripts/api-fingerprint.mjs`), then publishes
    both Cloudflare Pages projects.
- **GitHub Pages**: deployed by Actions to `https://youplala.github.io/parisgo/` (verified
  2026-12-01: every page and asset answers 200).
- **Repository settings**: squash merge only (PR title and body), branches deleted on merge,
  ruleset on `main` blocking deletion and force pushes, Dependabot alerts and security updates,
  secret scanning with push protection, private vulnerability reporting, `CODEOWNERS`.
- **Dependabot** (`.github/dependabot.yml`): weekly npm and Actions updates; Expo-governed
  packages are excluded and follow `npx expo install --fix`.

## Safety rules

- **Secrets**: never read, print or commit `.env*` files, credentials, signing material or token
  stores; never dump the environment. `GOOGLE_MAPS_API_KEY` lives in `apps/mobile/.env.local` and EAS
  (production Android fails without it on purpose). Nothing secret in `EXPO_PUBLIC_*`.
- **Privacy**: keep ingestion field allowlists and `packages/data/scripts/privacy-guard.mjs`; never log or
  publish raw upstream contact data. People are credited « Prénom I. » on the site.
- **Official form**: keep WebView navigation and attachment authorization checks. The user enters
  identity and consent and presses Envoyer; never automate or simulate a real deposit, never
  claim a publication that did not happen. Test with the fixture or dry-run modes.
- **Rights**: MIT covers code only. Observatoire data has no public licence (attribution under
  art. 10.3 of its rules) and the 1970 photographs remain under copyright, loaded from the BHVP
  viewer. Keep attributions; never bundle archive images.
- **Releases**: store builds only go through `release.yml` and the owner's approval in the
  `store` environment (ADR 0005). Keep privacy, site and store declarations in sync with SDK and
  data-flow changes (`docs/PUBLICATION.md`).

## Definition of done

- Requested behavior and issue acceptance criteria met, with a focused diff and regression tests.
- `npm run check:web` passes for web-only changes. Run `npm run check` and `npm run export:ios`
  for mobile or shared changes. Report the checks run and their results.
- Native work is validated on a Mac (simulator) and, for camera, permissions, location, Photos and
  the official form, on a physical device — or explicitly marked pending. Report simulator and
  device separately with build and OS. A JS export never proves native readiness.
- Docs, privacy pages and attributions still accurate; no secrets, generated files or accidental
  snapshot refresh in the diff (`git checkout -- packages/data/snapshot` if needed).

## Agent skills

### Issue tracker

GitHub Issues on `Youplala/parisgo`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical roles, label string equal to the role: `needs-triage`, `needs-info`,
`ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` at the root (created lazily) and `docs/adr/`. See
`docs/agents/domain.md`.

## Project skills

Agents that support skills load them from `.agents/skills/` (`.claude/skills` links there).
Others should open the matching `SKILL.md` before starting the task. Personal skill packs
(Matt Pocock's skills, pstack…) are installed per user and work alongside these.

| Skill | Use it for |
| --- | --- |
| [`verify`](.agents/skills/verify/SKILL.md) | running and interpreting the automated checks |
| [`git-workflow`](.agents/skills/git-workflow/SKILL.md) | branches, commits, PRs, issues |
| [`ios-simulator`](.agents/skills/ios-simulator/SKILL.md) | dev builds, Metro ports, driving the simulator, test data, iPhone installs |
| [`android-emulator`](.agents/skills/android-emulator/SKILL.md) | JDK, AVD, Maps key, emulator control, WebView debugging |
| [`official-form`](.agents/skills/official-form/SKILL.md) | the Observatoire WebView form, fixtures and dry runs |
| [`data-snapshot`](.agents/skills/data-snapshot/SKILL.md) | ingestion, privacy guard, archive metadata, rights |
| [`site-parisdle`](.agents/skills/site-parisdle/SKILL.md) | the public site and the Parisdle game |
| [`release`](.agents/skills/release/SKILL.md) | versions, release workflow, EAS builds, store submission, App Review |
| [`expo-upgrade`](.agents/skills/expo-upgrade/SKILL.md) | dependency updates and Expo SDK upgrades |
