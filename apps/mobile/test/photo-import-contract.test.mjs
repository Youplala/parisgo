import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const require = createRequire(import.meta.url);

test('le viseur propose d’importer une photo, y compris sans caméra', async () => {
  const source = await read('src/screens/alignment/index.tsx');
  assert.match(source, /accessibilityLabel="Importer une photo"/);
  assert.match(source, /Importer une photo déjà prise/);
  assert.match(source, /label: 'Photothèque'/);
  assert.match(source, /label: 'Fichiers'/);
  // Une photo importée est autorisée pour le dépôt comme une prise, sans la position du téléphone.
  assert.match(source, /photoImportSession\.start\(source/);
  const navigator = await read('src/components/photo-import-navigator.tsx');
  assert.match(navigator, /authorizeOfficialCapture\(stationId, photo\.uri\)/);
  assert.match(navigator, /imported: '1'/);
  // La position vient du GPS de la photo, jamais du téléphone au moment de l'import.
  assert.match(navigator, /latitude: photo\.coordinate \? String\(photo\.coordinate\.latitude\) : ''/);
  assert.doesNotMatch(source.slice(source.indexOf('const importFrom'), source.indexOf('const openImport')), /readGrantedCaptureLocation/);
});

test('une photo importée n’est pas recopiée dans Photos', async () => {
  const review = await read('src/screens/review/index.tsx');
  assert.match(review, /isSimulated \|\| isImported \|\| libraryAsked\.current/);
  assert.match(review, /imported: isImported/);
  for (const path of ['src/screens/fieldbook/index.tsx', 'src/screens/album/index.tsx']) {
    assert.match(await read(path), /imported: capture\.imported \? '1' : '0'/);
  }
  const submission = await read('src/screens/official-submission/index.tsx');
  assert.match(submission, /address: !isImported && detail/);
  assert.match(submission, /!isSimulated && !isImported && !hasSavedCoordinate/);
});

test('aucun accès complet à la photothèque n’est demandé', async () => {
  const photoImport = await read('src/services/photo-import.ts');
  assert.match(photoImport, /ImagePicker\.launchImageLibraryAsync\(/);
  assert.doesNotMatch(photoImport, /requestMediaLibraryPermissionsAsync/);
  const app = JSON.parse(await read('app.json'));
  const picker = app.expo.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === 'expo-image-picker');
  assert.equal(picker[1].microphonePermission, false);
  assert.ok(app.expo.android.blockedPermissions.includes('android.permission.READ_MEDIA_IMAGES'));
});

test('le plist iOS généré déclare pourquoi le sélecteur importe une photo choisie', () => {
  const config = execFileSync(
    process.execPath,
    [require.resolve('expo/bin/cli'), 'config', '--type', 'introspect', '--json'],
    {
      cwd: new URL('../', import.meta.url),
      encoding: 'utf8',
      env: { ...process.env, EXPO_NO_DOTENV: '1' },
    },
  );
  const { infoPlist } = JSON.parse(config)._internal.modResults.ios;
  assert.match(infoPlist.NSPhotoLibraryUsageDescription, /importer la photo que vous choisissez/);
  assert.match(infoPlist.NSPhotoLibraryAddUsageDescription, /enregistrer vos reprises/);
  assert.equal(infoPlist.NSMicrophoneUsageDescription, undefined);
});
