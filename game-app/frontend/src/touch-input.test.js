import { expect, it, vi } from 'vitest';
import { createGame, step } from './game.js';
import { combineTouch, touchInput } from './touch-input.js';

function control(action) {
  const captures = new Set();
  const classes = new Set();
  return Object.assign(new EventTarget(), {
    dataset: { drive: action },
    classList: {
      add: value => classes.add(value),
      remove: value => classes.delete(value),
      contains: value => classes.has(value),
      toggle: (value, active) => active ? classes.add(value) : classes.delete(value),
    },
    setPointerCapture: id => captures.add(id),
    hasPointerCapture: id => captures.has(id),
    releasePointerCapture: vi.fn(id => captures.delete(id)),
  });
}

function pointer(button, type, pointerId, pointerType = 'touch') {
  button.dispatchEvent(Object.assign(new Event(type), { pointerId, pointerType }));
}

const neutral = { steer: 0, accelerate: false, brake: false };

function setup(canDrive = () => true) {
  const buttons = ['left', 'right', 'brake', 'accelerate'].map(control);
  const input = touchInput({ querySelectorAll: () => buttons }, canDrive);
  return { input, buttons };
}

it('holds any pedal with steering and releases each finger independently', () => {
  const { input, buttons: [left, right, brake, accelerate] } = setup();
  pointer(accelerate, 'pointerdown', 1);
  pointer(left, 'pointerdown', 2);
  expect(input.read()).toEqual({ steer: -1, accelerate: true, brake: false });
  pointer(left, 'pointermove', 2);
  expect(input.read().steer).toBe(-1);
  pointer(left, 'pointerup', 2);
  expect(input.read()).toEqual({ ...neutral, accelerate: true });
  pointer(accelerate, 'pointerup', 1);
  pointer(brake, 'pointerdown', 3);
  pointer(right, 'pointerdown', 4);
  expect(input.read()).toEqual({ steer: 1, accelerate: false, brake: true });
  pointer(brake, 'pointerup', 3);
  pointer(right, 'pointerup', 4);
  expect(input.read()).toEqual(neutral);
});

it('retains a control with two fingers and cancels opposite steering', () => {
  const { input, buttons: [left, right] } = setup();
  pointer(left, 'pointerdown', 1);
  pointer(left, 'pointerdown', 2);
  pointer(left, 'pointerup', 1);
  expect(left.classList.contains('is-held')).toBe(true);
  expect(input.read().steer).toBe(-1);
  pointer(right, 'pointerdown', 3);
  expect(input.read().steer).toBe(0);
  pointer(left, 'lostpointercapture', 2);
  expect(left.classList.contains('is-held')).toBe(false);
  expect(input.read().steer).toBe(1);
});

it('samples one fast steering tap, discards canceled taps, and clears captures', () => {
  const { input, buttons: [left, right, brake] } = setup();
  pointer(left, 'pointerdown', 1);
  pointer(left, 'pointerup', 1);
  pointer(left, 'lostpointercapture', 1);
  expect(input.read().steer).toBe(-1);
  expect(input.read()).toEqual(neutral);
  pointer(right, 'pointerdown', 2);
  pointer(right, 'pointercancel', 2);
  expect(input.read()).toEqual(neutral);
  pointer(right, 'pointerdown', 3);
  pointer(right, 'lostpointercapture', 3);
  expect(input.read()).toEqual(neutral);
  pointer(left, 'pointerdown', 4);
  pointer(brake, 'pointerdown', 5);
  input.clear();
  expect(input.read()).toEqual(neutral);
  expect(left.releasePointerCapture).toHaveBeenCalledWith(4);
  expect(brake.releasePointerCapture).toHaveBeenCalledWith(5);
  pointer(left, 'pointerup', 4);
  expect(input.read()).toEqual(neutral);
});

it('ignores mouse activation and input outside gameplay', () => {
  let running = false;
  const { input, buttons: [left] } = setup(() => running);
  pointer(left, 'pointerdown', 1);
  running = true;
  pointer(left, 'pointerdown', 2, 'mouse');
  expect(input.read()).toEqual(neutral);
  pointer(left, 'pointerdown', 3);
  expect(input.read().steer).toBe(-1);
});

it('preserves keyboard/controller input and uses the existing brake priority', () => {
  const driving = { steer: 0.35, accelerate: 0.7, brake: 0.3 };
  expect(combineTouch(driving, neutral)).toEqual(driving);
  const game = createGame({ traffic: 'light' });
  game.status = 'running';
  game.speed = 10;
  const input = combineTouch(driving, { steer: -1, accelerate: true, brake: true });
  expect(input).toEqual({ steer: -1, accelerate: 1, brake: 1 });
  step(game, input, 1 / 60);
  expect(game.speed).toBeLessThan(10);
  expect(game.x).toBeLessThan(0);
});
