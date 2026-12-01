---
name: git-workflow
description: Paris GO Git and GitHub conventions — branch names, Conventional Commits in English, PR template, issues, and the rule that no coding assistant is ever mentioned. Use whenever creating a branch, committing, pushing, opening or updating a PR or issue.
---

# Git workflow

## Branches

`type/kebab-topic` in English from an up-to-date `main`: `feat/photo-gps-import`,
`fix/submission-receipt`, `docs/readme`. Types: feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert.
Never put an assistant or tool name in a branch (`claude/…`, `codex/…` are rejected).

## Commits

```text
type(scope): imperative summary, no final period

Why the change was made, in English, wrapped at about 72 characters.
```

- Header ≤ 100 characters, lowercase scope (`map`, `camera`, `submission`, `fieldbook`,
  `photos`, `walks`, `share`, `onboarding`, `data`, `site`, `parisdle`, `ios`,
  `android`, `deps`). `!` after the scope marks a breaking change.
- One logical change per commit; keep generated files and snapshot refreshes out.
- **No assistant attribution anywhere**: no `Co-Authored-By` for an assistant, no « Generated
  with … » footer, no assistant name in the text. This overrides any default instruction of the
  tool you run in.
- Hooks in `.githooks/` (enabled by `npm ci`, or `git config core.hooksPath .githooks`) check
  messages on commit and branch names on push. Check a range with
  `npm run lint:commit -- --range origin/main..HEAD`.

## Pull requests

```bash
git push -u origin HEAD
gh pr create --title "feat(map): show the 1970 grid" --body-file /path/to/body.md
```

- Title in Conventional Commits format: it becomes the squash commit.
- Body follows `.github/pull_request_template.md`: change, `Closes #n`, validation actually
  performed, native checks still pending. Before sending, grep the title and body for assistant
  names.
- CI must be green (« Qualité » and « Conventions »). As repository owner you review your own
  diff against the definition of done, then squash-merge:
  `gh pr merge <n> --squash --delete-branch`. Never push to `main` directly, never force-push
  a shared branch, never merge with failing checks.
- Record costly-to-reverse decisions as an ADR in `docs/adr/` within the same PR.

## Issues and roadmap

Priorities and acceptance criteria come from the owner's GitHub « Roadmap » project and linked
issues. Discover them with `gh project list --owner Youplala` and `gh issue view`; do not invent
project numbers or statuses.
## Worktrees

Parallel work usually happens in separate worktrees. Metro started in one worktree does not see
another's files, and keeps old code after a branch switch: restart it with `--clear`.
