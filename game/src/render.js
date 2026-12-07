// Rendering for Floodlit Cup Final — everything the eye sees.
// One file, one job: pitch, stands and crowd, players, ball, scoreboard HUD
// and every overlay (start, goal, half-time, full-time, pause). The game
// logic never draws, and this file never decides.

import {
  BALL_RADIUS,
  CANVAS_H,
  CANVAS_W,
  GOAL_DEPTH,
  GOAL_MOUTH_BOTTOM,
  GOAL_MOUTH_MID,
  GOAL_MOUTH_TOP,
  MINUTES_PER_HALF,
  PITCH_H,
  PITCH_W,
  TEAMS,
} from './config.js';

// Crowd dots are fixed at build time so the stands never flicker.
function buildCrowd() {
  const dots = [];
  const colors = ['#e8e4d8', '#c9ced6', '#d7263d', '#2563eb', '#f4d35e', '#7fb069', '#ef8354', '#ffffff'];
  let seed = 20261207;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (const band of ['top', 'bottom']) {
    for (let i = 0; i < 340; i++) {
      dots.push({
        band,
        x: 30 + rnd() * (CANVAS_W - 60),
        y: rnd() * 26,
        r: 2.2 + rnd() * 2.4,
        color: colors[Math.floor(rnd() * colors.length)],
        phase: rnd() * Math.PI * 2,
      });
    }
  }
  return dots;
}

const CROWD = buildCrowd();

export function pitchTransform() {
  const hudH = 56;
  const standH = 34;
  const availW = CANVAS_W - 2 * 64;
  const availH = CANVAS_H - hudH - standH * 2 - 8;
  const scale = Math.min(availW / PITCH_W, availH / PITCH_H);
  return {
    scale,
    ox: (CANVAS_W - PITCH_W * scale) / 2,
    oy: hudH + standH + (availH - PITCH_H * scale) / 2,
  };
}

export function toPitch(sx, sy) {
  const t = pitchTransform();
  return { x: (sx - t.ox) / t.scale, y: (sy - t.oy) / t.scale };
}

export function toScreen(px, py) {
  const t = pitchTransform();
  return { x: t.ox + px * t.scale, y: t.oy + py * t.scale };
}

function drawPitch(ctx, t) {
  const { ox, oy, scale } = t;
  const W = PITCH_W * scale;
  const H = PITCH_H * scale;
  // Night grass: mowing stripes under the floodlights.
  const stripes = 11;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2e8b47' : '#27803d';
    ctx.fillRect(ox + (W / stripes) * i, oy, W / stripes + 1, H);
  }
  // Floodlight glow: bright in the middle, darker toward the corners.
  const glow = ctx.createRadialGradient(
    ox + W / 2, oy + H / 2, H * 0.25,
    ox + W / 2, oy + H / 2, W * 0.72,
  );
  glow.addColorStop(0, 'rgba(255,255,210,0.10)');
  glow.addColorStop(1, 'rgba(0,0,20,0.28)');
  ctx.fillStyle = glow;
  ctx.fillRect(ox, oy, W, H);

  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.strokeRect(ox, oy, W, H);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(ox + W / 2, oy);
  ctx.lineTo(ox + W / 2, oy + H);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ox + W / 2, oy + H / 2, 62 * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(ox + W / 2, oy + H / 2, 3, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? ox : ox + W;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(x0, oy + 120 * scale, dir * 130 * scale, 380 * scale);
    ctx.strokeRect(x0, oy + 205 * scale, dir * 52 * scale, 210 * scale);
    ctx.beginPath();
    ctx.arc(x0 + dir * 92 * scale, oy + H / 2, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [
    [ox, oy, 0],
    [ox + W, oy, Math.PI / 2],
    [ox + W, oy + H, Math.PI],
    [ox, oy + H, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 12 * scale, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoal(ctx, t, side) {
  const { ox, oy, scale } = t;
  const W = PITCH_W * scale;
  const yTop = oy + GOAL_MOUTH_TOP * scale;
  const yBot = oy + GOAL_MOUTH_BOTTOM * scale;
  const xLine = side === 0 ? ox : ox + W;
  const xBack = side === 0 ? ox - GOAL_DEPTH * scale : ox + W + GOAL_DEPTH * scale;
  // Net: faint grid behind the line.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = yTop + ((yBot - yTop) / 4) * i;
    ctx.beginPath();
    ctx.moveTo(xLine, y);
    ctx.lineTo(xBack, y);
    ctx.stroke();
  }
  for (let i = 0; i <= 3; i++) {
    const x = xLine + ((xBack - xLine) / 3) * i;
    ctx.beginPath();
    ctx.moveTo(x, yTop);
    ctx.lineTo(x, yBot);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(xBack, yTop);
  ctx.lineTo(xLine, yTop);
  ctx.lineTo(xLine, yBot);
  ctx.lineTo(xBack, yBot);
  ctx.stroke();
}

function drawCrowd(ctx, state, now) {
  const excite = state.crowdExcite;
  for (const d of CROWD) {
    const baseY = d.band === 'top' ? 62 + d.y : CANVAS_H - 30 + d.y;
    const jump = excite * Math.abs(Math.sin(now * 9 + d.phase)) * 7;
    ctx.fillStyle = d.color;
    ctx.globalAlpha = 0.55 + excite * 0.45;
    ctx.beginPath();
    ctx.arc(d.x, baseY - jump, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Stand boards.
  ctx.fillStyle = '#101828';
  ctx.fillRect(0, 56, CANVAS_W, 6);
  ctx.fillRect(0, CANVAS_H - 6, CANVAS_W, 6);
  ctx.fillStyle = '#f4d35e';
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FLOODLIT CUP FINAL  •  NORTH STAND', CANVAS_W / 2, 55);
}

function drawPlayer(ctx, p, state, t) {
  const s = toScreen(p.x, p.y);
  const r = 13 * t.scale;
  const team = TEAMS[p.team];
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(s.x + 2, s.y + r * 0.75, r * 0.95, r * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring.
  if (state.controlled === p && state.phase !== 'menu') {
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 5, 0, Math.PI * 2);
    ctx.stroke();
    // Stamina bar above the controlled player.
    const w = 34;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(s.x - w / 2, s.y - r - 13, w, 5);
    ctx.fillStyle = p.stamina > 30 ? '#4ade80' : '#facc15';
    ctx.fillRect(s.x - w / 2 + 1, s.y - r - 12, (w - 2) * (p.stamina / 100), 3);
  }
  // Shirt.
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(s.x, s.y);
  ctx.lineTo(s.x + p.faceX * r * 0.9, s.y + p.faceY * r * 0.9);
  ctx.stroke();
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.max(9, 11 * t.scale)}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), s.x, s.y + 0.5);
  ctx.textBaseline = 'alphabetic';
}

function drawBall(ctx, ball, t) {
  const s = toScreen(ball.x, ball.y);
  const liftPx = ball.z * 0.55 * t.scale;
  // Trail on hard shots.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 380 && ball.trail.length > 1) {
    for (let i = 0; i < ball.trail.length; i++) {
      const tp = ball.trail[i];
      const ts = toScreen(tp.x, tp.y);
      ctx.fillStyle = `rgba(255,255,255,${(i / ball.trail.length) * 0.25})`;
      ctx.beginPath();
      ctx.arc(ts.x, ts.y - tp.z * 0.55 * t.scale, 5 * t.scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Shadow stays on the grass; the ball rises above it.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(s.x, s.y + 4, BALL_RADIUS * t.scale, 3.5 * t.scale, 0, 0, Math.PI * 2);
  ctx.fill();
  const r = BALL_RADIUS * t.scale * (1 + ball.z * 0.0012);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(s.x, s.y - liftPx, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Spin mark.
  ctx.fillStyle = '#1f2937';
  const sx = s.x + Math.cos(ball.spin) * r * 0.45;
  const sy = s.y - liftPx + Math.sin(ball.spin) * r * 0.45;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
}

function formatClock(state) {
  const halfMinutes = (state.half - 1) * MINUTES_PER_HALF;
  const shown = halfMinutes + (state.clockReal / 90) * MINUTES_PER_HALF;
  const totalSeconds = Math.floor(shown * 60);
  const mm = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const ss = String(totalSeconds % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function drawScoreboard(ctx, state) {
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, CANVAS_W, 56);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 54, CANVAS_W, 2);
  // Team chips.
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = TEAMS[0].shirt;
  ctx.fillRect(28, 16, 14, 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText('ROVERS', 50, 29);
  ctx.textAlign = 'right';
  ctx.fillStyle = TEAMS[1].shirt;
  ctx.fillRect(CANVAS_W - 42, 16, 14, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('CITY', CANVAS_W - 50, 29);
  // Score, clock and half, centred.
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px Arial, sans-serif';
  const score = `${state.score[0]}  –  ${state.score[1]}`;
  ctx.fillText(score, CANVAS_W / 2 - 78, 29);
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillStyle = '#f4d35e';
  ctx.fillText(formatClock(state), CANVAS_W / 2 + 58, 29);
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillStyle = '#94a3b8';
  const halfLabel = state.phase === 'fulltime' ? 'FULL TIME' : state.half === 1 ? '1ST HALF' : '2ND HALF';
  ctx.fillText(halfLabel, CANVAS_W / 2 + 58, 47);
  // Small cup label on the left of the score.
  ctx.textAlign = 'left';
  ctx.font = '11px Arial, sans-serif';
  ctx.fillStyle = '#64748b';
  ctx.fillText('FLOODLIT CUP FINAL', 250, 29);
  ctx.textBaseline = 'alphabetic';
}

function overlayPanel(ctx, title, lines, accent = '#f4d35e') {
  const w = 640;
  const h = 120 + lines.length * 30;
  const x = (CANVAS_W - w) / 2;
  const y = (CANVAS_H - h) / 2 - 20;
  ctx.fillStyle = 'rgba(5,10,24,0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#0b1220';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText(title, CANVAS_W / 2, y + 52);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '17px Arial, sans-serif';
  lines.forEach((line, i) => {
    ctx.fillText(line, CANVAS_W / 2, y + 92 + i * 30);
  });
}

function drawTrophy(ctx, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.fillStyle = '#f4d35e';
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 2;
  // Cup bowl.
  ctx.beginPath();
  ctx.moveTo(-26, -34);
  ctx.lineTo(26, -34);
  ctx.quadraticCurveTo(22, 2, 0, 6);
  ctx.quadraticCurveTo(-22, 2, -26, -34);
  ctx.fill();
  ctx.stroke();
  // Handles.
  ctx.beginPath();
  ctx.arc(-30, -18, 11, Math.PI * 0.4, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(30, -18, 11, -Math.PI * 0.5, Math.PI * 0.6);
  ctx.stroke();
  // Stem and base.
  ctx.fillRect(-4, 6, 8, 16);
  ctx.fillRect(-18, 22, 36, 7);
  ctx.fillRect(-24, 29, 48, 6);
  ctx.restore();
}

export function render(ctx, state, now) {
  const t = pitchTransform();
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#0a0f1e';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.save();
  if (state.shake > 0.5) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawCrowd(ctx, state, now);
  drawPitch(ctx, t);
  drawGoal(ctx, t, 0);
  drawGoal(ctx, t, 1);
  // Players sorted so lower ones draw last (slight depth cue).
  const players = [...state.players].sort((a, b) => a.y - b.y);
  for (const p of players) drawPlayer(ctx, p, state, t);
  drawBall(ctx, state.ball, t);
  ctx.restore();
  drawScoreboard(ctx, state);

  if (state.phase === 'menu') {
    overlayPanel(ctx, 'FLOODLIT CUP FINAL', [
      'Sunday-league underdogs vs city champions — one night, one trophy.',
      'Move: WASD / arrows   •   Pass: X or click a teammate',
      'Shoot: Space or click toward goal   •   Switch: Tab / Q   •   Sprint: Shift',
      'Click the pitch to run there   •   P pause   •   M mute',
      'Press ENTER or click to kick off',
    ]);
  } else if (state.phase === 'kickoff') {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(5,10,24,0.55)';
    ctx.fillRect(0, CANVAS_H / 2 - 46, CANVAS_W, 92);
    ctx.fillStyle = '#f4d35e';
    ctx.font = 'bold 40px Arial, sans-serif';
    ctx.fillText(state.half === 1 ? 'KICK OFF!' : 'SECOND HALF — KICK OFF!', CANVAS_W / 2, CANVAS_H / 2 + 8);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '17px Arial, sans-serif';
    ctx.fillText(
      state.half === 1 ? 'Rovers kick off under the lights' : 'City kick off — 45 minutes to lift the cup',
      CANVAS_W / 2, CANVAS_H / 2 + 36,
    );
  } else if (state.phase === 'goal') {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(5,10,24,0.45)';
    ctx.fillRect(0, CANVAS_H / 2 - 70, CANVAS_W, 140);
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 64px Arial, sans-serif';
    ctx.fillText('GOAL!', CANVAS_W / 2, CANVAS_H / 2 - 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText(
      `${state.lastGoal.scorer} scores for ${TEAMS[state.lastGoal.team].name} — ${state.score[0]}–${state.score[1]}`,
      CANVAS_W / 2, CANVAS_H / 2 + 34,
    );
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '16px Arial, sans-serif';
    ctx.fillText('The North Stand is on its feet', CANVAS_W / 2, CANVAS_H / 2 + 60);
  } else if (state.phase === 'halftime') {
    overlayPanel(ctx, 'HALF TIME', [
      `Rovers ${state.score[0]} – ${state.score[1]} City`,
      state.score[0] > state.score[1]
        ? 'The underdogs lead at the break — can they hold on?'
        : state.score[0] < state.score[1]
          ? 'City lead at the break — Rovers need a second-half storm.'
          : 'Dead level at the break — everything to play for.',
      'Second half kicks off shortly…',
    ]);
  } else if (state.phase === 'fulltime') {
    const [h, a] = state.score;
    const verdict =
      h > a ? 'ROVERS LIFT THE CUP!' : a > h ? 'CITY TAKE THE CUP' : "IT'S A DRAW — SHARED GLORY";
    overlayPanel(ctx, 'FULL TIME', [
      `Rovers ${h} – ${a} City`,
      verdict,
      'Press R or click to play again',
    ], h >= a ? '#f4d35e' : '#93c5fd');
    if (h > a) drawTrophy(ctx, CANVAS_W / 2, 168, 1.1);
    else if (a > h) drawTrophy(ctx, CANVAS_W / 2, 168, 1.1);
  } else if (state.phase === 'paused') {
    overlayPanel(ctx, 'PAUSED', ['Take a breath — the floodlights are waiting.', 'Press P or Esc to resume'], '#93c5fd');
  }
}
