import assert from 'node:assert/strict';
import test from 'node:test';
import { createGameSound } from '../public/play/arcade-sound.mjs';

test('arcade sounds initialize on demand and mute immediately and across reloads', () => {
  const values = new Map();
  const notes = [];
  let contexts = 0;
  let masterGain;
  const browser = {
    localStorage: {
      getItem: (key) => values.get(key),
      setItem: (key, value) => values.set(key, value),
    },
    AudioContext: class {
      currentTime = 0;
      state = 'running';

      constructor() { contexts++; }

      createGain() {
        const gain = {
          value: 0,
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {},
        };
        masterGain ??= gain;
        return { gain, connect() {}, disconnect() {} };
      }

      createOscillator() {
        return {
          frequency: { value: 0 },
          start() { notes.push(this.frequency.value); },
          stop() { this.onended(); },
          connect() {},
          disconnect() {},
        };
      }
    },
  };
  const sound = createGameSound(browser);
  assert.equal(contexts, 0);
  sound.play('pin');
  assert.equal(contexts, 1);
  assert.deepEqual(notes, [340, 675]);
  assert.ok(masterGain.value > 0);

  sound.setMuted(true);
  sound.play('hint');
  assert.equal(masterGain.value, 0);
  assert.equal(notes.length, 2);
  assert.equal(createGameSound(browser).isMuted(), true);

  sound.setMuted(false);
  sound.play('click');
  assert.ok(masterGain.value > 0);
  assert.deepEqual(notes, [340, 675, 440]);
});

test('missing audio and unavailable storage do not interrupt play', () => {
  const sound = createGameSound({
    get localStorage() { throw new Error('unavailable'); },
  });
  assert.doesNotThrow(() => sound.play('finish'));
  assert.doesNotThrow(() => sound.setMuted(true));
  assert.equal(sound.isMuted(), true);
});
