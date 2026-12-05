import { gamepadInput } from './gamepad.js';
import { navigateMenu } from './controller-menu.js';

import { menuPointer } from './menu-pointer.js';
import { pageBack } from './menu-back.js';

const pointer = menuPointer();
const back = pageBack();
const primary = document.querySelector('[data-controller-primary], main input:not([type=hidden]), main a[href]');
const status = document.getElementById('pad-status');
function move(command) {
  document.body.classList.add('controller-focus');
  if (command === 'back') { pointer.reset(); back(); return; }
  if (command === 'accept' && pointer.accept(item => item.click())) return;
  if (command !== 'focus') pointer.hide();
  navigateMenu(command, document, primary);
}
const pad = gamepadInput(move, pointer.reset, message => { status.textContent = message; }, axes => pointer.sample(axes, document));
let active = false;
function frame() {
  const foreground = !document.hidden && document.hasFocus();
  pad.poll(foreground);
  if (foreground && pad.connected && !active) move('focus');
  active = foreground && pad.connected;
  requestAnimationFrame(frame);
}
function reset() {
  pointer.reset();
  active = false;
  pad.clear();
}
window.addEventListener('blur', reset);
window.addEventListener('pageshow', reset);
document.addEventListener('visibilitychange', reset);
for (const event of ['pointerdown', 'keydown']) {
  document.addEventListener(event, () => document.body.classList.remove('controller-focus'));
}
requestAnimationFrame(frame);
