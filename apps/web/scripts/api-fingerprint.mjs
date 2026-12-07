import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';

const label = 'empreinte';

// Le Worker embarque le catalogue : son empreinte change avec le code, les données servies, la
// configuration ou les migrations. La date de génération bouge à chaque relevé sans rien changer au jeu.
export function fingerprint(bundle, ...settings) {
  const hash = createHash('sha256').update(bundle.replace(/generatedAt: "[^"]*"/g, ''));
  for (const setting of settings) hash.update('\0').update(setting);
  return hash.digest('hex').slice(0, 16);
}

export const deploymentMessage = (value) => `${label} ${value}`;

export function deployedFingerprint(deployments) {
  const latest = deployments.reduce((a, b) => (a && a.created_on > b.created_on ? a : b), null);
  return new RegExp(`^${label} ([0-9a-f]{16})$`).exec(latest?.annotations?.['workers/message'] ?? '')?.[1] ?? '';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [bundle, ...settings] = process.argv.slice(2);
  if (bundle === '--deployed') {
    const output = await text(process.stdin);
    process.stdout.write(deployedFingerprint(JSON.parse(output.slice(output.indexOf('[')))) + '\n');
  } else {
    const read = (file) => readFile(file, 'utf8');
    process.stdout.write(fingerprint(await read(bundle), ...await Promise.all(settings.map(read))) + '\n');
  }
}
