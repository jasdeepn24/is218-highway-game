import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { startRun, abandonRun, saveRun } from './api.js';

vi.mock('./api.js', () => ({ startRun: vi.fn(), abandonRun: vi.fn(), saveRun: vi.fn() }));
const preview = vi.hoisted(() => vi.fn());
vi.mock('./scene.js', () => ({ createScene: () => Object.assign(() => {}, { setAppearance: preview }) }));
beforeEach(() => vi.stubGlobal('location', { pathname: '/play/', origin: 'http://localhost' }));
afterEach(() => vi.unstubAllGlobals());

it('supports keyboard resume, canceled and confirmed restart/exit without saving', async () => {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, { blur() {}, focus() {}, showModal() { this.open = true; }, close() { this.open = false; }, value: 'extreme' });
    return elements.get(id);
  };
  let frame;
  let now = performance.now();
  const tick = () => frame(now += 20);
  const events = new Map();
  const assign = vi.fn();
  vi.stubGlobal('requestAnimationFrame', cb => { frame = cb; });
  vi.stubGlobal('document', { addEventListener() {}, getElementById: element });
  vi.stubGlobal('window', { addEventListener: (key, cb) => events.set(key, cb), location: { assign } });
  startRun.mockResolvedValueOnce({ id: 'first', traffic: 'extreme' }).mockResolvedValueOnce({ id: 'second', traffic: 'extreme' });
  await import('./main.js');
  element('environment').value = 'sunset';
  element('paint').value = 'white';
  element('paint').onchange();
  expect(preview).toHaveBeenLastCalledWith('sunset', 'white');
  await element('action').onclick();
  const pauseKey = () => events.get('keydown')({ code: 'Escape', preventDefault() {} });
  tick();
  pauseKey();
  tick();
  const pausedTime = element('time').textContent;
  tick();
  expect(element('time').textContent).toBe(pausedTime);
  expect(element('traffic-choice').hidden).toBe(true);
  expect(element('appearance').hidden).toBe(true);
  expect(element('message').textContent).toBe('Traffic: Extreme');
  expect(element('action').textContent).toBe('Resume Driving');
  expect(element('signin-nav').hidden).toBe(true);
  await element('restart').onclick();
  expect(element('confirm-run').open).toBe(true);
  element('cancel-run').onclick();
  await element('exit').onclick();
  element('cancel-run').onclick();
  expect(startRun).toHaveBeenCalledTimes(1);
  expect(abandonRun).not.toHaveBeenCalled();
  expect(assign).not.toHaveBeenCalled();
  pauseKey();
  tick();
  expect(element('panel').hidden).toBe(true);
  pauseKey();
  await element('restart').onclick();
  await element('confirm-action').onclick();
  expect(startRun).toHaveBeenCalledTimes(2);
  expect(startRun).toHaveBeenLastCalledWith('extreme');
  expect(preview).toHaveBeenLastCalledWith('sunset', 'white');
  pauseKey();
  await element('exit').onclick();
  await element('confirm-action').onclick();
  expect(abandonRun).toHaveBeenCalledWith({ id: 'second', traffic: 'extreme' });
  expect(assign).toHaveBeenCalledWith('/dashboard');
  expect(saveRun).not.toHaveBeenCalled();
});

it.each(['light', 'extreme'])('saves and replays %s with the same cosmetic selection', async traffic => {
  vi.resetModules();
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, { value: '', blur() {} });
    return elements.get(id);
  };
  element('environment').value = 'sunset';
  element('paint').value = 'blue';
  element('traffic').value = traffic;
  let frame;
  vi.stubGlobal('requestAnimationFrame', callback => { frame = callback; });
  vi.stubGlobal('document', { addEventListener() {}, getElementById: element });
  vi.stubGlobal('window', { addEventListener() {} });
  const api = await import('./api.js');
  const ticket = { id: 'timed', traffic };
  api.startRun.mockResolvedValue(ticket);
  api.saveRun.mockResolvedValue({ score: 0 });
  await import('./main.js');
  await element('action').onclick();
  let now = performance.now();
  for (let i = 0; i < 3700; i++) frame(now += 1000 / 60);
  await Promise.resolve();
  expect(api.saveRun).toHaveBeenCalledWith(ticket, { score: 0, elapsed_seconds: 60, reason: 'finished' });
  expect(element('save-status').textContent).toBe('Saved to your account. Score: 0');
  expect(element('action').textContent).toBe('Drive again');
  await element('action').onclick();
  expect(api.startRun).toHaveBeenLastCalledWith(traffic);
  expect(preview).toHaveBeenLastCalledWith('sunset', 'blue');
});

it('drives with RT, pauses on controller loss or blur, and requires explicit resume', async () => {
  vi.resetModules();
  const pad = { mapping: 'standard', index: 0, connected: true, axes: [0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  let devices = [pad];
  vi.stubGlobal('navigator', { getGamepads: () => devices });
  const win = new EventTarget();
  vi.stubGlobal('window', win);
  const elements = new Map();
  const doc = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true, getElementById(id) {
    if (!elements.has(id)) elements.set(id, { value: 'medium', blur() {}, focus() { doc.activeElement = this; },
      click() { this.onclick(); }, matches: () => false, closest: () => null, checkVisibility: () => true, querySelectorAll: () => [doc.getElementById('action')] });
    return elements.get(id);
  } });
  vi.stubGlobal('document', doc);
  let frame;
  let now = performance.now();
  const tick = () => frame(now += 20);
  vi.stubGlobal('requestAnimationFrame', cb => { frame = cb; });
  const api = await import('./api.js');
  api.startRun.mockResolvedValue({ traffic: 'medium' });
  await import('./main.js');
  const el = doc.getElementById;
  tick(); pad.buttons[0].pressed = true; tick();
  await Promise.resolve(); await Promise.resolve();
  pad.buttons[0].pressed = false; tick();
  pad.buttons[7].value = 1;
  for (let i = 0; i < 10; i++) tick();
  expect(Number(el('speed').textContent)).toBeGreaterThan(0);
  devices = []; tick();
  expect(el('title').textContent).toBe('Run paused');
  const time = el('time').textContent;
  pad.buttons[9].pressed = true; devices = [pad]; tick(); tick();
  expect(el('time').textContent).toBe(time);
  pad.buttons[9].pressed = false; pad.buttons[7].value = 0; tick();
  pad.buttons[9].pressed = true; tick();
  expect(el('panel').hidden).toBe(true);
  win.dispatchEvent(new Event('blur')); tick();
  expect(el('panel').hidden).toBe(false);
  win.dispatchEvent(new Event('focus')); tick();
  expect(el('panel').hidden).toBe(false);
  pad.buttons[9].pressed = false; tick();
  pad.buttons[0].pressed = true; tick();
  expect(el('panel').hidden).toBe(true);
  doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange')); tick();
  expect(el('panel').hidden).toBe(false);
  doc.hidden = false; doc.dispatchEvent(new Event('visibilitychange')); tick();
  expect(el('panel').hidden).toBe(false);
});

it('clears held touch on pause, orientation, background, page exit, restart, and run end', async () => {
  vi.resetModules();
  const orientation = new EventTarget();
  const win = Object.assign(new EventTarget(), { matchMedia: () => orientation });
  vi.stubGlobal('window', win);
  vi.stubGlobal('navigator', { maxTouchPoints: 2 });
  const held = new Set();
  const pedal = Object.assign(new EventTarget(), {
    dataset: { drive: 'accelerate' },
    classList: { add: value => held.add(value), remove: value => held.delete(value) },
    setPointerCapture() {},
    hasPointerCapture: () => false,
  });
  const elements = new Map();
  const doc = Object.assign(new EventTarget(), {
    hidden: false,
    hasFocus: () => true,
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, {
        hidden: false, value: 'light', blur() {}, focus() {},
        showModal() { this.open = true; }, close() { this.open = false; },
        querySelectorAll: () => [pedal],
      });
      return elements.get(id);
    },
  });
  vi.stubGlobal('document', doc);
  let frame;
  let now = performance.now();
  const tick = () => frame(now += 20);
  vi.stubGlobal('requestAnimationFrame', callback => { frame = callback; });
  const api = await import('./api.js');
  api.startRun.mockResolvedValue({ id: 'touch', traffic: 'light', duration: 60 });
  api.saveRun.mockResolvedValue({ score: 0 });
  await import('./main.js');
  const el = doc.getElementById;
  const down = () => pedal.dispatchEvent(Object.assign(new Event('pointerdown'), {
    pointerId: 1, pointerType: 'touch',
  }));
  const toggle = () => el('toggle-touch').onclick();

  expect(el('touch-driving').hidden).toBe(true);
  toggle();
  await el('action').onclick();
  tick();
  down();
  expect(held.size).toBe(0);
  el('pause').onclick();
  toggle();
  await el('action').onclick();
  tick();
  expect(el('touch-driving').hidden).toBe(false);
  down();
  for (let i = 0; i < 10; i++) tick();
  expect(Number(el('speed').textContent)).toBeGreaterThan(0);

  orientation.dispatchEvent(new Event('change'));
  expect(held.size).toBe(0);
  down();
  el('pause').onclick();
  expect(held.size).toBe(0);
  await el('action').onclick();
  tick();
  expect(held.size).toBe(0);

  down();
  doc.hidden = true;
  doc.dispatchEvent(new Event('visibilitychange'));
  expect(held.size).toBe(0);
  doc.hidden = false;
  doc.dispatchEvent(new Event('visibilitychange'));
  await el('action').onclick();
  down();
  win.dispatchEvent(new Event('pagehide'));
  expect(held.size).toBe(0);
  win.dispatchEvent(new Event('pageshow'));
  await el('restart').onclick();
  await el('confirm-action').onclick();
  tick();
  expect(held.size).toBe(0);

  down();
  for (let i = 0; i < 3100 && held.size; i++) tick();
  expect(held.size).toBe(0);
  expect(el('touch-driving').hidden).toBe(true);
  expect(api.saveRun).toHaveBeenCalled();
});
