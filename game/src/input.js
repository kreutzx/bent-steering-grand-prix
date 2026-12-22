// input.js — keyboard driving plus mouse: click track cards, start, use item.
export function createInput(canvas, hooks) {
  const keys = new Set();
  const input = { steer: 0, throttle: false, brake: false, drift: false };
  const down = (codes) => codes.some((c) => keys.has(c));
  function refresh() {
    input.steer = (down(['ArrowRight', 'KeyD']) ? 1 : 0) - (down(['ArrowLeft', 'KeyA']) ? 1 : 0);
    input.throttle = down(['ArrowUp', 'KeyW']);
    input.brake = down(['ArrowDown', 'KeyS']);
    input.drift = down(['ShiftLeft', 'ShiftRight', 'KeyK']);
  }
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code); refresh();
    hooks.onKey?.(event.code);
  });
  window.addEventListener('keyup', (event) => { keys.delete(event.code); refresh(); });
  window.addEventListener('blur', () => { keys.clear(); refresh(); });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * 1280;
    const y = (event.clientY - rect.top) / rect.height * 720;
    hooks.onClick?.(x, y);
  });
  return input;
}
