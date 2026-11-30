// input.js — keyboard and mouse, kept as plain state the rest of the game
// reads. Nothing here knows what a key *does*; main.js decides that.

export function createInput(canvas) {
  const input = {
    up: false, down: false, left: false, right: false,
    mouseX: 0, mouseY: 0, mouseDown: false,
    pressed: new Set(), // keys that went down this frame (edge-triggered)
    clicked: false, // left mouse button went down this frame
  };

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
  };

  window.addEventListener('keydown', (event) => {
    const mapped = KEYMAP[event.code];
    if (mapped) {
      input[mapped] = true;
      event.preventDefault();
    }
    if (!event.repeat) input.pressed.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    const mapped = KEYMAP[event.code];
    if (mapped) input[mapped] = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) {
      input.mouseDown = true;
      input.clicked = true;
    }
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  /** Call once per frame after the game has read the edge-triggered sets. */
  input.endFrame = () => {
    input.pressed.clear();
    input.clicked = false;
  };
  return input;
}
