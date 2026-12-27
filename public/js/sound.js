// Click sounds
// Clicks are synthesized in the browser, no sound files needed
let audio;
const unlock = () => {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return;
  if (!audio) audio = new Context();
  if (audio.state !== 'running') audio.resume();
};
addEventListener('pointerdown', unlock, true);
addEventListener('touchend', unlock, true);

function click(freq = 1800, volume = 0.12) {
  if (audio?.state !== 'running') return;
  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(freq / 3, now + 0.03);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
  osc.connect(gain).connect(audio.destination);
  osc.start(now);
  osc.stop(now + 0.05);
}
