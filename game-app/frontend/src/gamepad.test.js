import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { gamepadInput } from './gamepad.js';
import { navigateMenu } from './controller-menu.js';
import { createGame, step } from './game.js';

const neutral = { steer: 0, accelerate: false, brake: false };
let pad, devices, input, command, disconnect, status;
beforeEach(() => {
  pad = { index: 1, connected: true, mapping: 'standard', axes: [0],
    buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) };
  devices = [null, pad];
  vi.stubGlobal('navigator', { getGamepads: () => devices });
  vi.stubGlobal('window', new EventTarget());
  command = vi.fn(); disconnect = vi.fn(); status = vi.fn();
  input = gamepadInput(command, disconnect, status);
});
afterEach(() => vi.unstubAllGlobals());

it('detects an existing pad, filters drift and rescales the remaining stick travel', () => {
  input.poll(true);
  expect(status).toHaveBeenLastCalledWith('Controller connected');
  for (const [axis, expected] of [[0.13,0], [-0.14,0], [0.57,0.5], [-0.57,-0.5], [1,1]]) {
    pad.axes[0] = axis; input.poll(true);
    expect(input.combine(neutral).steer).toBeCloseTo(expected);
  }
  expect(input.combine({ ...neutral, steer: -1 }).steer).toBe(-1);
});

it('supports late activation and rising edges for every menu button', () => {
  devices = []; input.poll(true);
  expect(status).toHaveBeenLastCalledWith('Press a controller button to activate');
  devices = [null, pad]; pad.buttons[0].pressed = true; input.poll(true);
  expect(command).not.toHaveBeenCalled();
  pad.buttons[0].pressed = false; input.poll(true);
  for (const [id, name] of [[0,'accept'],[1,'back'],[9,'pause'],[12,'up'],[13,'down'],[14,'left'],[15,'right']]) {
    pad.buttons[id].pressed = true; input.poll(true); input.poll(true);
    expect(command).toHaveBeenLastCalledWith(name);
    pad.buttons[id].pressed = false; input.poll(true);
  }
  expect(command).toHaveBeenCalledTimes(7);
});

it('feeds partial RT and LT into the same physics as full keyboard inputs', () => {
  input.poll(true);
  const speedAfterTick = controls => {
    const game = createGame(); game.status = 'running'; game.speed = 20;
    step(game, controls, 1/60, () => 0.5);
    return game.speed;
  };
  pad.buttons[7].value = 0.5; input.poll(true);
  const half = speedAfterTick(input.combine(neutral));
  expect(half).toBeGreaterThan(20);
  expect(half).toBeLessThan(speedAfterTick({ accelerate: true }));
  pad.buttons[6].value = 0.5; input.poll(true);
  const braking = speedAfterTick(input.combine(neutral));
  expect(braking).toBeLessThan(20);
  expect(braking).toBeGreaterThan(speedAfterTick({ brake: true }));
  pad.buttons[6].value = 1; input.poll(true);
  expect(speedAfterTick(input.combine(neutral))).toBe(speedAfterTick({ brake: true }));
});

it('clears held controls on blur, pause, disconnect and reconnect', () => {
  input.poll(true); pad.buttons[7].value = 1; input.poll(true);
  expect(input.combine(neutral).accelerate).toBe(1);
  input.clear(); input.poll(true);
  expect(input.combine(neutral).accelerate).toBe(0);
  input.poll(false); pad.buttons[9].pressed = true; input.poll(true);
  expect(command).not.toHaveBeenCalled();
  window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'), { gamepad: pad }));
  devices = []; input.poll(true);
  expect(disconnect).toHaveBeenCalledTimes(1);
  expect(input.combine({ ...neutral, accelerate: true }).accelerate).toBe(1);
  devices = [pad]; input.poll(true);
  expect(input.combine(neutral).accelerate).toBe(0);
  expect(command).not.toHaveBeenCalled();
  pad.buttons[7].value = 0; pad.buttons[9].pressed = false; input.poll(true);
  pad.buttons[9].pressed = true; input.poll(true);
  expect(command).toHaveBeenLastCalledWith('pause');
  devices = []; input.poll(true);
  expect(disconnect).toHaveBeenCalledTimes(2);
});

it('keeps keyboard input when mapping is unknown or the API is blocked', () => {
  pad.mapping = ''; pad.buttons[9].pressed = true; input.poll(true);
  expect(status).toHaveBeenLastCalledWith(expect.stringContaining('Unsupported'));
  vi.stubGlobal('navigator', { getGamepads() { throw new Error('blocked'); } }); input.poll(true);
  expect(status).toHaveBeenLastCalledWith(expect.stringContaining('unavailable'));
  expect(command).not.toHaveBeenCalled();
  expect(input.combine({ ...neutral, brake: true }).brake).toBe(1);
});

it('keeps A on each setting and activates only a visibly focused action', () => {
  const doc = { activeElement: null };
  vi.stubGlobal('document', doc);
  const item = tagName => ({ tagName, matches: () => false, closest: () => null,
    checkVisibility: () => true, click: vi.fn(), focus() { doc.activeElement = this; } });
  const start = item('BUTTON');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const selects = [...html.matchAll(/<select[^>]*>(.*?)<\/select>/gs)];
  const choices = selects.map(select => [...select[1].matchAll(/<option value="([^"]+)"/g)].map(match => match[1]));
  expect(choices[0]).toEqual(['light', 'medium', 'heavy', 'extreme']);
  const settings = choices.map(values => ({ ...item('SELECT'),
    selectedIndex: 0, options: values.map((value, index) => ({ value, index, matches: () => false })),
    get selectedOptions() { return [this.options[this.selectedIndex]]; }, dispatchEvent: vi.fn()
  }));
  const hidden = { ...item('BUTTON'), checkVisibility: () => false };
  const disabled = { ...item('BUTTON'), matches: () => true };
  const root = { querySelectorAll: () => [hidden, ...settings, disabled, start] };
  const press = key => navigateMenu(key, root, settings[0]);
  press('accept');
  for (const select of settings) {
    expect(doc.activeElement).toBe(select);
    press('left'); expect(select.selectedIndex).toBe(select.options.length - 1);
    if (select === settings[0]) expect(select.selectedOptions[0].value).toBe('extreme');
    press('right'); expect(select.selectedIndex).toBe(0);
    press('accept'); expect(doc.activeElement).toBe(select);
    press('down');
  }
  expect(start.click).not.toHaveBeenCalled();
  press('accept'); expect(start.click).toHaveBeenCalledOnce();
});
