const MUTE_KEY = 'parisdle-son-coupe';

const SOUNDS = {
  click: [[440, 0, 0.06]],
  pin: [[340, 0, 0.08], [675, 0.05, 0.11]],
  hint: [[523, 0, 0.1], [659, 0.08, 0.13]],
  reveal: [[330, 0, 0.14], [247, 0.12, 0.2]],
  close: [[440, 0, 0.1], [554, 0.08, 0.12], [659, 0.16, 0.2]],
  perfect: [[523, 0, 0.1], [659, 0.08, 0.1], [784, 0.16, 0.13], [1047, 0.24, 0.24]],
  finish: [[523, 0, 0.1], [659, 0.09, 0.1], [784, 0.18, 0.1], [659, 0.27, 0.1], [1047, 0.36, 0.3]],
};

export function createGameSound(browser = window) {
  let audio;
  let output;
  let muted = false;
  try { muted = browser.localStorage.getItem(MUTE_KEY) === 'true'; } catch { /* Stockage indisponible. */ }

  function play(name) {
    if (muted) return;
    try {
      if (!audio) {
        const AudioContext = browser.AudioContext || browser.webkitAudioContext;
        if (!AudioContext) return;
        audio = new AudioContext();
        output = audio.createGain();
        output.gain.value = 0.15;
        output.connect(audio.destination);
      }
      if (audio.state === 'suspended') void audio.resume().catch(() => {});

      for (const [frequency, delay, duration] of SOUNDS[name]) {
        const start = audio.currentTime + delay;
        const oscillator = audio.createOscillator();
        const envelope = audio.createGain();
        oscillator.type = 'triangle';
        oscillator.frequency.value = frequency;
        envelope.gain.setValueAtTime(0.001, start);
        envelope.gain.linearRampToValueAtTime(0.55, start + 0.01);
        envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
        oscillator.connect(envelope);
        envelope.connect(output);
        oscillator.onended = () => {
          oscillator.disconnect();
          envelope.disconnect();
        };
        oscillator.start(start);
        oscillator.stop(start + duration);
      }
    } catch { /* Le jeu reste utilisable quand la sortie audio est indisponible. */ }
  }

  return {
    play,
    isMuted: () => muted,
    setMuted(value) {
      muted = value;
      if (output) output.gain.value = muted ? 0 : 0.15;
      try { browser.localStorage.setItem(MUTE_KEY, String(muted)); } catch { /* Stockage indisponible. */ }
    },
  };
}
