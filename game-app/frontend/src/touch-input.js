export function touchInput(root, canDrive) {
  const held = new Map();
  let pendingTap;

  function holds(action) {
    for (const button of held.values()) {
      if (button.dataset.drive === action) return true;
    }
    return false;
  }

  function release(event) {
    const button = held.get(event.pointerId);
    if (!button || button !== event.currentTarget) return;
    held.delete(event.pointerId);
    button.classList.toggle('is-held', holds(button.dataset.drive));
    if (event.type !== 'pointerup' && pendingTap?.id === event.pointerId) pendingTap = undefined;
  }

  for (const button of root.querySelectorAll('[data-drive]')) {
    button.addEventListener('pointerdown', event => {
      if (!canDrive() || !['touch', 'pen'].includes(event.pointerType) || held.has(event.pointerId)) return;
      const action = button.dataset.drive;
      if (action === 'left' || action === 'right') {
        pendingTap = holds(action === 'left' ? 'right' : 'left') ? undefined
          : { id: event.pointerId, steer: action === 'left' ? -1 : 1 };
      }
      held.set(event.pointerId, button);
      button.classList.add('is-held');
      button.setPointerCapture(event.pointerId);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, release);
    }
    button.addEventListener('contextmenu', event => event.preventDefault());
  }

  return {
    clear() {
      const pointers = [...held];
      held.clear();
      pendingTap = undefined;
      for (const [id, button] of pointers) {
        button.classList.remove('is-held');
        if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
      }
    },
    read() {
      const left = holds('left');
      const right = holds('right');
      const steer = left || right ? Number(right) - Number(left) : (pendingTap?.steer ?? 0);
      pendingTap = undefined;
      return { steer, accelerate: holds('accelerate'), brake: holds('brake') };
    },
  };
}

export function combineTouch(driving, touch) {
  return {
    steer: touch.steer || driving.steer,
    accelerate: Math.max(driving.accelerate, Number(touch.accelerate)),
    brake: Math.max(driving.brake, Number(touch.brake)),
  };
}
