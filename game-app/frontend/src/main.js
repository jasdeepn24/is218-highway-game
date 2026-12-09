import './style.css';
import '../../highway/static/menu-pointer.css';
import { menuPointer } from '../../highway/static/menu-pointer.js';
import { pageBack } from '../../highway/static/menu-back.js';
import { openSetting } from './setting-picker.js';
import { startRun, saveRun, abandonRun } from './api.js';
import { createGame, step, togglePause } from './game.js';
import { navigateMenu } from './controller-menu.js';
import { gamepadInput } from './gamepad.js';
import { keyboard } from './input.js';
import { combineTouch, touchInput } from './touch-input.js';
import { createScene } from './scene.js';

const $ = id => document.getElementById(id);
let game = createGame();
const TICK = 1 / 60;
const IMPACT_SECONDS = 0.42;
let accumulator = 0;
let impactRemaining = 0;
const previousPose = { x: 0, distance: 0, steer: 0, trafficZ: new Map() };
function rememberPose() {
  previousPose.x = game.x;
  previousPose.distance = game.distance;
  previousPose.steer = game.steer;
  previousPose.trafficZ.clear();
  for (const car of game.obstacles) previousPose.trafficZ.set(car.id, car.z);
}
let ticket;
let result;
let saveAttempted = false;
let busy = false;
let saved = false;
let focused = !document.hidden && (document.hasFocus?.() ?? true);
let interrupted = false;
const dialog = $('confirm-run');
const picker = $('setting-picker');
const pointer = menuPointer();
const back = pageBack();
const keys = keyboard(() => { if (!dialog.open && !picker.open) pause(); });
const pad = gamepadInput(controllerCommand, interruptRun, text => showText('pad-status', text),
  axes => pointer.sample(axes, menuRoot()));
const touchCapable = navigator.maxTouchPoints > 0 || window.matchMedia?.('(any-pointer: coarse)').matches;
let touchEnabled = true;
const touch = touchCapable ? touchInput($('touch-driving'), canTouchDrive) : null;

function canTouchDrive() {
  return touchEnabled && game.status === 'running';
}

function clearInput() {
  keys.clear();
  pad.clear();
  touch?.clear();
  pointer.reset();
}

if (touch) {
  const clearTouch = () => touch.clear();
  window.matchMedia?.('(orientation: portrait)').addEventListener('change', clearTouch);
  window.screen?.orientation?.addEventListener('change', clearTouch);
  $('toggle-touch').onclick = () => {
    touchEnabled = !touchEnabled;
    clearTouch();
    updateTouchUI();
  };
  updateTouchUI();
}

function updateTouchUI() {
  if (!touch) return;
  const showControls = canTouchDrive();
  $('touch-driving').hidden = !showControls;
  $('driving-help').hidden = showControls;
  $('touch-help').hidden = game.status !== 'ready' || !touchEnabled;
  $('toggle-touch').hidden = !['ready', 'paused', 'over'].includes(game.status);
  showText('toggle-touch', touchEnabled ? 'Hide touch controls' : 'Show touch controls');
}

function menuRoot() {
  if (busy || impactRemaining > 0 || game.status === 'running') return null;
  if (picker.open) return picker;
  return dialog.open ? dialog : $('panel');
}

function activate(item) {
  if (item.tagName === 'SELECT') {
    pointer.reset();
    openSetting(item, picker, $('setting-name'), $('setting-options'));
  } else item.click();
}

function panelPrimary() {
  return game.status === 'ready' ? $('traffic') : $('action');
}

function controllerCommand(command) {
  if (busy || impactRemaining > 0) return;
  const root = menuRoot();
  if (command === 'accept' && root && pointer.accept(activate)) return;
  pointer.hide();
  if (picker.open || dialog.open) {
    if (command === 'back') root.close();
    else navigateMenu(command, root, root.querySelector('button'), activate);
  } else if (command === 'pause' || (command === 'back' && game.status === 'paused')) pause();
  else if (root && command === 'back') {
    if (game.status === 'over' && !saved) ask('Leave this unsaved result?', 'Leave game', back);
    else back();
  } else if (root) navigateMenu(command, root, panelPrimary(), activate);
}
function interruptRun() {
  interrupted = true;
  if (game.status === 'running') pause();
  clearInput();
}
function pause() {
  if (busy || !['running', 'paused'].includes(game.status)) return;
  togglePause(game);
  updateTouchUI();
  rememberPose();
  clearInput();
  accumulator = 0;
}
function loseFocus() {
  focused = false;
  interruptRun();
}
window.addEventListener('blur', loseFocus);
window.addEventListener('pagehide', loseFocus);
window.addEventListener('pageshow', () => {
  focused = !document.hidden && document.hasFocus();
  pad.clear();
});
window.addEventListener('focus', () => { focused = !document.hidden; });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) loseFocus();
  else focused = document.hasFocus();
});
$('pause').onclick = pause;
async function save() {
  busy = true;
  $('retry').hidden = true;
  $('signin-nav').hidden = true;
  $('save-status').textContent = 'Saving result…';
  try {
    const record = await saveRun(ticket, result);
    saved = true;
    $('save-status').textContent = `Saved to your account. Score: ${record.score}`;
  } catch (error) {
    $('save-status').textContent = `Not saved: ${error.message} Retry saving, or start a new run to discard this result.`;
    $('retry').hidden = false;
    $('signin-nav').hidden = error.status !== 401;
  } finally {
    busy = false;
  }
}
$('retry').onclick = save;
async function begin(traffic) {
  interrupted = false;
  busy = true;
  $('signin-nav').hidden = true;
  $('save-status').textContent = 'Starting run…';
  try {
    ticket = await startRun(traffic);
    game = createGame(ticket);
    rememberPose();
    impactRemaining = 0;
    game.status = interrupted || !focused || document.hidden ? 'paused' : 'running';
    updateTouchUI();
    saveAttempted = false;
    saved = false;
    result = undefined;
    $('save-status').textContent = '';
    $('retry').hidden = true;
    clearInput();
    accumulator = 0;
  } catch (error) {
    $('signin-nav').hidden = error.status !== 401;
    $('save-status').textContent = `Could not start: ${error.message}`;
  } finally {
    busy = false;
  }
}
let confirmedAction;
function ask(message, label, action) {
  showText('confirm-message', message);
  showText('confirm-action', label);
  pointer.reset();
  confirmedAction = action;
  dialog.showModal();
  $('cancel-run').focus();
}
$('cancel-run').onclick = () => dialog.close();
$('confirm-action').onclick = () => {
  if (!dialog.open) return;
  dialog.close();
  return confirmedAction();
};
$('action').onclick = async () => {
  if (busy) return;
  if (game.status === 'paused') pause();
  else if (game.status === 'over' && !saved) {
    ask('Discard this unsaved result?', 'Drive again', () => begin($('traffic').value));
    return;
  } else await begin($('traffic').value);
  $('action').blur();
};
$('restart').onclick = () => {
  if (!busy && game.status === 'paused') ask('Abandon this run and restart?', 'Restart Run', () => begin(game.traffic));
};
$('exit').onclick = () => {
  if (!busy && game.status === 'paused') ask('Abandon this run and exit?', 'Exit to Dashboard', exitRun);
};
async function exitRun() {
  busy = true;
  try {
    await abandonRun(ticket);
    window.location.assign('/dashboard');
  } catch (error) {
    $('save-status').textContent = `Could not exit: ${error.message}`;
    $('signin-nav').hidden = error.status !== 401;
  } finally {
    busy = false;
  }
};
function showText(id, text) {
  const element = $(id);
  if (element.textContent !== text) element.textContent = text;
}
function updateUI() {
  if ($('action').disabled !== busy) $('action').disabled = busy;
  showText('time', Math.max(0, game.duration - game.elapsed).toFixed(1));
  showText('score', String(game.score));
  showText('speed', String(Math.round(game.speed * 3.6)));
  const pauseDisabled = game.status !== 'running' && game.status !== 'paused';
  if ($('pause').disabled !== pauseDisabled) $('pause').disabled = pauseDisabled;
  showText('pause', game.status === 'paused' ? 'Resume' : 'Pause');
  const lockTraffic = busy || game.status === 'paused';
  if ($('traffic').disabled !== lockTraffic) $('traffic').disabled = lockTraffic;
  const hidePanel = game.status === 'running' || impactRemaining > 0;
  if ($('panel').hidden !== hidePanel) $('panel').hidden = hidePanel;
  const paused = game.status === 'paused';
  if ($('pause-actions').hidden === paused) $('pause-actions').hidden = !paused;
  for (const id of ['traffic-choice', 'appearance', 'dashboard-nav', 'pause']) {
    if ($(id).hidden !== paused) $(id).hidden = paused;
  }
  if (paused) {
    showText('title', 'Run paused');
    showText('message', `Traffic: ${game.traffic[0].toUpperCase() + game.traffic.slice(1)}`);
    showText('action', 'Resume Driving');
  } else if (game.status === 'over') {
    showText('title', game.reason === 'collision' ? 'End of the road.' : 'Run complete.');
    showText('message', `${game.reason === 'collision' ? 'You hit traffic.' : 'You made it through 60 seconds.'} Score: ${game.score} · Distance: ${Math.floor(game.distance)} m`);
    showText('action', 'Drive again');
  }
}
try {
  const draw = createScene($('scene'));
  function previewAppearance() {
    draw.setAppearance($('environment').value, $('paint').value);
  }
  $('environment').onchange = previewAppearance;
  $('paint').onchange = previewAppearance;
  previewAppearance();
  let previous = performance.now();
  let focusedMenu;
  function frame(now) {
    pad.poll(focused && !document.hidden);
    const elapsed = Math.min((now - previous) / 1000, 0.1);
    previous = now;
    impactRemaining = Math.max(0, impactRemaining - elapsed);
    if (game.status === 'running') {
      accumulator += elapsed;
      while (accumulator >= TICK && game.status === 'running') {
        rememberPose();
        const driving = pad.combine(keys.read());
        step(game, touch ? combineTouch(driving, touch.read()) : driving, TICK);
        accumulator -= TICK;
      }
    }
    if (game.status === 'over' && !saveAttempted) {
      touch?.clear();
      updateTouchUI();
      if (game.reason === 'collision') impactRemaining = IMPACT_SECONDS;
      saveAttempted = true;
      result = { score: game.score, elapsed_seconds: game.elapsed, reason: game.reason };
      void save();
    }
    const blend = game.status === 'running' ? accumulator / TICK : 1;
    draw(game, elapsed, previousPose, blend, impactRemaining / IMPACT_SECONDS);
    updateUI();
    const menu = pad.connected && focused && !busy && !dialog.open && !picker.open && !$('panel').hidden
      ? game.status : null;
    if (menu && menu !== focusedMenu) navigateMenu('focus', $('panel'), panelPrimary());
    focusedMenu = menu;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
} catch (error) {
  showText('title', '3D graphics unavailable');
  showText('message', 'Enable hardware acceleration or try a browser with WebGL support.');
  $('action').hidden = true;
  console.error(error);
}
