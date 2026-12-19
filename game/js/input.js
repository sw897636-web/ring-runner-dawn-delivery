// input.js — keyboard and mouse for the pilot: pitch, roll, throttle,
// view and reset keys, menu clicks, and drag-to-look-around in the cockpit.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();       // one-shot keys, cleared each frame
  const input = {
    keys, pressed,
    pitchInput: 0,                 // -1 nose down .. +1 nose up
    rollInput: 0,                  // -1 bank left .. +1 bank right
    throttleDelta: 0,
    lookYaw: 0, lookPitch: 0,      // mouse drag offset from straight ahead
    clickX: -1, clickY: -1,        // last menu click, canvas pixels
    anyKeyAt: 0,
  };

  const GAME_KEYS = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyC', 'KeyR', 'KeyM', 'KeyN',
    'Equal', 'Minus', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight',
    'Digit1', 'Digit2', 'Digit3', 'Escape', 'Enter',
  ]);

  window.addEventListener('keydown', (event) => {
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    keys.add(event.code);
    input.anyKeyAt = performance.now();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  let dragging = false, dragX = 0, dragY = 0, dragMoved = 0;
  canvas.addEventListener('pointerdown', (event) => {
    dragging = true; dragMoved = 0;
    dragX = event.clientX; dragY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const dx = event.clientX - dragX, dy = event.clientY - dragY;
    dragMoved += Math.abs(dx) + Math.abs(dy);
    dragX = event.clientX; dragY = event.clientY;
    input.lookYaw = clampLook(input.lookYaw + dx * 0.0035, 1.9);
    input.lookPitch = clampLook(input.lookPitch - dy * 0.0028, 0.75);
  });
  canvas.addEventListener('pointerup', (event) => {
    dragging = false;
    if (dragMoved < 6) {
      const rect = canvas.getBoundingClientRect();
      input.clickX = (event.clientX - rect.left) * canvas.width / rect.width;
      input.clickY = (event.clientY - rect.top) * canvas.height / rect.height;
    }
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    input.throttleDelta += event.deltaY < 0 ? 0.06 : -0.06;
  }, { passive: false });

  // Called once per frame before physics: fold held keys into axes.
  input.sampleAxes = function sampleAxes(dt) {
    const down = (...codes) => codes.some((c) => keys.has(c));
    input.pitchInput =
      (down('KeyS', 'ArrowDown') ? 1 : 0) - (down('KeyW', 'ArrowUp') ? 1 : 0);
    input.rollInput =
      (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0);
    let throttleRate = 0;
    if (down('Equal', 'ShiftLeft', 'ShiftRight')) throttleRate += 0.55;
    if (down('Minus', 'ControlLeft', 'ControlRight')) throttleRate -= 0.55;
    input.throttleDelta += throttleRate * dt;
    // The view drifts gently back to straight ahead when you let go.
    if (!dragging) {
      input.lookYaw *= Math.pow(0.12, dt);
      input.lookPitch *= Math.pow(0.12, dt);
    }
  };

  input.consumePress = function consumePress(code) {
    if (!pressed.has(code)) return false;
    pressed.delete(code);
    return true;
  };
  input.consumeClick = function consumeClick() {
    if (input.clickX < 0) return null;
    const click = { x: input.clickX, y: input.clickY };
    input.clickX = -1; input.clickY = -1;
    return click;
  };
  input.endFrame = function endFrame() {
    pressed.clear();
    input.throttleDelta = 0;
  };
  return input;
}

function clampLook(v, limit) {
  return Math.max(-limit, Math.min(limit, v));
}
