// Floodlit Cup Final — game entry point and state machine.
// One file, one job: own the match state, run the frame loop, and wire
// input, AI, physics and rendering together. Menu → kickoff → play → goal →
// half-time → full-time, with pause and restart on top.

import {
  CANVAS_H,
  CANVAS_W,
  FORMATION,
  GOAL_MOUTH_BOTTOM,
  GOAL_MOUTH_MID,
  GOAL_MOUTH_TOP,
  GOAL_PAUSE,
  HALF_SECONDS,
  HALFTIME_PAUSE,
  KICKOFF_PAUSE,
  PITCH_H,
  PITCH_W,
  PLAYER_RADIUS,
  SPRINT_DRAIN,
  SPRINT_SPEED,
  STAMINA_REGEN,
  TEAMS,
  TIRED_SPEED_FACTOR,
  WALK_SPEED,
} from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { decideCarrierAction, formationSpot, updateKeeper, updateOutfieldAI } from './ai.js';
import {
  clamp,
  crossedGoalLine,
  dist,
  integrateBall,
  integratePlayer,
  keeperSaveAttempt,
  movePlayerToward,
  passBall,
  shootBall,
  tryTakePossession,
} from './physics.js';
import { applyShotPose } from './shots.js';
import { render, toPitch } from './render.js';

// -- state ---------------------------------------------------------------

function makePlayer(team, idx) {
  const spot = formationSpot({ team, idx });
  return {
    team,
    idx,
    role: FORMATION[idx].role,
    num: [1, 2, 3, 7, 9][idx],
    name: TEAMS[team].players[idx],
    x: spot.x,
    y: spot.y,
    vx: 0,
    vy: 0,
    faceX: team === 0 ? 1 : -1,
    faceY: 0,
    stamina: 100,
    stumble: 0,
    tackleAt: -10,
    dribbleTarget: null,
  };
}

function makeState() {
  const players = [];
  for (let t = 0; t < 2; t++) {
    for (let i = 0; i < 5; i++) players.push(makePlayer(t, i));
  }
  return {
    phase: 'menu', // menu | kickoff | play | goal | halftime | fulltime | paused
    prevPhase: 'play',
    half: 1,
    clockReal: 0,
    score: [0, 0],
    players,
    ball: { x: PITCH_W / 2, y: PITCH_H / 2, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, owner: null, trail: [], lastKicker: null },
    controlled: players[3],
    kickoffTeam: 0,
    phaseTimer: 0,
    aiTimer: 0,
    crowdExcite: 0,
    shake: 0,
    lastGoal: { team: 0, scorer: '' },
    moveTarget: null,
    frozen: false, // screenshot poses freeze the simulation
    timeScale: 1,
    now: 0,
  };
}

// -- setup ---------------------------------------------------------------

const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
const ctx = canvas.getContext('2d');
const audio = createAudio();
const input = createInput(canvas, toPitch);
const state = makeState();

function resetForKickoff(team) {
  for (const p of state.players) {
    const spot = formationSpot(p);
    p.x = spot.x;
    p.y = spot.y;
    p.vx = 0;
    p.vy = 0;
    p.stamina = 100;
    p.stumble = 0;
    p.dribbleTarget = null;
    p.faceX = p.team === 0 ? 1 : -1;
    p.faceY = 0;
  }
  // The kicking-off side puts two forwards on the centre spot.
  const fwA = state.players.find((p) => p.team === team && p.idx === 3);
  const fwB = state.players.find((p) => p.team === team && p.idx === 4);
  fwA.x = PITCH_W / 2 - 14;
  fwA.y = PITCH_H / 2 - 6;
  fwB.x = PITCH_W / 2 + 18;
  fwB.y = PITCH_H / 2 + 22;
  const ball = state.ball;
  ball.x = PITCH_W / 2;
  ball.y = PITCH_H / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.trail.length = 0;
  ball.owner = fwA;
  ball.lastKicker = fwA;
  state.moveTarget = null;
  // The human always controls the home player nearest the ball.
  state.controlled = nearestHomeOutfield(ball.x, ball.y);
}

function nearestHomeOutfield(x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== 0 || p.role === 'GK') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best || state.players[3];
}

function startMatch() {
  state.score = [0, 0];
  state.half = 1;
  state.clockReal = 0;
  state.kickoffTeam = 0;
  resetForKickoff(0);
  state.phase = 'kickoff';
  state.phaseTimer = KICKOFF_PAUSE;
  audio.unlock();
  audio.whistle(1);
}

function startKickoff(team) {
  state.kickoffTeam = team;
  resetForKickoff(team);
  state.phase = 'kickoff';
  state.phaseTimer = KICKOFF_PAUSE;
}

function endHalf() {
  if (state.half === 1) {
    state.phase = 'halftime';
    state.phaseTimer = HALFTIME_PAUSE;
    audio.whistle(2);
  } else {
    state.phase = 'fulltime';
    audio.whistle(3);
  }
}

function onGoal(goalLine) {
  // goalLine 0 = ball crossed the left line (City score), 1 = right (Rovers).
  const scoringTeam = goalLine === 1 ? 0 : 1;
  state.score[scoringTeam] += 1;
  const kicker = state.ball.lastKicker;
  const scorer =
    kicker && kicker.team === scoringTeam
      ? kicker.name
      : TEAMS[scoringTeam].players[3];
  state.lastGoal = { team: scoringTeam, scorer };
  state.phase = 'goal';
  state.phaseTimer = GOAL_PAUSE;
  state.crowdExcite = 1;
  state.shake = 7;
  audio.roar();
}

// -- human actions -------------------------------------------------------

function bestPassTarget(carrier) {
  const goalX = carrier.team === 0 ? PITCH_W : 0;
  let best = null;
  let bestScore = -Infinity;
  for (const m of state.players) {
    if (m.team !== carrier.team || m === carrier) continue;
    const forward = carrier.team === 0 ? m.x - carrier.x : carrier.x - m.x;
    const nearestFoe = Math.min(
      ...state.players
        .filter((q) => q.team !== carrier.team)
        .map((q) => dist(q.x, q.y, m.x, m.y)),
    );
    const score = forward * 1.0 + nearestFoe * 0.9 + (m.role === 'FW' ? 40 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

function humanPass() {
  const ball = state.ball;
  if (!ball.owner || ball.owner.team !== 0) return;
  const target = bestPassTarget(ball.owner);
  if (!target) return;
  state.ball.lastKicker = ball.owner;
  passBall(ball, ball.owner, target);
  audio.kick(0.8);
}

function humanShoot(aimY) {
  const ball = state.ball;
  if (!ball.owner || ball.owner.team !== 0) return;
  const keeper = state.players.find((p) => p.team === 1 && p.role === 'GK');
  const farPost =
    keeper && keeper.y < GOAL_MOUTH_MID ? GOAL_MOUTH_MID + 36 : GOAL_MOUTH_MID - 36;
  const y = aimY === undefined ? farPost : clamp(aimY, GOAL_MOUTH_TOP + 12, GOAL_MOUTH_BOTTOM - 12);
  state.ball.lastKicker = ball.owner;
  shootBall(ball, PITCH_W, y, 1);
  audio.kick(1);
}

function switchPlayer() {
  const ball = state.ball;
  state.controlled = nearestHomeOutfield(ball.x, ball.y);
  audio.click();
}

function moveControlled(dt) {
  const p = state.controlled;
  if (p.stumble > 0) return;
  const dir = input.moveDir();
  const sprinting = input.sprinting() && p.stamina > 1;
  if (sprinting) p.stamina = Math.max(0, p.stamina - SPRINT_DRAIN * dt);
  else p.stamina = Math.min(100, p.stamina + STAMINA_REGEN * dt);
  let speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
  if (p.stamina < 20) speed *= TIRED_SPEED_FACTOR;
  if (dir) {
    state.moveTarget = null;
    p.x = clamp(p.x + dir.x * speed * dt, PLAYER_RADIUS, PITCH_W - PLAYER_RADIUS);
    p.y = clamp(p.y + dir.y * speed * dt, PLAYER_RADIUS, PITCH_H - PLAYER_RADIUS);
    p.vx = dir.x * speed;
    p.vy = dir.y * speed;
    p.faceX = dir.x;
    p.faceY = dir.y;
  } else if (state.moveTarget) {
    const arrived = movePlayerToward(p, state.moveTarget.x, state.moveTarget.y, speed, dt);
    if (arrived) state.moveTarget = null;
  } else {
    p.vx *= 0.85;
    p.vy *= 0.85;
  }
}

function handleClick(click) {
  const ball = state.ball;
  if (state.phase === 'menu') {
    startMatch();
    return;
  }
  if (state.phase === 'fulltime') {
    startMatch();
    return;
  }
  if (state.phase !== 'play') return;
  // Click a teammate: pass to them.
  if (ball.owner && ball.owner.team === 0) {
    let mate = null;
    let mateD = 52;
    for (const m of state.players) {
      if (m.team !== 0 || m === ball.owner) continue;
      const d = dist(m.x, m.y, click.x, click.y);
      if (d < mateD) {
        mateD = d;
        mate = m;
      }
    }
    if (mate) {
      state.ball.lastKicker = ball.owner;
      passBall(ball, ball.owner, mate);
      audio.kick(0.8);
      return;
    }
    // Click toward the City goal: shoot at that height.
    if (click.x > PITCH_W * 0.86) {
      humanShoot(click.y);
      return;
    }
  }
  // Otherwise: run the controlled player there.
  state.moveTarget = { x: clamp(click.x, 20, PITCH_W - 20), y: clamp(click.y, 20, PITCH_H - 20) };
}

// -- update --------------------------------------------------------------

function updatePlay(dt) {
  const ball = state.ball;
  state.clockReal += dt;

  // Human control.
  moveControlled(dt);
  if (input.wasPressed('KeyX')) humanPass();
  if (input.wasPressed('Space')) humanShoot();
  if (input.wasPressed('Tab') || input.wasPressed('KeyQ')) switchPlayer();

  // Away carrier decisions on a timer.
  state.aiTimer += dt;
  if (state.aiTimer > 0.35) {
    state.aiTimer = 0;
    if (ball.owner && ball.owner.team === 1) {
      const action = decideCarrierAction(ball.owner, state, ball);
      if (action === 'shoot' || action === 'pass') {
        state.ball.lastKicker = ball.owner;
        audio.kick(action === 'shoot' ? 1 : 0.7);
      }
    }
  }

  // AI for everyone except the human.
  for (const p of state.players) {
    if (p === state.controlled) continue;
    if (p.role === 'GK') updateKeeper(p, ball, dt);
    else updateOutfieldAI(p, state, dt, state.now);
  }

  // The away carrier dribbles toward its target.
  if (ball.owner && ball.owner.team === 1 && ball.owner.dribbleTarget) {
    const c = ball.owner;
    const arrived = movePlayerToward(c, c.dribbleTarget.x, c.dribbleTarget.y, WALK_SPEED, dt);
    if (arrived) c.dribbleTarget = null;
  }

  // Keeper saves.
  for (const keeper of state.players.filter((p) => p.role === 'GK')) {
    const goalX = keeper.team === 0 ? 0 : PITCH_W;
    if (keeperSaveAttempt(ball, keeper, goalX)) {
      audio.groan();
      state.crowdExcite = Math.max(state.crowdExcite, 0.35);
    }
  }

  integrateBall(ball, dt);
  for (const p of state.players) integratePlayer(p, dt);

  // Loose-ball pickup; the human takes control of a home player who wins it.
  const taker = tryTakePossession(ball, state.players);
  if (taker && taker.team === 0) state.controlled = taker;

  // Goal?
  const line = crossedGoalLine(ball);
  if (line >= 0) {
    onGoal(line);
    return;
  }

  // Half over?
  if (state.clockReal >= HALF_SECONDS) {
    endHalf();
  }
}

function update(dt) {
  state.now += dt;
  state.crowdExcite = Math.max(0, state.crowdExcite - dt * 0.22);
  state.shake = Math.max(0, state.shake - dt * 9);

  // Global keys.
  if (input.wasPressed('KeyM')) audio.toggleMute();
  if (input.wasPressed('KeyP') || input.wasPressed('Escape')) {
    if (state.phase === 'paused') {
      state.phase = state.prevPhase;
    } else if (state.phase === 'play' || state.phase === 'kickoff') {
      state.prevPhase = state.phase;
      state.phase = 'paused';
    }
  }
  if (input.wasPressed('Enter')) {
    if (state.phase === 'menu' || state.phase === 'fulltime') startMatch();
  }
  if (input.wasPressed('KeyR') && state.phase === 'fulltime') startMatch();

  const click = input.click();
  if (click) handleClick(click);

  if (state.phase === 'play') updatePlay(dt);
  else if (state.phase === 'kickoff') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) state.phase = 'play';
  } else if (state.phase === 'goal') {
    state.phaseTimer -= dt;
    integrateBall(state.ball, dt);
    if (state.phaseTimer <= 0) {
      if (state.clockReal >= HALF_SECONDS) endHalf();
      else startKickoff(state.lastGoal.team === 0 ? 1 : 0);
    }
  } else if (state.phase === 'halftime') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.half = 2;
      state.clockReal = 0;
      startKickoff(1);
    }
  }

  input.consumePressed();
}

// -- loop ----------------------------------------------------------------

let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (!state.frozen) update(dt * state.timeScale);
  render(ctx, state, state.now);
  requestAnimationFrame(frame);
}

// -- boot: query params --------------------------------------------------
// ?shot=start|play|goal|fulltime — a frozen pose for screenshots.
// ?fast=1 — run the clock 12x faster (playtesting to full time).

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  applyShotPose(state, shot);
  state.frozen = true;
}
if (params.get('fast') === '1') state.timeScale = 12;

// Test hooks (used by the headless playtest, not by players).
window.__game = {
  state,
  startMatch,
  forceGoal(team) {
    // Put the ball over the line for `team` (0 = Rovers, 1 = City).
    state.ball.owner = null;
    state.ball.x = team === 0 ? PITCH_W + 20 : -20;
    state.ball.y = GOAL_MOUTH_MID;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.lastKicker = state.players.find((p) => p.team === team && p.idx === 3);
    if (state.phase === 'menu') startMatch();
    state.phase = 'play';
  },
  version: 'floodlit-cup-final-1.0',
};

requestAnimationFrame(frame);
