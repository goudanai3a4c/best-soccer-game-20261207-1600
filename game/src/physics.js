// Ball and player physics for Floodlit Cup Final.
// One file, one job: move bodies, dribble, pass, shoot, tackle, save and
// goal detection. No rendering and no AI decisions live here.

import {
  BALL_AIR_DRAG,
  BALL_BOUNCE,
  BALL_GRAVITY,
  BALL_GROUND_FRICTION,
  BALL_RADIUS,
  CROSSBAR_Z,
  GOAL_DEPTH,
  GOAL_MOUTH_BOTTOM,
  GOAL_MOUTH_TOP,
  PASS_SPEED,
  PITCH_H,
  PITCH_W,
  PLAYER_RADIUS,
  POSSESSION_RADIUS,
  SHOT_LIFT_MAX,
  SHOT_LIFT_MIN,
  SHOT_SPEED,
  STEAL_CHANCE,
  TACKLE_COOLDOWN,
  TACKLE_RADIUS,
} from './config.js';

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Move a player toward a target point at a capped speed. Returns true when
// the player arrived within `arrive` units.
export function movePlayerToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    p.vx *= 0.8;
    p.vy *= 0.8;
    return true;
  }
  const step = Math.min(d, speed * dt);
  p.x += (dx / d) * step;
  p.y += (dy / d) * step;
  p.vx = (dx / d) * speed;
  p.vy = (dy / d) * speed;
  p.faceX = dx / d;
  p.faceY = dy / d;
  return d < 12;
}

export function integratePlayer(p, dt) {
  p.x = clamp(p.x, PLAYER_RADIUS, PITCH_W - PLAYER_RADIUS);
  p.y = clamp(p.y, PLAYER_RADIUS, PITCH_H - PLAYER_RADIUS);
  if (p.stumble > 0) p.stumble -= dt;
}

// One ball step: gravity and bounce on z, friction on the ground, and the
// walls (except inside the goal mouths, where the ball may cross the line).
export function integrateBall(ball, dt) {
  if (ball.owner) {
    // Dribble: the ball rides just ahead of its carrier.
    const o = ball.owner;
    ball.x = o.x + o.faceX * 15;
    ball.y = o.y + o.faceY * 15;
    ball.z = 0;
    ball.vx = o.vx;
    ball.vy = o.vy;
    ball.vz = 0;
    ball.spin += Math.hypot(o.vx, o.vy) * dt * 0.02;
    return;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) {
    ball.vz -= BALL_GRAVITY * dt;
    const drag = Math.exp(-BALL_AIR_DRAG * dt);
    ball.vx *= drag;
    ball.vy *= drag;
  } else {
    ball.z = 0;
    if (ball.vz < -60) ball.vz = -ball.vz * BALL_BOUNCE;
    else ball.vz = 0;
    const drag = Math.exp(-BALL_GROUND_FRICTION * dt);
    ball.vx *= drag;
    ball.vy *= drag;
  }
  const inMouth = ball.y > GOAL_MOUTH_TOP && ball.y < GOAL_MOUTH_BOTTOM;
  if (!inMouth || ball.z > CROSSBAR_Z) {
    if (ball.x < BALL_RADIUS) {
      ball.x = BALL_RADIUS;
      ball.vx = Math.abs(ball.vx) * 0.55;
    }
    if (ball.x > PITCH_W - BALL_RADIUS) {
      ball.x = PITCH_W - BALL_RADIUS;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
  }
  if (ball.y < BALL_RADIUS) {
    ball.y = BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > PITCH_H - BALL_RADIUS) {
    ball.y = PITCH_H - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.03;
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 10) ball.trail.shift();
}

// Did the ball cross a goal line inside the mouth and under the bar?
// Returns 0 (home goal, on the left) or 1 (away goal, on the right), else -1.
export function crossedGoalLine(ball) {
  if (ball.z > CROSSBAR_Z) return -1;
  if (ball.y <= GOAL_MOUTH_TOP || ball.y >= GOAL_MOUTH_BOTTOM) return -1;
  if (ball.x < -GOAL_DEPTH * 0.4) return 0;
  if (ball.x > PITCH_W + GOAL_DEPTH * 0.4) return 1;
  return -1;
}

// A loose ball is taken by the nearest player inside the radius, keepers
// included. Returns the new owner or null.
export function tryTakePossession(ball, players) {
  if (ball.owner || ball.z > 18) return null;
  let best = null;
  let bestD = POSSESSION_RADIUS;
  for (const p of players) {
    if (p.stumble > 0) continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best) {
    ball.owner = best;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.trail.length = 0;
  }
  return best;
}

// Launch the ball from its carrier toward a point. `lift` gives it height.
export function launchBall(ball, tx, ty, speed, lift = 0) {
  const from = ball.owner || ball;
  const dx = tx - from.x;
  const dy = ty - from.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  ball.owner = null;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = lift;
  ball.trail.length = 0;
}

export function passBall(ball, from, target) {
  // Lead the receiver slightly so the pass arrives at their feet.
  const tx = target.x + target.vx * 0.25;
  const ty = target.y + target.vy * 0.25;
  launchBall(ball, tx, ty, PASS_SPEED, 70);
}

export function shootBall(ball, goalX, aimY, power = 1) {
  const lift = SHOT_LIFT_MIN + Math.random() * (SHOT_LIFT_MAX - SHOT_LIFT_MIN);
  launchBall(ball, goalX, aimY, SHOT_SPEED * power, lift);
}

// A defender next to the carrier tries a tackle. Returns 'steal' | 'miss' | null.
export function tryTackle(ball, defender, now) {
  if (!ball.owner || ball.owner.team === defender.team) return null;
  if (defender.tackleAt && now - defender.tackleAt < TACKLE_COOLDOWN) return null;
  if (dist(defender.x, defender.y, ball.owner.x, ball.owner.y) > TACKLE_RADIUS) return null;
  defender.tackleAt = now;
  if (Math.random() < STEAL_CHANCE) {
    const carrier = ball.owner;
    carrier.stumble = 0.55;
    const away = Math.atan2(ball.y - defender.y, ball.x - defender.x);
    ball.owner = null;
    ball.vx = Math.cos(away) * 170 + defender.vx * 0.4;
    ball.vy = Math.sin(away) * 170 + defender.vy * 0.4;
    ball.vz = 40;
    return 'steal';
  }
  return 'miss';
}

// The keeper dives at a fast ball heading for their goal. Returns true on a save.
export function keeperSaveAttempt(ball, keeper, goalX) {
  if (ball.owner) return false;
  const towardGoal = goalX === 0 ? ball.vx < -260 : ball.vx > 260;
  if (!towardGoal) return false;
  if (Math.abs(ball.x - goalX) > 210) return false;
  if (dist(keeper.x, keeper.y, ball.x, ball.y) > 34) return false;
  // Parry it away from goal, slightly up and out.
  const out = goalX === 0 ? 1 : -1;
  ball.vx = out * (300 + Math.random() * 120);
  ball.vy = (Math.random() - 0.5) * 420 + (ball.y < 310 ? -140 : 140);
  ball.vz = 130;
  ball.owner = null;
  return true;
}
