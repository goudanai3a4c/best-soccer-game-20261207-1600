// Floodlit Cup Final — shared constants for the 5v5 night-cup game.
// One file, one job: every number the rest of the game agrees on lives here.

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// Logical pitch size (units). The renderer scales it to fit the canvas.
export const PITCH_W = 1100;
export const PITCH_H = 620;
export const GOAL_MOUTH_TOP = 260;
export const GOAL_MOUTH_BOTTOM = 360;
export const GOAL_MOUTH_MID = 310;
export const CROSSBAR_Z = 42; // ball height (z) under which a crossing counts as a goal
export const GOAL_DEPTH = 34;

// Match length: two halves of 90 real seconds. The scoreboard clock shows
// match minutes, 45 per half, so 90 real seconds read as 45:00.
export const HALF_SECONDS = 90;
export const MINUTES_PER_HALF = 45;
export const KICKOFF_PAUSE = 1.4; // seconds the kickoff banner shows
export const GOAL_PAUSE = 3.6; // seconds the goal celebration lasts
export const HALFTIME_PAUSE = 5.0;

// Player movement (pitch units / second).
export const WALK_SPEED = 205;
export const SPRINT_SPEED = 305;
export const SPRINT_DRAIN = 22; // stamina per second while sprinting
export const STAMINA_REGEN = 14; // stamina per second while not sprinting
export const TIRED_SPEED_FACTOR = 0.72; // below 20 stamina
export const PLAYER_RADIUS = 13;
export const POSSESSION_RADIUS = 21; // how close a player must be to take a loose ball
export const TACKLE_RADIUS = 25;
export const TACKLE_COOLDOWN = 0.9;
export const STEAL_CHANCE = 0.55;

// Ball.
export const BALL_RADIUS = 8;
export const BALL_GROUND_FRICTION = 0.55; // exponential damping per second on the ground
export const BALL_AIR_DRAG = 0.12;
export const BALL_GRAVITY = 1500; // z units / s^2
export const BALL_BOUNCE = 0.45;
export const PASS_SPEED = 540;
export const SHOT_SPEED = 800;
export const SHOT_LIFT_MIN = 110;
export const SHOT_LIFT_MAX = 230;

// Teams.
export const TEAMS = [
  {
    name: 'Rovers',
    short: 'ROV',
    shirt: '#d7263d',
    trim: '#ffffff',
    skin: '#f2c89b',
    players: ['M. Okafor', 'J. Doyle', 'T. Marsh', 'K. Adeyemi', 'S. Byrne'],
  },
  {
    name: 'City',
    short: 'CTY',
    shirt: '#2563eb',
    trim: '#ffffff',
    skin: '#e8b98a',
    players: ['R. Voss', 'L. Ferreira', 'D. Kim', 'A. Novak', 'P. Grant'],
  },
];

// Formation spots for the home side (attacking right). Away mirrors on x.
export const FORMATION = [
  { role: 'GK', x: 52, y: 310 },
  { role: 'DF', x: 300, y: 175 },
  { role: 'DF', x: 300, y: 445 },
  { role: 'FW', x: 610, y: 195 },
  { role: 'FW', x: 610, y: 425 },
];

export const HOME_COLOR = '#d7263d';
export const AWAY_COLOR = '#2563eb';
