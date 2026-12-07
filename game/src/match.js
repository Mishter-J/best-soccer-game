// Sunset Strikers — the match: teams, the clock, the score, the phases.
// One job: own the state of a game from title screen to full time —
// who has the ball, who you control, what the score is, when it ends.
// Physics moves things, tactics steers the AI, the renderer paints it.

import {
  BALL_CONTROL_RADIUS,
  BALL_PICKUP_COOLDOWN,
  FORMATION,
  GOAL_CELEBRATION_SECONDS,
  KICKOFF_COUNTDOWN_SECONDS,
  KICK_POWER,
  MATCH_SECONDS,
  PASS_POWER,
  PITCH,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  SHOT_CHARGE_SECONDS,
  SHOT_POWER,
  SPRINT_MULTIPLIER,
  STAMINA_DRAIN_PER_SECOND,
  STAMINA_MAX,
  STAMINA_REGEN_PER_SECOND,
  TEAMS,
} from './config.js';
import { clamp, distance, kickBall, makeBall, makePlayer, separatePlayers, stepBall } from './physics.js';
import { steerGoalkeeper, steerOutfield } from './tactics.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, ACTION_SPRINT } from './controls.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';
export const PHASE_PAUSED = 'paused';

function buildTeam(team, rng) {
  const players = [];
  for (let i = 0; i < FORMATION.length; i++) {
    const slot = FORMATION[i];
    const dir = team.attacks;
    const x = dir === 1
      ? PITCH.x + slot.x * PITCH.w
      : PITCH.x + (1 - slot.x) * PITCH.w;
    const y = PITCH.y + slot.y * PITCH.h;
    players.push(makePlayer(team, slot, x, y, i));
  }
  return players;
}

export function createMatch(rng, sound) {
  const azure = buildTeam(TEAMS.azure, rng);
  const crimson = buildTeam(TEAMS.crimson, rng);
  const players = [...azure, ...crimson];
  const ball = makeBall();
  const match = {
    rng,
    sound,
    players,
    azure,
    crimson,
    ball,
    phase: PHASE_TITLE,
    phaseTimer: 0,
    clock: MATCH_SECONDS,
    score: { azure: 0, crimson: 0 },
    shots: { azure: 0, crimson: 0 },
    controlled: azure[5], // the forward, until the ball decides otherwise
    shotCharge: 0,
    charging: false,
    banner: null, // { text, sub, timer }
    excitement: 0, // crowd energy 0..1
    goalScorer: null,
    gkHoldTimer: 0,
    tackleTimer: 0, // how long a defender has pressed the carrier
    lastEvent: 'Kick off under the sunset.',
    pausedFrom: null,
    onKick(_player, _power) {},
  };
  // Azure kick off: the human starts with the ball at the forward's feet.
  const opener = azure.find((p) => p.role === 'FW');
  ball.owner = opener;
  opener.x = PITCH.x + PITCH.w / 2 - 24;
  opener.y = PITCH.y + PITCH.h / 2;
  opener.faceX = 1;
  opener.faceY = 0;
  match.onKick = (player, power) => {
    match.sound.kick(power / SHOT_POWER);
  };
  match.recordShot = (team) => {
    if (team === TEAMS.azure) match.shots.azure += 1;
    else match.shots.crimson += 1;
  };
  return match;
}

function resetKickoff(match, scoringTeam) {
  // Everyone back to formation; the conceding team restarts from the spot.
  for (const p of match.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.diving = 0;
    p.stamina = STAMINA_MAX;
  }
  const ball = match.ball;
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.freeTimer = 0.4;
  ball.lastTouch = null;
  const restartTeam = scoringTeam === TEAMS.azure ? match.crimson : match.azure;
  const forward = restartTeam.find((p) => p.role === 'FW');
  ball.owner = forward;
  forward.x = PITCH.x + PITCH.w / 2 - forward.team.attacks * 24;
  forward.y = PITCH.y + PITCH.h / 2;
  forward.faceX = forward.team.attacks;
  forward.faceY = 0;
  match.controlled = match.azure.reduce((best, p) =>
    (p.role !== 'GK' && distance(p.x, p.y, ball.x, ball.y) < distance(best.x, best.y, ball.x, ball.y) ? p : best),
    match.azure[5]);
  match.shotCharge = 0;
  match.charging = false;
}

function setBanner(match, text, sub, seconds) {
  match.banner = { text, sub, timer: seconds };
}

function nearestAzureOutfield(match) {
  let best = null;
  let bestD = Infinity;
  for (const p of match.azure) {
    if (p.role === 'GK') continue;
    const d = distance(p.x, p.y, match.ball.x, match.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function switchControlIfNeeded(match) {
  const ball = match.ball;
  if (ball.owner && ball.owner.team === TEAMS.azure && ball.owner.role !== 'GK') {
    match.controlled = ball.owner;
  } else if (!ball.owner || ball.owner.team === TEAMS.crimson || ball.owner.role === 'GK') {
    match.controlled = nearestAzureOutfield(match);
  }
}

function tryTackle(match, dt) {
  // A defender glued to the carrier wins the ball: press for a moment and
  // the ball pops loose. This is how either side wins it back — without
  // it, defending would be decoration. A keeper holding the ball cannot
  // be tackled: press his receiver instead, after the distribution.
  const ball = match.ball;
  const carrier = ball.owner;
  if (!carrier || carrier.role === 'GK') {
    match.tackleTimer = 0;
    return;
  }
  let pressed = false;
  for (const p of match.players) {
    if (p.team === carrier.team || p.role === 'GK') continue;
    if (distance(p.x, p.y, carrier.x, carrier.y) < 34) {
      pressed = true;
      break;
    }
  }
  if (!pressed) {
    match.tackleTimer = 0;
    return;
  }
  match.tackleTimer += dt;
  if (match.tackleTimer > 0.35) {
    match.tackleTimer = 0;
    // The ball pops loose to the side and slightly backwards — a tackle
    // wins it, but the ball stays in play instead of flying straight back
    // to the keeper who just watched it happen.
    const backX = -carrier.team.attacks * 0.5;
    const sideY = match.rng.range(-1, 1);
    kickBall(ball, carrier.x, carrier.y, backX, sideY, 110, 40);
    match.sound.bounce();
    match.lastEvent = `${carrier.team === TEAMS.azure ? 'Crimson' : 'Azure'} win it back with a tackle!`;
  }
}

function tryPickup(match) {
  const ball = match.ball;
  if (ball.owner || ball.z > 40) return;
  let best = null;
  let bestD = Infinity;
  for (const p of match.players) {
    // Right after a kick the ball is unplayable — except for a goalkeeper
    // facing a fast incoming shot, who may always catch it. Without that,
    // a fast shot crosses the keeper before the pickup window opens and
    // can never be saved. The exemption is one-way and fast-only: a keeper
    // may not re-catch his own distribution, which travels upfield, nor
    // steal a slow loose ball from an opponent standing on it.
    if (ball.freeTimer > 0 && p.role !== 'GK') continue;
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    if (ball.freeTimer > 0 && p.role === 'GK' && (ballSpeed < 300 || ball.vx * p.team.attacks >= 0)) continue;
    const d = distance(p.x, p.y, ball.x, ball.y);
    if (d < BALL_CONTROL_RADIUS + 4 && d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best) {
    ball.owner = best;
    ball.ownedFor = 0;
    best.faceX = best.team.attacks;
    // The human never controls a goalkeeper: after a save, control stays
    // with the nearest outfield player.
    if (best.team === TEAMS.azure && best.role !== 'GK') match.controlled = best;
    if (best.role === 'GK') match.gkHoldTimer = 0.7;
  }
}

function passBall(match, controls) {
  const ball = match.ball;
  const carrier = ball.owner;
  if (!carrier) return;
  const mouse = controls.mouse();
  let target = null;
  if (mouse.clicked) {
    // Click a teammate (or the grass near one) to pass there.
    let bestD = Infinity;
    for (const p of match.azure) {
      if (p === carrier || p.role === 'GK') continue;
      const d = distance(p.x, p.y, mouse.x, mouse.y);
      if (d < bestD) {
        bestD = d;
        target = p;
      }
    }
    if (bestD > 300) target = null;
  }
  if (!target) {
    // No click: pass to the teammate best placed ahead of the carrier.
    let bestScore = -Infinity;
    for (const p of match.azure) {
      if (p === carrier || p.role === 'GK') continue;
      const dx = p.x - carrier.x;
      const dy = p.y - carrier.y;
      const d = Math.hypot(dx, dy) || 1;
      const forward = (dx * carrier.team.attacks) / d; // ahead of the carrier
      const score = forward * 2 - d / 400;
      if (score > bestScore) {
        bestScore = score;
        target = p;
      }
    }
  }
  if (target) {
    const dx = target.x - carrier.x;
    const dy = target.y - carrier.y;
    kickBall(ball, carrier.x, carrier.y, dx, dy, PASS_POWER, 30);
    match.onKick(carrier, PASS_POWER);
    match.lastEvent = `${carrier.role} slips it to ${target.role}.`;
  } else if (mouse.clicked) {
    // A driven ball into space where the click landed.
    kickBall(ball, carrier.x, carrier.y, mouse.x - carrier.x, mouse.y - carrier.y, PASS_POWER, 20);
    match.onKick(carrier, PASS_POWER);
  }
}

function shootBall(match) {
  const ball = match.ball;
  const carrier = ball.owner;
  if (!carrier) return;
  const charge = clamp(match.shotCharge / SHOT_CHARGE_SECONDS, 0, 1);
  const goal = carrier.team.attacks === 1
    ? { x: PITCH.x + PITCH.w, y: PITCH.y + PITCH.h / 2 }
    : { x: PITCH.x, y: PITCH.y + PITCH.h / 2 };
  // Place it at the far corner from where the shooter stands: a charged
  // shot goes closer to the post. Straight at the keeper is a save.
  const side = carrier.y < goal.y ? 1 : -1;
  const aimY = goal.y + side * (40 + charge * 30);
  const power = KICK_POWER + charge * (SHOT_POWER - KICK_POWER);
  kickBall(ball, carrier.x, carrier.y, goal.x - carrier.x, aimY - carrier.y, power, 60 + charge * 150);
  match.onKick(carrier, power);
  match.recordShot(carrier.team);
  match.excitement = Math.min(1, match.excitement + 0.25 + charge * 0.3);
  match.lastEvent = charge > 0.6 ? 'A rising drive at goal!' : 'A shot at goal!';
}

function moveControlled(match, controls, dt) {
  const p = match.controlled;
  const vec = controls.moveVector();
  const sprinting = controls.held(ACTION_SPRINT) && p.stamina > 1 && vec;
  const speed = PLAYER_SPEED * (sprinting ? SPRINT_MULTIPLIER : 1) * p.speedBoost;
  if (vec) {
    p.x += vec.x * speed * dt;
    p.y += vec.y * speed * dt;
    p.faceX = vec.x;
    p.faceY = vec.y;
  }
  if (sprinting) {
    p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN_PER_SECOND * dt);
  } else {
    p.stamina = Math.min(STAMINA_MAX, p.stamina + STAMINA_REGEN_PER_SECOND * dt);
  }
  // Keep the controlled player on the pitch.
  p.x = clamp(p.x, PITCH.x + PLAYER_RADIUS, PITCH.x + PITCH.w - PLAYER_RADIUS);
  p.y = clamp(p.y, PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.h - PLAYER_RADIUS);
}

function onGoal(match, scoringTeam) {
  match.score[scoringTeam.key] += 1;
  match.goalScorer = scoringTeam;
  match.excitement = 1;
  setBanner(match, 'GOAL!', `${scoringTeam.name} score — ${match.score.azure} : ${match.score.crimson}`, GOAL_CELEBRATION_SECONDS);
  match.sound.cheer();
  match.lastEvent = `${scoringTeam.name} find the net!`;
  match.phase = PHASE_GOAL;
  match.phaseTimer = GOAL_CELEBRATION_SECONDS;
}

function onFullTime(match) {
  match.phase = PHASE_FULLTIME;
  match.phaseTimer = 0;
  match.sound.whistle(true);
  const a = match.score.azure;
  const c = match.score.crimson;
  match.lastEvent = a > c ? 'Azure FC take the cup!' : c > a ? 'Crimson Rovers take it.' : 'All square at the whistle.';
}

export function updateMatch(match, controls, dt) {
  const ball = match.ball;
  if (match.banner) {
    match.banner.timer -= dt;
    if (match.banner.timer <= 0) match.banner = null;
  }
  match.excitement = Math.max(0, match.excitement - dt * 0.12);

  switch (match.phase) {
    case PHASE_TITLE: {
      if (controls.pressed(ACTION_CONFIRM) || controls.mouse().clicked) {
        match.sound.unlock();
        match.sound.click();
        match.phase = PHASE_COUNTDOWN;
        match.phaseTimer = KICKOFF_COUNTDOWN_SECONDS;
        match.sound.whistle(false);
      }
      idleDrift(match, dt);
      break;
    }
    case PHASE_COUNTDOWN: {
      match.phaseTimer -= dt;
      idleDrift(match, dt);
      if (match.phaseTimer <= 0) {
        match.phase = PHASE_PLAY;
        match.sound.whistle(false);
      }
      break;
    }
    case PHASE_PLAY: {
      match.clock -= dt;
      if (ball.owner) ball.ownedFor += dt;
      else ball.ownedFor = 0;
      // The human player.
      moveControlled(match, controls, dt);
      // Shoot: hold to charge, release to strike.
      if (ball.owner === match.controlled) {
        if (controls.held(ACTION_SHOOT)) {
          match.charging = true;
          match.shotCharge = Math.min(SHOT_CHARGE_SECONDS, match.shotCharge + dt);
        } else if (match.charging) {
          shootBall(match);
          match.charging = false;
          match.shotCharge = 0;
        }
        if (controls.pressed(ACTION_PASS) || controls.mouse().clicked) {
          passBall(match, controls);
        }
      } else {
        match.charging = false;
        match.shotCharge = 0;
        // A click without the ball: pass anyway is impossible; ignore.
      }
      // The AI team and the AI teammates.
      for (const p of match.players) {
        if (p.role === 'GK') steerGoalkeeper(p, ball, dt, match.rng);
        else steerOutfield(p, match, dt, match.rng);
      }
      // Goalkeeper distribution after a catch.
      if (ball.owner && ball.owner.role === 'GK') {
        match.gkHoldTimer -= dt;
        if (match.gkHoldTimer <= 0) {
          const gk = ball.owner;
          const mates = (gk.team === TEAMS.azure ? match.azure : match.crimson).filter((p) => p.role === 'DF');
          // Distribute to the most open defender, not always the same one.
          let target = null;
          let bestSpace = -Infinity;
          for (const mate of mates) {
            let nearestFoe = Infinity;
            for (const foe of match.players) {
              if (foe.team === gk.team) continue;
              nearestFoe = Math.min(nearestFoe, distance(mate.x, mate.y, foe.x, foe.y));
            }
            if (nearestFoe > bestSpace) {
              bestSpace = nearestFoe;
              target = mate;
            }
          }
          if (target) {
            kickBall(ball, gk.x, gk.y, target.x - gk.x, target.y - gk.y, PASS_POWER, 40);
            match.onKick(gk, PASS_POWER);
          }
        }
      }
      separatePlayers(match.players);
      for (const p of match.players) {
        if (p.role !== 'GK') {
          p.x = clamp(p.x, PITCH.x + PLAYER_RADIUS, PITCH.x + PITCH.w - PLAYER_RADIUS);
          p.y = clamp(p.y, PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.h - PLAYER_RADIUS);
        }
      }
      const result = stepBall(ball, dt, () => match.sound.bounce());
      if (result === 'goal-azure') onGoal(match, TEAMS.azure);
      else if (result === 'goal-crimson') onGoal(match, TEAMS.crimson);
      else if (match.phase === PHASE_PLAY) {
        tryPickup(match);
        tryTackle(match, dt);
        switchControlIfNeeded(match);
      }
      if (controls.pressed(ACTION_PAUSE)) {
        match.pausedFrom = PHASE_PLAY;
        match.phase = PHASE_PAUSED;
        match.sound.click();
      }
      if (match.clock <= 0 && match.phase === PHASE_PLAY) {
        match.clock = 0;
        onFullTime(match);
      }
      break;
    }
    case PHASE_GOAL: {
      match.phaseTimer -= dt;
      // The ball rests in the net; players jog back.
      for (const p of match.players) {
        if (p.role === 'GK') continue;
        const dx = p.homeX - p.x;
        const dy = p.homeY - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 4) {
          p.x += (dx / d) * PLAYER_SPEED * 0.5 * dt;
          p.y += (dy / d) * PLAYER_SPEED * 0.5 * dt;
        }
      }
      if (match.phaseTimer <= 0) {
        if (match.clock <= 0) {
          onFullTime(match);
        } else {
          resetKickoff(match, match.goalScorer);
          match.phase = PHASE_COUNTDOWN;
          match.phaseTimer = KICKOFF_COUNTDOWN_SECONDS;
        }
      }
      break;
    }
    case PHASE_FULLTIME: {
      if (controls.pressed(ACTION_CONFIRM) || controls.mouse().clicked) {
        match.sound.click();
        restartMatch(match);
        match.phase = PHASE_COUNTDOWN;
        match.phaseTimer = KICKOFF_COUNTDOWN_SECONDS;
        match.sound.whistle(false);
      }
      break;
    }
    case PHASE_PAUSED: {
      if (controls.pressed(ACTION_PAUSE) || controls.pressed(ACTION_CONFIRM)) {
        match.phase = match.pausedFrom || PHASE_PLAY;
        match.sound.click();
      }
      break;
    }
    default:
      break;
  }
  if (match.clock < 0) match.clock = 0;
}

/** Start a brand-new match in place: fresh score, clock and kickoff. */
function restartMatch(match) {
  match.score = { azure: 0, crimson: 0 };
  match.shots = { azure: 0, crimson: 0 };
  match.clock = MATCH_SECONDS;
  match.banner = null;
  match.excitement = 0;
  match.goalScorer = null;
  match.shotCharge = 0;
  match.charging = false;
  match.lastEvent = 'Kick off under the sunset.';
  resetKickoff(match, TEAMS.crimson);
}

/** Gentle idle sway on the title screen so the pitch feels alive. */
function idleDrift(match, dt) {
  const t = performance.now() / 1000;
  for (const p of match.players) {
    p.x = p.homeX + Math.sin(t * 0.7 + p.homeY) * 3;
    p.y = p.homeY + Math.cos(t * 0.5 + p.homeX) * 3;
  }
  void dt;
}

export { BALL_PICKUP_COOLDOWN };
