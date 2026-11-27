// Keyboard and mouse controls. Arrow keys or W/S/A/D fly, Q/E work the rudder, Shift/Ctrl or the
// mouse wheel set the throttle; click to capture the mouse and fly with it as a stick that eases
// back to centre. One-shot keys (gear, flaps, camera, pause) come out as a queue of actions.

const KEY_ACTIONS = {
  KeyG: 'gear', KeyF: 'flaps', KeyX: 'drop', KeyC: 'camera', KeyP: 'pause', Escape: 'pause', KeyR: 'restart', Enter: 'confirm', KeyM: 'mute', KeyH: 'help',
};

export function createInput(canvas) {
  const down = new Set();
  const actions = [];
  const mouse = { x: 0, y: 0, captured: false };
  let wheel = 0;

  window.addEventListener('keydown', (e) => {
    if (e.repeat) { if (!KEY_ACTIONS[e.code]) down.add(e.code); return; }
    down.add(e.code);
    if (KEY_ACTIONS[e.code]) actions.push(KEY_ACTIONS[e.code]);
    if (/^Digit[1-7]$/.test(e.code)) actions.push('mission' + e.code.slice(5));
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => down.clear());
  window.addEventListener('wheel', (e) => { wheel += Math.sign(e.deltaY); }, { passive: true });
  canvas.addEventListener('click', () => { if (canvas.requestPointerLock) canvas.requestPointerLock(); });
  document.addEventListener('pointerlockchange', () => {
    mouse.captured = document.pointerLockElement === canvas;
    if (!mouse.captured) { mouse.x = 0; mouse.y = 0; }
  });
  document.addEventListener('mousemove', (e) => {
    if (!mouse.captured) return;
    mouse.x = Math.max(-1, Math.min(1, mouse.x + e.movementX / 260));
    mouse.y = Math.max(-1, Math.min(1, mouse.y + e.movementY / 260));
  });

  const axis = (neg, pos) => (pos.some((k) => down.has(k)) ? 1 : 0) - (neg.some((k) => down.has(k)) ? 1 : 0);

  /** Read the stick, rudder, throttle change and brakes for this frame. */
  function sample(dt) {
    // The mouse stick drifts back to centre so it never stays stuck in a turn.
    mouse.x *= Math.max(0, 1 - 1.6 * dt);
    mouse.y *= Math.max(0, 1 - 1.6 * dt);
    const keyPitch = axis(['ArrowUp', 'KeyW'], ['ArrowDown', 'KeyS']);
    const keyRoll = axis(['ArrowLeft', 'KeyA'], ['ArrowRight', 'KeyD']);
    const throttle = axis(['ControlLeft', 'ControlRight', 'Minus'], ['ShiftLeft', 'ShiftRight', 'Equal']) * dt * 0.5 - wheel * 0.05;
    wheel = 0;
    return {
      pitch: Math.max(-1, Math.min(1, keyPitch + mouse.y)),
      roll: Math.max(-1, Math.min(1, keyRoll + mouse.x)),
      yaw: axis(['KeyQ'], ['KeyE']),
      throttle,
      brakes: down.has('Space') || down.has('KeyB'),
    };
  }

  return { sample, actions, mouse };
}
