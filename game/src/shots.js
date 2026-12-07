// Deterministic screenshot poses for Floodlit Cup Final.
// One file, one job: given a fresh state, arrange the exact scene each
// named screenshot needs (start, mid-play, goal, full-time). The live game
// never calls these; the screenshot driver does, through ?shot=<name>.

import { GOAL_MOUTH_MID, PITCH_W } from './config.js';

function setScore(state, home, away) {
  state.score = [home, away];
}

function placePlayers(state) {
  // Spread both teams across the pitch in their formation shape.
  for (const p of state.players) {
    const spot = p.team === 0
      ? { x: [52, 300, 300, 610, 610][p.idx], y: [310, 175, 445, 195, 425][p.idx] }
      : { x: PITCH_W - [52, 300, 300, 610, 610][p.idx], y: [310, 175, 445, 195, 425][p.idx] };
    p.x = spot.x;
    p.y = spot.y;
    p.vx = 0;
    p.vy = 0;
    p.faceX = p.team === 0 ? 1 : -1;
    p.faceY = 0;
  }
}

export function applyShotPose(state, name) {
  const ball = state.ball;
  ball.owner = null;
  ball.trail.length = 0;
  ball.z = 0;
  ball.vz = 0;
  state.crowdExcite = 0;
  state.shake = 0;
  state.banner = null;

  if (name === 'start') {
    state.phase = 'menu';
    state.half = 1;
    state.clockReal = 0;
    setScore(state, 0, 0);
    placePlayers(state);
    ball.x = 550;
    ball.y = 310;
    ball.vx = 0;
    ball.vy = 0;
    return;
  }

  if (name === 'play') {
    state.phase = 'play';
    state.half = 1;
    state.clockReal = 46; // reads as 23:00 on the board
    setScore(state, 1, 0);
    placePlayers(state);
    // A Rovers forward has just released a pass up the right wing.
    const passer = state.players[3];
    const receiver = state.players[4];
    passer.x = 640;
    passer.y = 240;
    receiver.x = 830;
    receiver.y = 380;
    receiver.faceX = 1;
    const cityMid = state.players[8];
    cityMid.x = 760;
    cityMid.y = 300;
    const cityBack = state.players[6];
    cityBack.x = 900;
    cityBack.y = 210;
    ball.x = 700;
    ball.y = 290;
    ball.vx = 420;
    ball.vy = 130;
    ball.vz = 26;
    // A short trail behind the ball so the pass reads as in flight.
    for (let i = 5; i >= 1; i--) {
      ball.trail.push({ x: ball.x - ball.vx * 0.02 * i, y: ball.y - ball.vy * 0.02 * i, z: 26 });
    }
    state.controlled = receiver;
    return;
  }

  if (name === 'goal') {
    state.phase = 'goal';
    state.half = 2;
    state.clockReal = 45; // reads as 67:30 on the board
    setScore(state, 2, 0);
    placePlayers(state);
    // The ball is in the City net; the scorer wheels away, arms up.
    const scorer = state.players[3];
    scorer.x = 1000;
    scorer.y = 290;
    scorer.faceX = -1;
    const mate = state.players[4];
    mate.x = 930;
    mate.y = 360;
    const keeper = state.players[5];
    keeper.x = 1064;
    keeper.y = 350;
    ball.x = PITCH_W + 12;
    ball.y = GOAL_MOUTH_MID - 14;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    state.lastGoal = { team: 0, scorer: 'J. Doyle' };
    state.crowdExcite = 1;
    state.shake = 6;
    return;
  }

  if (name === 'fulltime') {
    state.phase = 'fulltime';
    state.half = 2;
    state.clockReal = 90; // reads as 90:00 on the board
    setScore(state, 2, 1);
    placePlayers(state);
    ball.x = 550;
    ball.y = 310;
    ball.vx = 0;
    ball.vy = 0;
    state.lastGoal = { team: 0, scorer: 'T. Marsh' };
    return;
  }
}
