import './style.css';
import { startRun, saveRun, abandonRun } from './api.js';
import { createGame, step, togglePause } from './game.js';
import { keyboard } from './input.js';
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
const input = keyboard(pause);
function pause() {
  if (busy || !['running', 'paused'].includes(game.status)) return;
  togglePause(game);
  rememberPose();
  input.clear();
  accumulator = 0;
}
function loseFocus() {
  if (game.status === 'running') pause();
  input.clear();
}
window.addEventListener('blur', loseFocus);
document.addEventListener('visibilitychange', () => { if (document.hidden) loseFocus(); });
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
  busy = true;
  $('signin-nav').hidden = true;
  $('save-status').textContent = 'Starting run…';
  try {
    ticket = await startRun(traffic);
    game = createGame(ticket);
    rememberPose();
    impactRemaining = 0;
    game.status = document.hidden ? 'paused' : 'running';
    saveAttempted = false;
    saved = false;
    result = undefined;
    $('save-status').textContent = '';
    $('retry').hidden = true;
    input.clear();
    accumulator = 0;
  } catch (error) {
    $('signin-nav').hidden = error.status !== 401;
    $('save-status').textContent = `Could not start: ${error.message}`;
  } finally {
    busy = false;
  }
}
$('action').onclick = async () => {
  if (busy) return;
  if (game.status === 'paused') pause();
  else {
    if (game.status === 'over' && !saved && !window.confirm('Discard this unsaved result and start a new run?')) return;
    await begin($('traffic').value);
  }
  $('action').blur();
};
$('restart').onclick = async () => {
  if (busy || game.status !== 'paused') return;
  if (window.confirm('Abandon this run and restart with the same traffic?')) await begin(game.traffic);
};
$('exit').onclick = async () => {
  if (busy || game.status !== 'paused' || !window.confirm('Abandon this run and exit to your dashboard?')) return;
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
  for (const id of ['traffic-choice', 'dashboard-nav', 'pause']) {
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
  let previous = performance.now();
  function frame(now) {
    const elapsed = Math.min((now - previous) / 1000, 0.1);
    previous = now;
    impactRemaining = Math.max(0, impactRemaining - elapsed);
    if (game.status === 'running') {
      accumulator += elapsed;
      while (accumulator >= TICK && game.status === 'running') {
        rememberPose();
        step(game, input.read(), TICK);
        accumulator -= TICK;
      }
    }
    if (game.status === 'over' && !saveAttempted) {
      if (game.reason === 'collision') impactRemaining = IMPACT_SECONDS;
      saveAttempted = true;
      result = { score: game.score, elapsed_seconds: game.elapsed, reason: game.reason };
      void save();
    }
    const blend = game.status === 'running' ? accumulator / TICK : 1;
    draw(game, elapsed, previousPose, blend, impactRemaining / IMPACT_SECONDS);
    updateUI();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
} catch (error) {
  showText('title', '3D graphics unavailable');
  showText('message', 'Enable hardware acceleration or try a browser with WebGL support.');
  $('action').hidden = true;
  console.error(error);
}
