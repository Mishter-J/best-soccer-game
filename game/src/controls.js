// Sunset Strikers — keyboard and mouse, read fresh every frame.
// One job: turn keys and clicks into intents (move, sprint, pass, shoot,
// pause, confirm). It never moves a player itself; the match layer does.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_SHOOT = 'shoot';
export const ACTION_PASS = 'pass';
export const ACTION_SPRINT = 'sprint';

const KEY_BINDINGS = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ShiftLeft: ACTION_SPRINT,
  ShiftRight: ACTION_SPRINT,
  Space: ACTION_SHOOT,
  KeyX: ACTION_PASS,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  Enter: ACTION_CONFIRM,
  KeyM: 'mute',
};

export function createControls(canvas) {
  const held = new Set();
  const pressed = new Set(); // edge-triggered: consumed once per frame
  let mouse = { x: 0, y: 0, clicked: false, down: false };

  function onKeyDown(e) {
    const action = KEY_BINDINGS[e.code];
    if (!action) return;
    e.preventDefault();
    if (!e.repeat) pressed.add(action);
    held.add(action);
  }
  function onKeyUp(e) {
    const action = KEY_BINDINGS[e.code];
    if (action) held.delete(action);
  }
  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
  }
  function onMouseDown(e) {
    onMouseMove(e);
    mouse.down = true;
    mouse.clicked = true;
  }
  function onMouseUp() {
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    /** The held movement direction, normalised, or null when idle. */
    moveVector() {
      let x = 0;
      let y = 0;
      if (held.has('left')) x -= 1;
      if (held.has('right')) x += 1;
      if (held.has('up')) y -= 1;
      if (held.has('down')) y += 1;
      if (x === 0 && y === 0) return null;
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    held(action) {
      return held.has(action);
    },
    /** True once, on the frame the key or click went down. */
    pressed(action) {
      return pressed.has(action);
    },
    mouse() {
      return mouse;
    },
    /** Call at the end of each frame: edge triggers fire exactly once. */
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
    },
  };
}
