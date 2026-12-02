#!/usr/bin/env bash

# Un diff indisponible déclenche la vérification complète.
if git cat-file -e "$1^{commit}" 2>/dev/null && git diff --quiet "$1" HEAD -- . \
  ':(exclude)apps/web/**' ':(exclude).agents/skills/site-parisdle/**' ':(exclude).github/workflows/pages.yml'; then
  printf 'web\n'
else
  printf 'full\n'
fi
