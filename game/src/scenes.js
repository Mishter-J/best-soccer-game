// Sunset Strikers — staged scenes for the entry's screenshots.
// One job: put the match in a photogenic state for ?shot=<name>&seed=N —
// kickoff, open play, a goal celebration, full time — then paint it twice
// and set window.__shotReady. Nothing here runs during normal play.

import { PHASE_FULLTIME, PHASE_GOAL, PHASE_PLAY, PHASE_TITLE } from './match.js';
import { PITCH, TEAMS } from './config.js';
import { distance } from './physics.js';

function placeForKickoff(match) {
  for (const p of match.players) {
    p.x = p.homeX;
    p.y = p.homeY;
  }
  const ball = match.ball;
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.freeTimer = 0;
}

/** Stage `name` on the match. Returns true when the name is known. */
export function stageShot(name, match, rng) {
  if (name === 'title') {
    match.phase = PHASE_TITLE;
    placeForKickoff(match);
    match.score = { azure: 0, crimson: 0 };
    match.clock = 120;
    return true;
  }
  if (name === 'play') {
    match.phase = PHASE_PLAY;
    match.clock = 87;
    match.score = { azure: 1, crimson: 0 };
    // Mid-attack: Azure's forward dribbles into the box, Crimson closes in.
    const fw = match.azure.find((p) => p.role === 'FW');
    const mf = match.azure.find((p) => p.role === 'MF');
    const df = match.crimson.find((p) => p.role === 'DF');
    const gk = match.crimson.find((p) => p.role === 'GK');
    fw.x = PITCH.x + PITCH.w * 0.72;
    fw.y = PITCH.y + PITCH.h * 0.42;
    fw.faceX = 1;
    fw.faceY = 0;
    match.ball.owner = fw;
    match.ball.x = fw.x + 20;
    match.ball.y = fw.y;
    match.controlled = fw;
    mf.x = PITCH.x + PITCH.w * 0.55;
    mf.y = PITCH.y + PITCH.h * 0.68;
    df.x = PITCH.x + PITCH.w * 0.8;
    df.y = PITCH.y + PITCH.h * 0.5;
    gk.x = PITCH.x + PITCH.w - 18;
    gk.y = PITCH.y + PITCH.h / 2 + 12;
    match.lastEvent = 'Azure press high up the pitch.';
    return true;
  }
  if (name === 'goal') {
    match.phase = PHASE_GOAL;
    match.phaseTimer = 2.4;
    match.clock = 64;
    match.score = { azure: 2, crimson: 0 };
    match.goalScorer = TEAMS.azure;
    match.excitement = 1;
    match.banner = { text: 'GOAL!', sub: 'Azure FC score — 2 : 0', timer: 2.4 };
    // The ball sits in the net; the scorer runs toward the corner.
    const fw = match.azure.find((p) => p.role === 'FW');
    match.ball.owner = null;
    match.ball.x = PITCH.x + PITCH.w + 6;
    match.ball.y = PITCH.y + PITCH.h / 2 - 10;
    match.ball.z = 0;
    match.ball.vx = 0;
    match.ball.vy = 0;
    fw.x = PITCH.x + PITCH.w * 0.86;
    fw.y = PITCH.y + PITCH.h * 0.3;
    const gk = match.crimson.find((p) => p.role === 'GK');
    gk.x = PITCH.x + PITCH.w - 30;
    gk.y = PITCH.y + PITCH.h / 2 + 40;
    gk.diving = 0.4;
    gk.diveX = 0.4;
    gk.diveY = 0.8;
    match.lastEvent = 'Azure FC find the net!';
    return true;
  }
  if (name === 'end') {
    match.phase = PHASE_FULLTIME;
    match.clock = 0;
    match.score = { azure: 3, crimson: 1 };
    match.shots = { azure: 9, crimson: 5 };
    match.lastEvent = 'Azure FC take the cup!';
    placeForKickoff(match);
    return true;
  }
  void rng;
  void distance;
  return false;
}
