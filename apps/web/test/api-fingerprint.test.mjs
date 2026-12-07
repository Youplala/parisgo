import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { deployedFingerprint, deploymentMessage, fingerprint } from '../scripts/api-fingerprint.mjs';

const bundle = (date, photos) => `var photos_default = { generatedAt: "${date}", photos: ${photos} };\n`
  + `var vitrine_default = { generatedAt: "${date}", pairs: [] };\nexport { photos_default };\n`;

test('the API fingerprint follows the served catalog, code, configuration and migrations, not the snapshot date', () => {
  const current = fingerprint(bundle('2026-12-07T04:00:00.000Z', '[{ id: "143" }]'), '{"name":"parisdle-api"}');
  assert.match(current, /^[0-9a-f]{16}$/);
  assert.equal(fingerprint(bundle('2026-12-08T04:00:00.000Z', '[{ id: "143" }]'), '{"name":"parisdle-api"}'), current);
  assert.notEqual(fingerprint(bundle('2026-12-07T04:00:00.000Z', '[{ id: "143" }, { id: "144" }]'), '{"name":"parisdle-api"}'), current);
  assert.notEqual(fingerprint(bundle('2026-12-07T04:00:00.000Z', '[{ id: "143" }]'), '{"name":"parisdle-api","vars":{}}'), current);
  assert.notEqual(fingerprint(bundle('2026-12-07T04:00:00.000Z', '[{ id: "143" }]'), '{"name":"parisdle-api"}', 'ALTER TABLE x;'), current);
});

test('the deployed fingerprint comes from the most recent deployment only', () => {
  const value = 'f9299b098b6b9033';
  const deployment = (created_on, message) => ({ created_on, annotations: { 'workers/message': message } });
  const manual = deployment('2026-12-07T13:48:15.017635Z', 'Allow the public Parisdle domain');
  const automatic = deployment('2026-12-08T04:10:00.000000Z', deploymentMessage(value));
  assert.equal(deployedFingerprint([manual, automatic]), value);
  assert.equal(deployedFingerprint([automatic, manual]), value);
  // Un déploiement manuel plus récent doit provoquer une republication complète.
  assert.equal(deployedFingerprint([automatic, deployment('2026-12-09T09:00:00.000000Z', 'Hotfix')]), '');
  assert.equal(deployedFingerprint([{ created_on: '2026-12-02T00:25:53Z' }]), '');
  assert.equal(deployedFingerprint([]), '');
});

test('the Pages workflow updates the API before the sites, and only when its fingerprint changed', () => {
  const workflow = readFileSync(new URL('../../../.github/workflows/pages.yml', import.meta.url), 'utf8');
  const api = workflow.indexOf(`wrangler deploy --config wrangler.production.jsonc --message "${deploymentMessage('$empreinte')}"`);
  assert.ok(api > 0);
  assert.match(workflow, /api-fingerprint\.mjs dist\/worker\/index\.js wrangler\.production\.jsonc worker\/migrations\/\*\.sql/);
  assert.ok(workflow.indexOf('wrangler d1 migrations apply DB --remote --config wrangler.production.jsonc') < api);
  assert.ok(api < workflow.indexOf('node apps/web/scripts/prepare-cloudflare-pages.mjs'));
  assert.match(workflow, /if \[ "\$empreinte" = "\$en_ligne" \]/);
  assert.match(workflow, /CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_WORKER_API_TOKEN \}\}/);
  assert.match(workflow, /CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_PAGES_API_TOKEN \}\}/);
});
