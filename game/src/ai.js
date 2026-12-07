// Team AI for Floodlit Cup Final.
// One file, one job: where every non-controlled player runs, and what the
// away side does with the ball. Decisions are simple and readable: press the
// carrier, mark a man, make a run, or take the shot when it is on.

import {
  FORMATION,
  GOAL_MOUTH_MID,
  PITCH_W,
  SPRINT_SPEED,
  WALK_SPEED,
} from './config.js';
import { dist, movePlayerToward, passBall, shootBall, tryTackle } from './physics.js';

// Mirror a home formation spot for the away side (they attack left).
export function formationSpot(p) {
  const f = FORMATION[p.idx];
  return p.team === 0 ? { x: f.x, y: f.y } : { x: PITCH_W - f.x, y: f.y };
}

// Where a player wants to be when their team does NOT have the ball:
// between the ball and their own goal, biased to their formation spot.
function defensiveSpot(p, ball) {
  const ownGoalX = p.team === 0 ? 0 : PITCH_W;
  const spot = formationSpot(p);
  const guardX = ownGoalX + (ball.x - ownGoalX) * 0.55;
  const guardY = GOAL_MOUTH_MID + (ball.y - GOAL_MOUTH_MID) * 0.55;
  return {
    x: spot.x * 0.45 + guardX * 0.55,
    y: spot.y * 0.45 + guardY * 0.55,
  };
}

// Where a player wants to be when their team HAS the ball: push up, spread
// wide, and offer a passing lane ahead of the carrier.
function attackingSpot(p, ball) {
  const spot = formationSpot(p);
  const dir = p.team === 0 ? 1 : -1; // home attacks right, away attacks left
  const push = p.role === 'FW' ? 150 : 70;
  return {
    x: spot.x + dir * push + (ball.x - spot.x) * 0.22,
    y: spot.y + (ball.y - spot.y) * 0.3,
  };
}

// The keeper holds the line, shuffles with the ball, and rushes a shot.
export function updateKeeper(p, ball, dt) {
  const ownGoalX = p.team === 0 ? 24 : PITCH_W - 24;
  const ballComing =
    !ball.owner &&
    Math.abs(ball.vx) > 260 &&
    ((p.team === 0 && ball.vx < 0) || (p.team === 1 && ball.vx > 0)) &&
    Math.abs(ball.x - ownGoalX) < 330;
  if (ballComing) {
    // Rush the ball's line: cut the angle, fast.
    const t = Math.min(1, Math.abs(ball.x - ownGoalX) / 330);
    const ix = ownGoalX + (ball.x - ownGoalX) * (1 - t * 0.5);
    movePlayerToward(p, ix, ball.y, SPRINT_SPEED, dt);
  } else {
    const y = GOAL_MOUTH_MID + (ball.y - GOAL_MOUTH_MID) * 0.42;
    const x = ownGoalX + (ball.x - ownGoalX) * 0.06;
    movePlayerToward(p, x, y, WALK_SPEED, dt);
  }
}

// One AI tick for an outfield player. `controlled` is the human's player
// (skipped) and `now` is the match clock in seconds.
export function updateOutfieldAI(p, state, dt, now) {
  const ball = state.ball;
  const hasBall = ball.owner && ball.owner.team === p.team;
  const carrier = ball.owner;

  if (!carrier) {
    // Loose ball: the closest two of each team chase it, the rest hold shape.
    const chasers = state.players
      .filter((q) => q.team === p.team && q.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    if (chasers[0] === p || chasers[1] === p) {
      movePlayerToward(p, ball.x, ball.y, SPRINT_SPEED, dt);
    } else {
      const spot = defensiveSpot(p, ball);
      movePlayerToward(p, spot.x, spot.y, WALK_SPEED, dt);
    }
    return;
  }

  if (hasBall) {
    if (carrier === p) {
      // The carrier is driven by decideCarrierAction (away) or the human.
      return;
    }
    const spot = attackingSpot(p, ball);
    // Forwards make runs in behind when the carrier is near the box.
    if (p.role === 'FW') {
      const goalX = p.team === 0 ? PITCH_W : 0;
      const nearBox = Math.abs(carrier.x - goalX) < 420;
      if (nearBox) {
        movePlayerToward(p, goalX - (p.team === 0 ? 90 : -90), p.y, SPRINT_SPEED, dt);
        return;
      }
    }
    movePlayerToward(p, spot.x, spot.y, WALK_SPEED, dt);
    return;
  }

  // Defending: the nearest player presses, the next one covers, the rest drop.
  const pressers = state.players
    .filter((q) => q.team === p.team && q.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, carrier.x, carrier.y) - dist(b.x, b.y, carrier.x, carrier.y));
  if (pressers[0] === p) {
    movePlayerToward(p, carrier.x, carrier.y, SPRINT_SPEED, dt);
    tryTackle(ball, p, now);
  } else if (pressers[1] === p) {
    const goalX = p.team === 0 ? 0 : PITCH_W;
    movePlayerToward(p, (carrier.x + goalX) / 2, (carrier.y + GOAL_MOUTH_MID) / 2, WALK_SPEED, dt);
  } else {
    const spot = defensiveSpot(p, ball);
    movePlayerToward(p, spot.x, spot.y, WALK_SPEED, dt);
  }
}

// What the away carrier does with the ball: dribble up, pass under pressure,
// or shoot when the goal is in range. Called on a short decision timer.
export function decideCarrierAction(carrier, state, ball) {
  const goalX = carrier.team === 0 ? PITCH_W : 0;
  const goalDist = dist(carrier.x, carrier.y, goalX, GOAL_MOUTH_MID);
  const presser = state.players
    .filter((q) => q.team !== carrier.team && q.role !== 'GK')
    .reduce((best, q) => {
      const d = dist(q.x, q.y, carrier.x, carrier.y);
      return !best || d < best.d ? { q, d } : best;
    }, null);
  const pressured = presser && presser.d < 46;

  if (goalDist < 330 && (!pressured || Math.random() < 0.6)) {
    // Shoot: aim at the far post from the keeper's position.
    const keeper = state.players.find((q) => q.team !== carrier.team && q.role === 'GK');
    const aimY =
      keeper && keeper.y < GOAL_MOUTH_MID
        ? GOAL_MOUTH_MID + 34 + Math.random() * 12
        : GOAL_MOUTH_MID - 34 - Math.random() * 12;
    shootBall(ball, goalX, aimY, 0.9 + Math.random() * 0.2);
    return 'shoot';
  }
  if (pressured) {
    // Pass to the most open teammate (furthest from any opponent).
    const mates = state.players.filter((q) => q.team === carrier.team && q !== carrier);
    let bestMate = mates[0];
    let bestRoom = -1;
    for (const m of mates) {
      const nearestFoe = Math.min(
        ...state.players
          .filter((q) => q.team !== carrier.team)
          .map((q) => dist(q.x, q.y, m.x, m.y)),
      );
      if (nearestFoe > bestRoom) {
        bestRoom = nearestFoe;
        bestMate = m;
      }
    }
    if (bestMate) {
      passBall(ball, carrier, bestMate);
      return 'pass';
    }
  }
  // Dribble: head for goal, steering around the nearest defender.
  const foe = presser ? presser.q : null;
  let tx = goalX;
  let ty = GOAL_MOUTH_MID + (carrier.y < GOAL_MOUTH_MID ? -60 : 60);
  if (foe && dist(foe.x, foe.y, carrier.x, carrier.y) < 90) {
    ty = carrier.y + (foe.y > carrier.y ? -70 : 70);
  }
  carrier.dribbleTarget = { x: tx, y: ty };
  return 'dribble';
}
