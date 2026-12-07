// Sunset Strikers — the ball and the bodies: movement, kicks, bounces.
// One job: how things move and collide. It knows nothing about teams,
// tactics or the score; the match layer decides what a kick means.

import {
  BALL_FRICTION,
  BALL_RADIUS,
  BALL_STOP_SPEED,
  GOAL_H,
  GOAL_LINE,
  GOAL_W,
  PITCH,
  PLAYER_RADIUS,
} from './config.js';

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function makeBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: PITCH.y + PITCH.h / 2,
    vx: 0,
    vy: 0,
    z: 0, // height above the turf; a hard shot rises, then drops
    vz: 0,
    owner: null, // the player currently dribbling it, or null when loose
    ownedFor: 0, // seconds the current owner has held it
    freeTimer: 0, // seconds before anyone may pick it up again
    lastTouch: null,
  };
}

export function makePlayer(team, slot, x, y, slotIndex) {
  return {
    team,
    slot,
    slotIndex: slotIndex ?? 0,
    role: slot.role,
    x,
    y,
    vx: 0,
    vy: 0,
    faceX: team.attacks,
    faceY: 0,
    stamina: 100,
    homeX: x,
    homeY: y,
    diving: 0, // seconds of goalkeeper dive left
    diveX: 0,
    diveY: 0,
    diveTargetX: 0, // where the dive is headed: the interception point
    diveTargetY: 0,
    reactTimer: 0, // seconds before the keeper reacts to a shot
    trackingShot: false, // a fast ball is already being reacted to
    speedBoost: 1,
  };
}

/** A kick: the ball leaves its owner with a velocity and a little lift. */
export function kickBall(ball, fromX, fromY, dirX, dirY, power, lift) {
  const len = Math.hypot(dirX, dirY) || 1;
  ball.owner = null;
  ball.freeTimer = 0.25;
  ball.vx = (dirX / len) * power;
  ball.vy = (dirY / len) * power;
  ball.vz = lift;
  ball.z = Math.max(ball.z, 0.1);
}

function goalMouthY() {
  const cy = PITCH.y + PITCH.h / 2;
  return { top: cy - GOAL_H / 2, bottom: cy + GOAL_H / 2 };
}

/**
 * Advance the ball one step. Returns 'goal-azure' when Azure scores,
 * 'goal-crimson' when Crimson scores, 'post' on a frame hit, or null.
 * The ball only crosses the line inside the mouth and only while it is
 * low enough to be under the bar; a shot that rises over the bar is wide.
 */
export function stepBall(ball, dt, onBounce) {
  if (ball.owner) {
    ball.x = ball.owner.x + ball.owner.faceX * (PLAYER_RADIUS + BALL_RADIUS - 2);
    ball.y = ball.owner.y + ball.owner.faceY * (PLAYER_RADIUS + BALL_RADIUS - 2);
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    return null;
  }
  if (ball.freeTimer > 0) ball.freeTimer -= dt;

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const damp = Math.pow(BALL_FRICTION, dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < BALL_STOP_SPEED) {
    ball.vx = 0;
    ball.vy = 0;
  }
  // Height: rise, then gravity pulls the ball back to the turf.
  ball.z += ball.vz * dt;
  ball.vz -= 520 * dt;
  if (ball.z <= 0) {
    ball.z = 0;
    if (ball.vz < -120 && onBounce) onBounce();
    ball.vz = 0;
  }

  const mouth = goalMouthY();
  const inMouth = ball.y > mouth.top && ball.y < mouth.bottom;
  const underBar = ball.z < 46;
  const leftLine = PITCH.x - GOAL_W;
  const rightLine = PITCH.x + PITCH.w + GOAL_W;

  if (ball.x - BALL_RADIUS <= leftLine) {
    if (inMouth && underBar) return 'goal-crimson';
    ball.x = leftLine + BALL_RADIUS;
    ball.vx = Math.abs(ball.vx) * 0.55;
    if (onBounce) onBounce();
    return 'post';
  }
  if (ball.x + BALL_RADIUS >= rightLine) {
    if (inMouth && underBar) return 'goal-azure';
    ball.x = rightLine - BALL_RADIUS;
    ball.vx = -Math.abs(ball.vx) * 0.55;
    if (onBounce) onBounce();
    return 'post';
  }
  if (ball.y - BALL_RADIUS < PITCH.y) {
    ball.y = PITCH.y + BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y + BALL_RADIUS > PITCH.y + PITCH.h) {
    ball.y = PITCH.y + PITCH.h - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  return null;
}

/** Push two players apart so they cannot stand inside each other. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_RADIUS * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

/** Keep a player inside the pitch (goalkeepers may step into their box only). */
export function clampToPitch(p) {
  p.x = clamp(p.x, PITCH.x + PLAYER_RADIUS, PITCH.x + PITCH.w - PLAYER_RADIUS);
  p.y = clamp(p.y, PITCH.y + PLAYER_RADIUS, PITCH.y + PITCH.h - PLAYER_RADIUS);
}

export function goalMouth() {
  const cy = PITCH.y + PITCH.h / 2;
  return {
    left: { x: PITCH.x - GOAL_LINE, y: cy, top: cy - GOAL_H / 2, bottom: cy + GOAL_H / 2 },
    right: { x: PITCH.x + PITCH.w + GOAL_LINE, y: cy, top: cy - GOAL_H / 2, bottom: cy + GOAL_H / 2 },
  };
}
