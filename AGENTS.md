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
| Bundle / application ID | `fr.youplala.repriseparis` | App Store / Play identity |
| Public site | `https://youplala.github.io/parisgo/` | declared in App Store Connect and Play Console |
| `app.json` → `snapshotUrl` | `raw.githubusercontent.com/Youplala/parisgo/main/assets/data/…` | apps download the daily snapshot from it |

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
  - store releases and submissions (`eas build --auto-submit`, `eas submit`, store listings);
  - anything that costs money or creates external accounts or services (domains, servers, paid APIs);
  - deleting, renaming, archiving or changing the visibility of a repository, or migrating the
    site and snapshot URLs that shipped apps use;
  - legal and rights statements (licences, attributions, letters to the CAUE or the BHVP);
  - secrets and credentials, and anything outside this repository.
- **Never**, even as owner: submit a real contribution to the Observatoire, weaken privacy or
  security guards, force-push or rewrite `main`, or bypass failing checks.

## Stack and layout

Expo SDK 58 · React Native 0.88 · React 19 · Expo Router · TypeScript 6 · Jest 30 + `node:test` ·
Node 22 (`.nvmrc`) · npm. `@/*` resolves to `src/*`.

- `src/app/`: Expo Router routes; `src/screens/`: screen implementations.
- `src/components/`, `src/hooks/`, `src/providers/`: shared UI, device hooks, state.
- `src/services/`: persistence, archive images, capture, import, official-form preparation and
  security (`official-*.ts`); `src/data/`: snapshot validation, storage and sync.
- `src/constants/`, `src/types/`, `src/utils/`: contracts and pure helpers.
- `assets/data/`: generated public snapshot and archive metadata.
- `scripts/`: ingestion, privacy guard, game data, image delivery, form fixture server,
  `lint-commit.mjs`.
- `tests/*.test.mjs`: Node tests, including **source-contract tests** that assert on file text;
  `__tests__/`: Jest tests.
- `site/`: static GitHub Pages site and the Parisdle game; `docs/`: privacy, publication, App
  Review; `store-screenshots/`: separate Next.js editor (pnpm, own deps, outside root checks).
- `app.json`, `app.config.js`, `eas.json`: identity, native config, build profiles. `ios/` and
  `android/` are generated by prebuild and ignored.

## Commands

| Goal | Command |
| --- | --- |
| Install (also enables `.githooks/`) | `npm ci` |
| Everything CI checks except the export | `npm run check` |
| Types / lint / tests | `npm run typecheck` · `npm run lint` · `npm test -- --runInBand` |
| One Node test / one Jest test | `node --no-warnings --experimental-strip-types --test tests/x.test.mjs` · `npx jest __tests__/x.test.js` |
| iOS JS bundle (as CI) | `npm run export:ios` |
| Native dev build | `npm run ios` · `npm run android` |
| Commit conventions | `npm run lint:commit -- --range origin/main..HEAD` |
| Expo package alignment | `npx expo install --check` |
| Data / privacy tests | `npm run data:test` |

Never run `node scripts/ingest-observatoire.mjs` outside data work: it rewrites the snapshot.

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
  - `quality.yml` « Qualité »: typecheck, lint, tests, iOS export on PR commits and pushes to `main`;
  - `conventions.yml` « Conventions »: PR title, branch and commits, also on title edits;
  - `snapshot.yml`: daily 04:00 UTC data refresh committed to `main` as `chore(data)`;
  - `pages.yml`: builds game data and deploys `site/` after site changes, after each snapshot,
    or on manual dispatch.
- **GitHub Pages**: deployed by Actions to `https://youplala.github.io/parisgo/` (verified
  2026-12-01: every page and asset answers 200).
- **Repository settings**: squash merge only (PR title and body), branches deleted on merge,
  ruleset on `main` blocking deletion and force pushes, Dependabot alerts and security updates,
  secret scanning with push protection, private vulnerability reporting, `CODEOWNERS`.
- **Dependabot** (`.github/dependabot.yml`): weekly npm and Actions updates; Expo-governed
  packages are excluded and follow `npx expo install --fix`. Most open alerts come from
  `store-screenshots/`, a dev-only tool that is not shipped.

## Safety rules

- **Secrets**: never read, print or commit `.env*` files, credentials, signing material or token
  stores; never dump the environment. `GOOGLE_MAPS_API_KEY` lives in `.env.local` and EAS
  (production Android fails without it on purpose). Nothing secret in `EXPO_PUBLIC_*`.
- **Privacy**: keep ingestion field allowlists and `scripts/privacy-guard.mjs`; never log or
  publish raw upstream contact data. People are credited « Prénom I. » on the site.
- **Official form**: keep WebView navigation and attachment authorization checks. The user enters
  identity and consent and presses Envoyer; never automate or simulate a real deposit, never
  claim a publication that did not happen. Test with the fixture or dry-run modes.
- **Rights**: MIT covers code only. Observatoire data has no public licence (attribution under
  art. 10.3 of its rules) and the 1970 photographs remain under copyright, loaded from the BHVP
  viewer. Keep attributions; never bundle archive images.
- **Releases**: `eas build … --auto-submit` publishes externally; run it only with explicit
  authorization for that release. Keep privacy, site and store declarations in sync with SDK and
  data-flow changes (`docs/PUBLICATION.md`).

## Definition of done

- Requested behavior and issue acceptance criteria met, with a focused diff and regression tests.
- `npm run check` and `npm run export:ios` pass; report exactly what ran, failed or was skipped.
- Native work is validated on a Mac (simulator) and, for camera, permissions, location, Photos and
  the official form, on a physical device — or explicitly marked pending. Report simulator and
  device separately with build and OS. A JS export never proves native readiness.
- Docs, privacy pages and attributions still accurate; no secrets, generated files or accidental
  snapshot refresh in the diff (`git checkout -- assets/data` if needed).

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
| [`release`](.agents/skills/release/SKILL.md) | EAS builds, store submission, App Review |
| [`expo-upgrade`](.agents/skills/expo-upgrade/SKILL.md) | dependency updates and Expo SDK upgrades |
