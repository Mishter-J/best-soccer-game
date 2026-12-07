// Sunset Strikers — everything the eye sees, drawn on one canvas.
// One job: paint the match — stands and crowd, the marked pitch, the
// goals, the kits, the ball, the scoreboard and every screen. It never
// moves a player or changes the score; it only reads the match.

import {
  BALL_RADIUS,
  CROWD_COUNT,
  GOAL_H,
  GOAL_LINE,
  GOAL_W,
  MATCH_SECONDS,
  PITCH,
  PLAYER_RADIUS,
  SHOT_CHARGE_SECONDS,
  STAMINA_MAX,
  VIEW_H,
  VIEW_W,
} from './config.js';
import { PHASE_COUNTDOWN, PHASE_FULLTIME, PHASE_GOAL, PHASE_PAUSED, PHASE_PLAY, PHASE_TITLE } from './match.js';
import { goalMouth } from './physics.js';

const CROWD_COLORS = ['#ffd166', '#ef476f', '#06d6a0', '#f4f1de', '#8ecae6', '#ffb703', '#e07a5f'];

export function createRenderer(canvas, rng) {
  const ctx = canvas.getContext('2d');
  const crowd = [];
  for (let i = 0; i < CROWD_COUNT; i++) {
    const side = i % 4;
    let x;
    let y;
    if (side === 0) { x = rng.range(8, VIEW_W - 8); y = rng.range(6, 44); }
    else if (side === 1) { x = rng.range(8, VIEW_W - 8); y = rng.range(VIEW_H - 44, VIEW_H - 6); }
    else if (side === 2) { x = rng.range(6, 52); y = rng.range(60, VIEW_H - 60); }
    else { x = rng.range(VIEW_W - 52, VIEW_W - 6); y = rng.range(60, VIEW_H - 60); }
    crowd.push({
      x, y,
      color: CROWD_COLORS[i % CROWD_COLORS.length],
      phase: rng.range(0, Math.PI * 2),
      speed: rng.range(4, 9),
    });
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawStands(time, excitement) {
    // Sunset gradient behind everything.
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, '#2b1a4d');
    sky.addColorStop(0.45, '#7c2d5e');
    sky.addColorStop(1, '#e2725b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Floodlight glow in the corners.
    ctx.fillStyle = 'rgba(255, 240, 180, 0.10)';
    ctx.beginPath(); ctx.arc(40, 30, 120, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(VIEW_W - 40, 30, 120, 0, Math.PI * 2); ctx.fill();
    // The crowd: dots that bounce harder when the crowd is excited.
    for (const fan of crowd) {
      const bounce = excitement * Math.abs(Math.sin(time * fan.speed + fan.phase)) * 7;
      ctx.fillStyle = fan.color;
      ctx.beginPath();
      ctx.arc(fan.x, fan.y - bounce, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    // Mown stripes.
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f47';
      ctx.fillRect(PITCH.x + (i * PITCH.w) / 10, PITCH.y, PITCH.w / 10, PITCH.h);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(x0, x0 + dir * 118), PITCH.y + PITCH.h / 2 - 118, 118, 236);
      ctx.strokeRect(Math.min(x0, x0 + dir * 46), PITCH.y + PITCH.h / 2 - 62, 46, 124);
      // Penalty spot.
      ctx.beginPath();
      ctx.arc(x0 + dir * 82, PITCH.y + PITCH.h / 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs.
      const cx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      for (const cy of [PITCH.y, PITCH.y + PITCH.h]) {
        ctx.beginPath();
        ctx.arc(cx, cy, 14, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawGoals() {
    const mouth = goalMouth();
    for (const [side, goal] of [['left', mouth.left], ['right', mouth.right]]) {
      const gx = side === 'left' ? PITCH.x - GOAL_W : PITCH.x + PITCH.w;
      // Net.
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(gx, goal.top, GOAL_W, goal.bottom - goal.top);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      for (let y = goal.top + 10; y < goal.bottom; y += 12) {
        ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + GOAL_W, y); ctx.stroke();
      }
      // Posts and crossbar.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx - 2, goal.top - 3, GOAL_W + 4, 6);
      ctx.fillRect(gx - 2, goal.bottom - 3, GOAL_W + 4, 6);
      ctx.fillRect(side === 'left' ? gx - 2 : gx + GOAL_W - 2, goal.top - 3, 4, goal.bottom - goal.top + 6);
    }
  }

  function drawPlayer(p, isControlled, time) {
    const team = p.team;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + PLAYER_RADIUS - 2, PLAYER_RADIUS * 0.9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Control ring for the human's player.
    if (isControlled) {
      ctx.strokeStyle = '#ffe66d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_RADIUS + 6 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Body: kit shirt, head, socks hint.
    ctx.fillStyle = team.kit;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.kitTrim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS - 1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = team.skin;
    ctx.beginPath();
    ctx.arc(p.x + p.faceX * 3, p.y + p.faceY * 3 - 2, 5.5, 0, Math.PI * 2);
    ctx.fill();
    // Shirt number = slot index, so the eye can tell players apart.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.slotIndex + 1), p.x, p.y + 4);
    // Diving goalkeeper leans into the dive.
    if (p.diving > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + p.diveX * 18, p.y + p.diveY * 18);
      ctx.stroke();
    }
  }

  function drawBall(ball) {
    // Shadow shrinks as the ball rises, so a shot reads as rising.
    const shrink = Math.max(0.35, 1 - ball.z / 160);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + BALL_RADIUS, BALL_RADIUS * shrink, 3.5 * shrink, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - ball.z;
    ctx.fillStyle = '#f8f9fa';
    ctx.beginPath();
    ctx.arc(ball.x, by, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, by, BALL_RADIUS - 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(ball.x, by, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x - 5, by - 3, 1.8, 0, Math.PI * 2);
    ctx.arc(ball.x + 5, by - 3, 1.8, 0, Math.PI * 2);
    ctx.arc(ball.x, by + 5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(match) {
    const w = 420;
    const h = 58;
    const x = (VIEW_W - w) / 2;
    const y = 6;
    ctx.fillStyle = 'rgba(10, 14, 30, 0.82)';
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    roundRect(x, y, w, h, 10);
    ctx.stroke();
    const mins = Math.floor(match.clock / 60);
    const secs = Math.floor(match.clock % 60);
    const clockText = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#bfe0ff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('AZR', x + 16, y + 20);
    ctx.fillStyle = '#ffd2d2';
    ctx.textAlign = 'right';
    ctx.fillText('CRI', x + w - 16, y + 20);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${match.score.azure}  :  ${match.score.crimson}`, x + w / 2, y + 20);
    ctx.fillStyle = '#ffe66d';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(clockText, x + w / 2, y + 46);
    // Second row of the board: shots and the match minute line.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Shots ${match.shots.azure} - ${match.shots.crimson}   ·   Sunset Cup Final   ·   ${match.lastEvent}`, VIEW_W / 2, y + h + 16);
  }

  function drawStamina(match) {
    const p = match.controlled;
    if (!p || match.phase !== PHASE_PLAY) return;
    const w = 150;
    const h = 9;
    const x = 16;
    const y = VIEW_H - 26;
    ctx.fillStyle = 'rgba(10, 14, 30, 0.7)';
    roundRect(x - 6, y - 18, w + 12, 34, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('STAMINA  (Shift = sprint)', x, y - 8);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    roundRect(x, y, w, h, 4);
    ctx.fill();
    const frac = p.stamina / STAMINA_MAX;
    ctx.fillStyle = frac > 0.4 ? '#06d6a0' : frac > 0.15 ? '#ffb703' : '#ef476f';
    if (frac > 0) {
      roundRect(x, y, Math.max(8, w * frac), h, 4);
      ctx.fill();
    }
    // Shot-charge meter while the player holds Space.
    if (match.charging) {
      const cw = 150;
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      roundRect(x, y + 16, cw, h, 4);
      ctx.fill();
      const cfrac = match.shotCharge / SHOT_CHARGE_SECONDS;
      ctx.fillStyle = cfrac > 0.66 ? '#ef476f' : '#ffe66d';
      roundRect(x, y + 16, Math.max(8, cw * cfrac), h, 4);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('SHOT POWER — release to strike', x, y + 32);
    }
  }

  function drawControlsHint() {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('Move WASD / Arrows  ·  Space shoot (hold to charge)  ·  X or Click pass  ·  P pause  ·  M mute', VIEW_W - 14, VIEW_H - 12);
  }

  function centerPanel(title, lines, accent) {
    const w = 560;
    const h = 150 + lines.length * 26;
    const x = (VIEW_W - w) / 2;
    const y = (VIEW_H - h) / 2 - 20;
    ctx.fillStyle = 'rgba(8, 10, 28, 0.88)';
    roundRect(x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    roundRect(x, y, w, h, 16);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accent;
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(title, VIEW_W / 2, y + 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = '16px sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, y + 92 + i * 26));
  }

  function drawBanner(match) {
    if (!match.banner) return;
    const alpha = Math.min(1, match.banner.timer * 2);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe66d';
    ctx.font = 'bold 64px sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 18;
    ctx.fillText(match.banner.text, VIEW_W / 2, VIEW_H / 2 - 40);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px sans-serif';
    ctx.fillText(match.banner.sub, VIEW_W / 2, VIEW_H / 2 + 8);
    ctx.restore();
  }

  function drawTitle(match) {
    ctx.fillStyle = 'rgba(8, 10, 28, 0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    centerPanel('SUNSET STRIKERS', [
      'Azure FC  vs  Crimson Rovers  ·  2-minute final under the lights',
      'You are Azure — the ringed player. Chase the ball, pass, shoot, win.',
      'Move WASD / Arrows  ·  Space shoot (hold to charge)  ·  X or Click pass',
      'Press Enter or click to kick off',
    ], '#ffe66d');
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 10, 28, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    centerPanel('PAUSED', ['Take a breath. The sunset waits.', 'Press P or Enter to resume'], '#8ecae6');
  }

  function drawFullTime(match) {
    const a = match.score.azure;
    const c = match.score.crimson;
    const verdict = a > c ? 'AZURE FC WIN THE CUP!' : c > a ? 'CRIMSON ROVERS WIN IT' : 'ALL SQUARE — A DRAW';
    const accent = a > c ? '#06d6a0' : c > a ? '#ef476f' : '#ffe66d';
    ctx.fillStyle = 'rgba(8, 10, 28, 0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    centerPanel('FULL TIME', [
      verdict,
      `Azure FC  ${a}  :  ${c}  Crimson Rovers`,
      `Shots ${match.shots.azure} - ${match.shots.crimson}   ·   ${match.lastEvent}`,
      'Press Enter or click to play again',
    ], accent);
  }

  function drawCountdown(match) {
    const n = Math.ceil(match.phaseTimer);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe66d';
    ctx.font = 'bold 72px sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 16;
    ctx.fillText(n > 0 ? String(n) : 'GO!', VIEW_W / 2, VIEW_H / 2 - 60);
    ctx.shadowBlur = 0;
  }

  return {
    draw(match, time) {
      drawStands(time, match.excitement);
      drawPitch();
      drawGoals();
      // Players sorted by y so nearer ones overlap correctly.
      const sorted = [...match.players].sort((a, b) => a.y - b.y);
      for (const p of sorted) drawPlayer(p, p === match.controlled && match.phase === PHASE_PLAY, time);
      drawBall(match.ball);
      drawScoreboard(match);
      drawStamina(match);
      drawControlsHint();
      drawBanner(match);
      if (match.phase === PHASE_TITLE) drawTitle(match);
      else if (match.phase === PHASE_PAUSED) drawPaused();
      else if (match.phase === PHASE_FULLTIME) drawFullTime(match);
      else if (match.phase === PHASE_COUNTDOWN) drawCountdown(match);
      else if (match.phase === PHASE_GOAL) {
        // The crowd jumps: the stands already bounce with excitement.
      }
    },
  };
}
