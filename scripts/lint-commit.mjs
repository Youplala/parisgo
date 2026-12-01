#!/usr/bin/env node
// Conventions Git du dépôt, partagées par les hooks locaux (.githooks/) et la CI :
// - messages et titres de PR au format Conventional Commits ;
// - branches nommées `type/sujet-en-kebab-case` ;
// - aucune mention d'assistant de code dans l'historique public.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const TYPES = ['feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'build', 'ci', 'chore', 'revert'];
export const MAX_HEADER_LENGTH = 100;

const HEADER = new RegExp(`^(${TYPES.join('|')})(\\([a-z0-9][a-z0-9-]*\\))?!?: \\S`);
const BRANCH = new RegExp(`^(${TYPES.join('|')})/[a-z0-9][a-z0-9._-]*$`);
const AUTOMATED_BRANCH = /^(main|dependabot\/.+|release-please--.+|gh-readonly-queue\/.+)$/;
const PASSTHROUGH_HEADER = /^(Merge |Revert "|fixup! |squash! |amend! )/;
const ASSISTANT = /\b(claude|anthropic|codex|chatgpt|openai|copilot|gemini|hermes)\b|generated with|co-authored-by:.*noreply@(anthropic|openai)/i;

/** Retire les commentaires et la coupure `--verbose` qu'ajoute Git au fichier de message. */
export function cleanMessage(raw) {
  const cut = raw.split(/^# -+ >8 -+$/m)[0];
  return cut.split('\n').filter((line) => !line.startsWith('#')).join('\n').trim();
}

export function checkHeader(header) {
  const errors = [];
  if (!header) return ['message vide'];
  if (PASSTHROUGH_HEADER.test(header)) return errors;
  if (!HEADER.test(header)) {
    errors.push(`« ${header} » ne suit pas Conventional Commits : type(scope): description, avec type parmi ${TYPES.join(', ')}`);
  }
  if (header.length > MAX_HEADER_LENGTH) errors.push(`en-tête de ${header.length} caractères (maximum ${MAX_HEADER_LENGTH})`);
  return errors;
}

export function checkMessage(raw) {
  const message = cleanMessage(raw);
  const [header = '', separator] = message.split('\n');
  const errors = checkHeader(header);
  if (separator !== undefined && separator.trim() !== '') errors.push('laisser une ligne vide entre l’en-tête et le corps');
  if (ASSISTANT.test(message)) errors.push('le message mentionne un assistant de code ou une attribution automatique');
  return errors;
}

export function checkTitle(title) {
  const errors = checkHeader(title.trim());
  if (ASSISTANT.test(title)) errors.push('le titre mentionne un assistant de code');
  return errors;
}

export function checkBranch(name) {
  if (AUTOMATED_BRANCH.test(name)) return [];
  const errors = [];
  if (!BRANCH.test(name)) errors.push(`branche « ${name} » : utiliser type/sujet-en-kebab-case, avec type parmi ${TYPES.join(', ')}`);
  if (ASSISTANT.test(name.replace(/[/_.-]/g, ' '))) errors.push(`branche « ${name} » : ne pas nommer d’assistant de code`);
  return errors;
}

function commitsInRange(range) {
  const out = execFileSync('git', ['log', '--format=%H%x00%B%x01', range], { encoding: 'utf8' });
  return out.split('\x01').map((entry) => entry.trim()).filter(Boolean).map((entry) => {
    const [sha, body] = entry.split('\x00');
    return { sha: sha.slice(0, 12), body };
  });
}

function main(argv) {
  const [flag, value] = argv;
  let failures = [];
  if (flag === '--message-file' && value) failures = checkMessage(fs.readFileSync(value, 'utf8'));
  else if (flag === '--title' && value !== undefined) failures = checkTitle(value);
  else if (flag === '--branch' && value) failures = checkBranch(value);
  else if (flag === '--range' && value) {
    failures = commitsInRange(value).flatMap(({ sha, body }) => checkMessage(body).map((error) => `${sha} : ${error}`));
  } else {
    console.error('Usage : lint-commit.mjs --message-file <fichier> | --title <titre> | --branch <nom> | --range <base>..<head>');
    return 2;
  }
  for (const failure of failures) console.error(`✖ ${failure}`);
  if (failures.length) console.error('Conventions : CONTRIBUTING.md, section « Commits et branches ».');
  return failures.length ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  process.exitCode = main(process.argv.slice(2));
}
