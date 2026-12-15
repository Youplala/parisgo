// Lint de tout le monorepo : app Expo, site, données et outillage.
// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

const jestGlobals = Object.fromEntries(
  ['jest', 'describe', 'xdescribe', 'fdescribe', 'it', 'xit', 'fit', 'test', 'xtest', 'expect', 'beforeAll', 'beforeEach', 'afterAll', 'afterEach']
    .map((name) => [name, 'readonly']),
);

module.exports = defineConfig([
  expoConfig,
  {
    // Sorties générées et bundle tiers de MapLibre.
    ignores: ['**/.expo/**', '**/.wrangler/**', '**/dist/**', '**/web-build/**', 'apps/mobile/ios/**', 'apps/mobile/android/**', 'apps/web/public/play/vendor/maplibre-gl.js'],
  },
  {
    files: ['apps/mobile/**/*'],
    settings: {
      'import/resolver': { typescript: { project: 'apps/mobile/tsconfig.json' } },
    },
  },
  {
    // Scripts et tests exécutés par Node.
    files: ['**/scripts/**/*.{js,cjs,mjs}', '**/test/**/*.{js,cjs,mjs,jsx,ts,tsx}', '**/*.config.{js,cjs,mjs}'],
    languageOptions: { globals: { Buffer: 'readonly' } },
  },
  {
    // Modules et objets fournis par Cloudflare Workers.
    files: ['apps/web/worker/**/*.mjs'],
    languageOptions: { globals: { WebSocketPair: 'readonly', WebSocketRequestResponsePair: 'readonly' } },
    rules: { 'import/no-unresolved': ['error', { ignore: ['^cloudflare:'] }] },
  },
  {
    files: ['**/*.config.{js,cjs}', '**/scripts/**/*.{js,cjs}', 'apps/mobile/test/**/*.{js,jsx,ts,tsx}'],
    languageOptions: { globals: { __dirname: 'readonly', __filename: 'readonly' } },
  },
  {
    // Tests Jest de l'app (les tests .mjs tournent sous node:test).
    files: ['apps/mobile/test/**/*.{js,jsx,ts,tsx}'],
    languageOptions: { globals: jestGlobals },
  },
]);
