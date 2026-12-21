// Keyboard and mouse: arrows/WASD fly, Shift/Ctrl or W/S work the throttle,
// the mouse steers toward the cursor when held, G gear, F flaps, C camera.

export function makeInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    mouseX: 0.5,
    mouseY: 0.5,
    mouseHeld: false,
    pressed: new Set(),
    anyKey: false,
  };
  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (!keys.has(key)) input.pressed.add(key);
    keys.add(key);
    input.anyKey = true;
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (event.clientX - rect.left) / rect.width;
    input.mouseY = (event.clientY - rect.top) / rect.height;
  });
  canvas.addEventListener('mousedown', () => { input.mouseHeld = true; input.anyKey = true; });
  window.addEventListener('mouseup', () => { input.mouseHeld = false; });
  return input;
}

export function readControls(input) {
  const k = input.keys;
  let rollInput = 0;
  let pitchInput = 0;
  if (k.has('arrowleft') || k.has('a')) rollInput -= 1;
  if (k.has('arrowright') || k.has('d')) rollInput += 1;
  if (k.has('arrowup')) pitchInput += 1; // pull up
  if (k.has('arrowdown')) pitchInput -= 1;
  if (input.mouseHeld) {
    rollInput += (input.mouseX - 0.5) * 2.4;
    pitchInput += (0.5 - input.mouseY) * 2.2;
  }
  let throttleDelta = 0;
  if (k.has('shift') || k.has('w')) throttleDelta += 1;
  if (k.has('control') || k.has('s')) throttleDelta -= 1;
  const controls = {
    rollInput,
    pitchInput,
    throttleDelta,
    toggleGear: input.pressed.has('g'),
    cycleFlaps: input.pressed.has('f'),
    toggleCamera: input.pressed.has('c'),
    pause: input.pressed.has('p'),
    mute: input.pressed.has('m'),
    restart: input.pressed.has('r'),
    confirm: input.pressed.has('enter') || input.pressed.has(' '),
    nextSortie: input.pressed.has('n'),
  };
  input.pressed.clear();
  return controls;
}
