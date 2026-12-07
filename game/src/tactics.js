// Sunset Strikers — the brains: teammates hold shape, rivals press,
// goalkeepers guard their line and dive at shots.
// One job: decide where each non-controlled player runs and when the AI
// team shoots or passes. It never owns the ball or the score.

import {
  BALL_CONTROL_RADIUS,
  GK_DIVE_SPEED,
  PITCH,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  SHOT_POWER,
} from './config.js';
import { clamp, distance, kickBall } from './physics.js';

function formationSpot(player, ball, attacking) {
  // Spots shift toward the ball so the shape stays compact and alive.
  const shift = attacking ? 0.14 : -0.06;
  const bx = clamp(ball.x, PITCH.x, PITCH.x + PITCH.w);
  const pull = ((bx - (PITCH.x + PITCH.w / 2)) / PITCH.w) * 0.35;
  const fx = clamp(player.slot.x + shift + pull, 0.05, 0.95);
  const fy = clamp(player.slot.y + (ball.y - (PITCH.y + PITCH.h / 2)) / PITCH.h * 0.12, 0.1, 0.9);
  const dir = player.team.attacks;
  // Slots are written attacking right; mirror them for the left-attacking side.
  const x = dir === 1
    ? PITCH.x + fx * PITCH.w
    : PITCH.x + (1 - fx) * PITCH.w;
  return { x, y: PITCH.y + fy * PITCH.h };
}

function moveToward(player, tx, ty, dt, speedScale) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 3) return;
  const speed = PLAYER_SPEED * speedScale * player.speedBoost;
  const step = Math.min(d, speed * dt);
  player.x += (dx / d) * step;
  player.y += (dy / d) * step;
  player.faceX = dx / d;
  player.faceY = dy / d;
}

function nearestOpponentBallCarrier(players, ball) {
  if (!ball.owner) return null;
  return ball.owner;
}

function goalCenterFor(team) {
  const cy = PITCH.y + PITCH.h / 2;
  return team.attacks === 1
    ? { x: PITCH.x + PITCH.w, y: cy }
    : { x: PITCH.x, y: cy };
}

function ownGoalCenterFor(team) {
  const cy = PITCH.y + PITCH.h / 2;
  return team.attacks === 1
    ? { x: PITCH.x, y: cy }
    : { x: PITCH.x + PITCH.w, y: cy };
}

/** Steer one goalkeeper: shuffle along the line, dive at fast shots. */
export function steerGoalkeeper(gk, ball, dt, rng) {
  const own = ownGoalCenterFor(gk.team);
  const lineX = own.x + (gk.team.attacks === 1 ? 14 : -14);
  // Stand on the line between the ball and the middle of the goal.
  const t = clamp((ball.x - own.x) / (PITCH.w * 0.7), -1, 1);
  const targetY = own.y + t * 34;
  if (gk.diving > 0) {
    gk.diving -= dt;
    const dx = gk.diveTargetX - gk.x;
    const dy = gk.diveTargetY - gk.y;
    const d = Math.hypot(dx, dy);
    if (d < 12 || gk.diving <= 0) {
      // At the interception point: hold the line, ready to catch.
      gk.diving = 0;
      return;
    }
    const step = Math.min(d, GK_DIVE_SPEED * dt);
    gk.x += (dx / d) * step;
    gk.y += (dy / d) * step;
    gk.x = clamp(gk.x, PITCH.x - 10, PITCH.x + PITCH.w + 10);
    gk.y = clamp(gk.y, PITCH.y, PITCH.y + PITCH.h);
    return;
  }
  const dy = targetY - gk.y;
  gk.y += clamp(dy, -PLAYER_SPEED * 0.8 * dt, PLAYER_SPEED * 0.8 * dt);
  gk.x += clamp(lineX - gk.x, -PLAYER_SPEED * 0.5 * dt, PLAYER_SPEED * 0.5 * dt);
  gk.faceX = gk.team.attacks;
  gk.faceY = 0;
  // A fast ball heading for the goal: dive to where it will cross the
  // line. The interception point is the ball's line at the goal mouth;
  // the dive stops there, so the keeper is waiting when the ball arrives
  // instead of sailing past it. The keeper reacts a beat late and reads
  // the flight with a little error, so a well-placed shot still beats him.
  if (!ball.owner && ball.z < 40) {
    const speed = Math.hypot(ball.vx, ball.vy);
    const headingAtGoal = (gk.team.attacks === 1 && ball.vx < -260) || (gk.team.attacks === -1 && ball.vx > 260);
    const nearGoal = distance(ball.x, ball.y, own.x, own.y) < 320;
    if (speed > 340 && headingAtGoal && nearGoal) {
      if (!gk.trackingShot) {
        gk.trackingShot = true;
        gk.reactTimer = 0.12;
      }
      if (gk.reactTimer > 0) {
        gk.reactTimer -= dt;
      } else {
        const tCross = (own.x - ball.x) / ball.vx;
        const crossY = ball.y + ball.vy * Math.max(0, tCross) + rng.range(-28, 28);
        gk.diveTargetY = clamp(crossY, own.y - 62, own.y + 62);
        gk.diveTargetX = own.x + (gk.team.attacks === 1 ? 12 : -12);
        gk.diving = 0.5;
        gk.diveX = 0;
        gk.diveY = 0;
        gk.trackingShot = false;
      }
    } else {
      gk.trackingShot = false;
    }
  } else {
    gk.trackingShot = false;
  }
}

/**
 * Steer one outfield AI player. `controlled` is the human's player (never
 * steered here); `carrier` is whoever owns the ball, if anyone.
 */
export function steerOutfield(player, match, dt, rng) {
  const { ball, players, controlled } = match;
  if (player === controlled) return;
  const carrier = ball.owner;
  const myTeam = player.team;
  const attacking = carrier && carrier.team === myTeam;
  const defending = carrier && carrier.team !== myTeam;

  if (carrier === player) {
    // With the ball: dribble at the enemy goal, shoot when in range — but
    // only after settling on it, so a defender has a moment to press.
    const goal = goalCenterFor(myTeam);
    const dist = distance(player.x, player.y, goal.x, goal.y);
    const shootRange = 200 + rng.range(-15, 15);
    if (dist < shootRange && Math.abs(player.y - goal.y) < 120 && ball.ownedFor > 0.7) {
      const aimY = goal.y + rng.range(-75, 75);
      const power = 700 + rng.range(0, 60);
      kickBall(ball, player.x, player.y, goal.x - player.x, aimY - player.y, power, 170);
      match.onKick(player, power);
      match.recordShot(myTeam);
      return;
    }
    // A runner ahead of the ball is worth a through pass, sometimes, so
    // attacks build instead of one player dribbling into the box alone.
    if (ball.ownedFor > 0.4 && rng.next() < dt * 0.7) {
      let bestMate = null;
      let bestScore = -Infinity;
      for (const mate of players) {
        if (mate.team !== myTeam || mate === player || mate.role === 'GK') continue;
        const dx = mate.x - player.x;
        const forward = (dx * myTeam.attacks) / (Math.hypot(dx, mate.y - player.y) || 1);
        const score = forward * 2 - distance(player.x, player.y, mate.x, mate.y) / 400;
        if (score > bestScore) {
          bestScore = score;
          bestMate = mate;
        }
      }
      if (bestMate && bestScore > 0.6) {
        kickBall(ball, player.x, player.y, bestMate.x - player.x, bestMate.y - player.y, 520, 30);
        match.onKick(player, 520);
        return;
      }
    }
    // Pressed hard by a defender: lay it off to a teammate ahead instead
    // of dribbling into the tackle.
    const rival = nearestRival(player, players);
    if (rival && distance(player.x, player.y, rival.x, rival.y) < 55) {
      let bestMate = null;
      let bestScore = -Infinity;
      for (const mate of players) {
        if (mate.team !== myTeam || mate === player || mate.role === 'GK') continue;
        const dx = mate.x - player.x;
        const forward = (dx * myTeam.attacks) / (Math.hypot(dx, mate.y - player.y) || 1);
        const score = forward * 2 - distance(player.x, player.y, mate.x, mate.y) / 400;
        if (score > bestScore) {
          bestScore = score;
          bestMate = mate;
        }
      }
      if (bestMate && bestScore > 0.3) {
        kickBall(ball, player.x, player.y, bestMate.x - player.x, bestMate.y - player.y, 520, 30);
        match.onKick(player, 520);
        return;
      }
    }
    // Otherwise push forward, veering away from the nearest rival.
    let tx = goal.x;
    let ty = goal.y + (player.y < goal.y ? -30 : 30);
    if (rival && distance(player.x, player.y, rival.x, rival.y) < 70) {
      ty += player.y < rival.y ? -70 : 70;
      tx += myTeam.attacks * 40;
    }
    moveToward(player, tx, ty, dt, 0.85);
    return;
  }

  if (defending) {
    // Closest outfield player presses the carrier; the rest cover space.
    const presser = closestOutfield(players, myTeam, carrier, controlled);
    if (presser === player) {
      moveToward(player, carrier.x, carrier.y, dt, 1.0);
    } else {
      const spot = formationSpot(player, ball, false);
      moveToward(player, spot.x, spot.y, dt, 0.72);
    }
    return;
  }

  if (attacking) {
    // Support the carrier: offer a lane, drift into space ahead.
    const spot = formationSpot(player, ball, true);
    moveToward(player, spot.x, spot.y, dt, 0.8);
    return;
  }

  // Loose ball: the nearest player of each side chases it.
  const chaser = closestOutfield(players, myTeam, { x: ball.x, y: ball.y }, controlled);
  if (chaser === player) {
    moveToward(player, ball.x, ball.y, dt, 1.02);
  } else {
    const spot = formationSpot(player, ball, false);
    moveToward(player, spot.x, spot.y, dt, 0.7);
  }
}

function nearestRival(player, players) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team === player.team) continue;
    const d = distance(player.x, player.y, p.x, p.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function closestOutfield(players, team, target, exclude) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== team || p.role === 'GK' || p === exclude) continue;
    const d = distance(p.x, p.y, target.x, target.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export { BALL_CONTROL_RADIUS, PLAYER_RADIUS };
