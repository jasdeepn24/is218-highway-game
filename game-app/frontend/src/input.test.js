import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keyboard } from './input.js';

// Test-only Strategy prototype. A selected input source supplies read() and clear().
function keyboardStrategy(target, onPause) {
  const held = new Set();
  const bindings = {
    accelerate: ['KeyW', 'ArrowUp'],
    brake: ['KeyS', 'ArrowDown'],
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
    pause: ['KeyP', 'Escape'],
  };
  const supported = new Set(Object.values(bindings).flat());
  const active = action => bindings[action].some(code => held.has(code));

  target.addEventListener('keydown', event => {
    if (!supported.has(event.code)) return;
    event.preventDefault();
    if (bindings.pause.includes(event.code)) {
      if (!event.repeat) onPause();
    } else {
      held.add(event.code);
    }
  });
  target.addEventListener('keyup', event => held.delete(event.code));
  return {
    clear: () => held.clear(),
    read: () => ({
      accelerate: active('accelerate'), brake: active('brake'),
      steer: Number(active('right')) - Number(active('left')),
    }),
  };
}

const neutral = { accelerate: false, brake: false, steer: 0 };

describe.each([
  ['direct keyboard', (target, onPause) => keyboard(onPause)],
  ['keyboard Strategy prototype', keyboardStrategy],
])('%s contract', (name, createInput) => {
  let target;
  let pause;
  let input;

  beforeEach(() => {
    target = new EventTarget();
    vi.stubGlobal('window', target);
    pause = vi.fn();
    input = createInput(target, pause);
  });
  afterEach(() => vi.unstubAllGlobals());

  function key(code, type = 'keydown', repeat = false) {
    const event = Object.assign(new Event(type, { cancelable: true }), { code, repeat });
    target.dispatchEvent(event);
    return event;
  }

  it('maps WASD and resets released keys', () => {
    expect(input.read()).toEqual(neutral);
    key('KeyW');
    key('KeyA');
    expect(input.read()).toEqual({ ...neutral, accelerate: true, steer: -1 });
    key('KeyW', 'keyup');
    key('KeyA', 'keyup');
    key('KeyS');
    key('KeyD');
    expect(input.read()).toEqual({ ...neutral, brake: true, steer: 1 });
    key('KeyS', 'keyup');
    key('KeyD', 'keyup');
    expect(input.read()).toEqual(neutral);
  });

  it('supports arrow aliases and keeps an action held when one alias is released', () => {
    key('KeyW');
    key('ArrowUp');
    key('ArrowDown');
    key('ArrowRight');
    key('KeyW', 'keyup');
    expect(input.read()).toEqual({ accelerate: true, brake: true, steer: 1 });
    key('ArrowLeft');
    expect(input.read().steer).toBe(0);
    key('ArrowRight', 'keyup');
    expect(input.read().steer).toBe(-1);
    key('ArrowUp', 'keyup');
    expect(input.read().accelerate).toBe(false);
  });

  it('clears held driving inputs before resuming', () => {
    key('ArrowUp');
    key('KeyS');
    key('KeyD');
    input.clear();
    expect(input.read()).toEqual(neutral);
  });

  it('calls pause once per press for P and Escape and ignores held repeats', () => {
    for (const code of ['KeyP', 'Escape']) {
      expect(key(code).defaultPrevented).toBe(true);
      key(code, 'keydown', true);
      key(code, 'keyup');
    }
    expect(pause).toHaveBeenCalledTimes(2);
    expect(input.read()).toEqual(neutral);
  });

  it('preserves unrelated browser keys and suppresses handled keys', () => {
    expect(key('Tab').defaultPrevented).toBe(false);
    expect(input.read()).toEqual(neutral);
    expect(key('ArrowDown').defaultPrevented).toBe(true);
    expect(input.read().brake).toBe(true);
  });
});

it('samples a sub-tick steering tap exactly once', () => {
  const target = new EventTarget();
  vi.stubGlobal('window', target);
  try {
    const input = keyboard(() => {});
    for (const type of ['keydown', 'keyup']) {
      target.dispatchEvent(Object.assign(new Event(type), { code: 'ArrowRight' }));
    }
    expect(input.read().steer).toBe(1);
    expect(input.read().steer).toBe(0);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('ignores keyboard auto-repeat after losing held input', () => {
  const target = new EventTarget();
  vi.stubGlobal('window', target);
  try {
    const input = keyboard(() => {});
    const down = repeat => target.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyW', repeat }));
    down(false);
    input.clear();
    down(true);
    expect(input.read()).toEqual(neutral);
    down(false);
    expect(input.read().accelerate).toBe(true);
  } finally {
    vi.unstubAllGlobals();
  }
});
