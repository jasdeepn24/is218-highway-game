export function keyboard(onPause) {
  const held = new Set();
  let pendingTap = 0;
  const controls = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyP', 'Escape']);
  window.addEventListener('keydown', event => {
    if (!controls.has(event.code) || event.target?.tagName === 'SELECT' || event.target?.closest?.('dialog[open]')) return;
    event.preventDefault();
    if (event.code === 'KeyP' || event.code === 'Escape') {
      if (!event.repeat) onPause();
    } else {
      if (event.repeat && !held.has(event.code)) return;
      held.add(event.code);
      if (!event.repeat) {
        if (event.code === 'KeyA' || event.code === 'ArrowLeft') pendingTap = -1;
        if (event.code === 'KeyD' || event.code === 'ArrowRight') pendingTap = 1;
      }
    }
  });
  window.addEventListener('keyup', event => held.delete(event.code));
  return {
    clear() {
      held.clear();
      pendingTap = 0;
    },
    read() {
      const right = held.has('KeyD') || held.has('ArrowRight');
      const left = held.has('KeyA') || held.has('ArrowLeft');
      // A press and release can both land between two fixed simulation ticks.
      const steer = right || left ? Number(right) - Number(left) : pendingTap;
      pendingTap = 0;
      return { accelerate: held.has('KeyW') || held.has('ArrowUp'),
        brake: held.has('KeyS') || held.has('ArrowDown'), steer };
    },
  };
}
