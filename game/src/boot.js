// Sunset Strikers — boot and the one loop.
// One job: wire the canvas, the match, the controls and the renderer
// together, advance the match in fixed 1/60 s steps, and paint. A
// ?shot=name scene stages a screenshot instead of running the loop.

import { STEP } from './config.js';
import { createRng } from './rng.js';
import { createSound } from './sound.js';
import { createControls } from './controls.js';
import { createMatch, updateMatch } from './match.js';
import { createRenderer } from './pitch.js';
import { stageShot } from './scenes.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const rng = createRng(seed);
const sound = createSound();
const controls = createControls(canvas);
const match = createMatch(rng, sound);
const renderer = createRenderer(canvas, rng);

function runShot(name) {
  if (!stageShot(name, match, rng)) return false;
  let painted = 0;
  function paint() {
    renderer.draw(match, 1.234);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
  return true;
}

if (shot && runShot(shot)) {
  // Staged screenshot: the loop never starts.
} else {
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    acc += elapsed;
    while (acc >= STEP) {
      updateMatch(match, controls, STEP);
      controls.endFrame();
      acc -= STEP;
    }
    renderer.draw(match, now / 1000);
    requestAnimationFrame(frame);
  }
  // Mute toggle lives outside the match: M anywhere, any screen.
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyM') {
      const muted = sound.toggleMute();
      match.lastEvent = muted ? 'Sound off.' : 'Sound on.';
    }
  });
  requestAnimationFrame(frame);
}
