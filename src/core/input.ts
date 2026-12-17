/**
 * Shared keyboard / mouse state. Only one scene is active at a time, so a
 * single input object is shared instead of every Player installing its own
 * listeners. Mouse deltas accumulate while the pointer is locked and are
 * consumed once per frame by the active player.
 */
export const input = {
  keys: new Set<string>(),
  locked: false,
  mouseX: 0,
  mouseY: 0,
  /** Returns and clears the mouse movement accumulated since the last call. */
  consumeMouse(): [number, number] {
    const d: [number, number] = [this.mouseX, this.mouseY];
    this.mouseX = this.mouseY = 0;
    return d;
  },
};

export function installInput(canvas: HTMLElement): void {
  window.addEventListener('keydown', (e) => {
    input.keys.add(e.code);
    if (input.locked && (e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.code));
  window.addEventListener('blur', () => input.keys.clear());
  document.addEventListener('mousemove', (e) => {
    if (!input.locked) return;
    input.mouseX += e.movementX;
    input.mouseY += e.movementY;
  });
  document.addEventListener('pointerlockchange', () => {
    input.locked = document.pointerLockElement === canvas;
    if (!input.locked) input.keys.clear();
    input.mouseX = input.mouseY = 0;
  });
}

/** Requests pointer lock; ignores the rejection browsers throw on rapid re-lock. */
export function requestLock(canvas: HTMLElement): void {
  try {
    const p = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
    p?.catch?.(() => {});
  } catch { /* ignore */ }
}
