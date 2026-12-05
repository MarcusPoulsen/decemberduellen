export function createShowAudio() {
  // Keep this element through TV renders so Safari retains its playback permission.
  const audio = new Audio();
  let enabled = false;
  const names = ['buzz-1', 'buzz-2', 'buzz-3', 'buzz-4', 'rigtigt', 'forkert', 'finale-retro'];
  let context;
  const effects = new Map();
  let currentCue = '';

  return {
    get enabled() { return enabled; },
    effect(name) {
      const slot = Number(/^buzz-([1-8])$/.exec(name)?.[1]);
      const pitched = slot >= 5;
      const buffer = effects.get(pitched ? `buzz-${slot - 4}` : name);
      if (!enabled || !buffer) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      if (pitched) source.playbackRate.value = 1.23;
      source.connect(context.destination);
      source.start();
    },
    async toggle() {
      if (enabled) {
        audio.pause();
        enabled = false;
        currentCue = '';
        return;
      }
      if (!context) {
        const AudioContext = window.AudioContext ?? window.webkitAudioContext;
        if (AudioContext) context = new AudioContext();
      }
      context?.resume().catch(() => {});
      audio.src = 'assets/juleloop.wav';
      audio.muted = true;
      try {
        await audio.play();
        audio.pause();
        audio.currentTime = 0;
        enabled = true;
        if (context && !effects.size) {
          for (const name of names) {
            fetch(`assets/${name}.wav`).then(response => response.arrayBuffer())
              .then(buffer => context.decodeAudioData(buffer))
              .then(buffer => effects.set(name, buffer)).catch(() => {});
          }
        }
      } finally {
        audio.muted = false;
      }
    },
    sync(show, winnerDelay, musicRound) {
      if (!enabled) return;
      let cue = musicRound || show.muteBackground ? '' : 'juleloop';
      let offset = 0;
      if (show.phase === 'finale' && show.finaleStart) {
        const elapsed = Date.now() - show.finaleStart;
        if (elapsed < winnerDelay) {
          cue = `finale-retro:${show.finaleStart + Math.floor(elapsed / 5000) * 5000}`;
          offset = elapsed / 1000 % 5;
        } else if (elapsed < winnerDelay + 4700) {
          cue = `fanfare:${show.finaleStart}`;
          offset = (elapsed - winnerDelay) / 1000;
        }
      }
      if (cue === currentCue) return;
      currentCue = cue;
      audio.pause();
      if (!cue) return;
      const [name] = cue.split(':');
      audio.src = `assets/${name}.wav`;
      audio.loop = name === 'drumroll' || name === 'juleloop';
      audio.currentTime = Math.max(0, offset);
      audio.play().catch(() => {});
    }
  };
}
