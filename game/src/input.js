// Keyboard + mouse input for Floodlit Cup Final.
// One file, one job: turn raw DOM events into a small, testable input state
// the game loop reads each frame. No game logic lives here.

export function createInput(canvas, toPitch) {
  const keys = new Set();
  const pressed = new Set(); // edge-triggered keys, consumed once per frame
  const mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };

  const KEY_ALIASES = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    KeyW: 'up',
    KeyS: 'down',
    KeyA: 'left',
    KeyD: 'right',
  };

  function onKeyDown(e) {
    if (e.code === 'Tab') e.preventDefault();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    const alias = KEY_ALIASES[e.code];
    if (alias) keys.add(alias);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.add('sprint');
    if (!e.repeat) pressed.add(e.code);
  }

  function onKeyUp(e) {
    const alias = KEY_ALIASES[e.code];
    if (alias) keys.delete(alias);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.delete('sprint');
  }

  function onMouseMove(e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
  }

  function onMouseDown(e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left;
    mouse.y = e.clientY - r.top;
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    // Held movement direction, normalised, or null.
    moveDir() {
      let dx = 0;
      let dy = 0;
      if (keys.has('left')) dx -= 1;
      if (keys.has('right')) dx += 1;
      if (keys.has('up')) dy -= 1;
      if (keys.has('down')) dy += 1;
      if (dx === 0 && dy === 0) return null;
      const len = Math.hypot(dx, dy);
      return { x: dx / len, y: dy / len };
    },
    sprinting() {
      return keys.has('sprint');
    },
    // True once for the frame the key went down; call once per frame.
    wasPressed(code) {
      return pressed.has(code);
    },
    consumePressed() {
      pressed.clear();
    },
    // True once for the frame the mouse was clicked; call once per frame.
    click() {
      if (!mouse.clicked) return null;
      mouse.clicked = false;
      const p = toPitch(mouse.clickX, mouse.clickY);
      return { x: p.x, y: p.y, screenX: mouse.clickX, screenY: mouse.clickY };
    },
    mousePos() {
      return { x: mouse.x, y: mouse.y };
    },
  };
}
