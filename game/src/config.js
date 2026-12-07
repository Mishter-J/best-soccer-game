// Sunset Strikers — tuning constants: pitch, teams, physics, match rules.
// One job: every number the game balances on lives here, so tuning never
// means hunting through the simulation or the renderer.

export const VIEW_W = 960;
export const VIEW_H = 600;
export const STEP = 1 / 60; // fixed simulation step, seconds

// The pitch sits inside the stands; the playable rectangle is PITCH.
export const PITCH = { x: 70, y: 56, w: 820, h: 488 };
export const GOAL_W = 14; // goal mouth depth drawn outside the pitch
export const GOAL_H = 130; // goal mouth height
export const GOAL_LINE = 10; // how far the goal frame sticks out

export const MATCH_SECONDS = 120; // one half, two minutes, then full time
export const GOAL_CELEBRATION_SECONDS = 3.0;
export const KICKOFF_COUNTDOWN_SECONDS = 1.2;

export const PLAYER_RADIUS = 13;
export const BALL_RADIUS = 8;
export const PLAYER_SPEED = 235; // px per second, walking pace
export const SPRINT_MULTIPLIER = 1.45;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN_PER_SECOND = 34;
export const STAMINA_REGEN_PER_SECOND = 22;
export const BALL_FRICTION = 0.62; // velocity kept per second while rolling
export const BALL_STOP_SPEED = 6;
export const KICK_POWER = 430; // a plain kick
export const SHOT_POWER = 780; // a charged shot
export const PASS_POWER = 520;
export const SHOT_CHARGE_SECONDS = 0.9; // hold Space to charge a shot
export const BALL_CONTROL_RADIUS = 26; // how close a player must be to own the ball
export const BALL_PICKUP_COOLDOWN = 0.25; // seconds after a kick before anyone owns it again
export const GK_DIVE_SPEED = 420;
export const AI_REACTION_SECONDS = 0.12;

export const TEAMS = {
  azure: {
    key: 'azure',
    name: 'Azure FC',
    short: 'AZR',
    kit: '#2f7fe0',
    kitTrim: '#bfe0ff',
    skin: '#f2c79b',
    attacks: 1, // attacks the right-hand goal
    home: 'left',
  },
  crimson: {
    key: 'crimson',
    name: 'Crimson Rovers',
    short: 'CRI',
    kit: '#d93a3a',
    kitTrim: '#ffd2d2',
    skin: '#8a5a3b',
    attacks: -1, // attacks the left-hand goal
    home: 'right',
  },
};

// Formation spots, in pitch fractions (x along the attack, y across).
// Each side fields a goalkeeper plus four outfield players.
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.28 },
  { role: 'DF', x: 0.24, y: 0.72 },
  { role: 'MF', x: 0.46, y: 0.32 },
  { role: 'MF', x: 0.46, y: 0.68 },
  { role: 'FW', x: 0.66, y: 0.5 },
];

export const CROWD_ROWS = 3;
export const CROWD_COUNT = 260;
