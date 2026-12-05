// Canonical W3C standard mapping. Unmapped devices keep keyboard fallback.
const buttons = [[9, 'pause'], [1, 'back'], [0, 'accept'], [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']];
const deadZone = 0.14;

export function gamepadInput(onCommand, onDisconnect, onStatus, onAxes) {
  let index = null;
  let lastButtons = 0;
  let baseline = true;
  let waitForNeutral = true;
  let seen = false;
  let status;
  function report(text) {
    if (text !== status) { status = text; onStatus(text); }
  }
  let steer = 0, accelerate = 0, brake = 0;

  function clear() {
    steer = accelerate = brake = 0;
    baseline = waitForNeutral = true;
  }

  function lost() {
    index = null;
    clear();
    report('Controller disconnected');
    onDisconnect();
  }
  window.addEventListener('gamepaddisconnected', event => {
    if (event.gamepad.index === index) lost();
  });

  function poll(focused) {
    let pads;
    try {
      pads = navigator.getGamepads?.();
    } catch { /* A browser policy can block the API. */ }
    let pad;
    let first;
    let detected = false;
    for (const device of pads ?? []) {
      if (!device?.connected) continue;
      detected = true;
      if (device.mapping !== 'standard' || device.axes.length < 1 || device.buttons.length < 16) continue;
      first ??= device;
      if (device.index === index) pad = device;
    }
    if (!pad && index !== null) lost();
    pad ??= first;
    if (!pad) {
      report(!pads ? 'Controller API unavailable · Keyboard ready'
        : detected ? 'Unsupported controller layout · Keyboard ready'
        : seen ? 'Controller disconnected' : 'Press a controller button to activate');
      return;
    }
    index = pad.index;
    seen = true;
    if (!focused) { clear(); report('Controller connected'); return; }

    const axis = Math.max(-1, Math.min(1, pad.axes[0] || 0));
    const turn = Math.sign(axis) * Math.max(0, (Math.abs(axis) - deadZone) / (1 - deadZone));
    const rt = pad.buttons[7].value;
    const lt = pad.buttons[6].value;
    if (!turn && rt <= 0.02 && lt <= 0.02) waitForNeutral = false;
    report(waitForNeutral ? 'Controller connected · Center stick and release triggers' : 'Controller connected');
    steer = waitForNeutral ? 0 : turn;
    accelerate = !waitForNeutral && rt > 0.02 ? rt : 0;
    brake = !waitForNeutral && lt > 0.02 ? lt : 0;

    onAxes?.(pad.axes);
    let pressed = 0;
    for (const [id] of buttons) if (pad.buttons[id].pressed) pressed |= 1 << id;
    const edges = baseline ? 0 : pressed & ~lastButtons;
    lastButtons = pressed;
    baseline = false;
    for (const [id, command] of buttons) {
      if (edges & (1 << id)) { onCommand(command); break; }
    }
  }

  return { poll, clear, get connected() { return index !== null; }, combine(keys) {
    return { steer: keys.steer || steer, accelerate: Math.max(Number(keys.accelerate), accelerate),
      brake: Math.max(Number(keys.brake), brake) };
  } };
}
