import { gamepadInput } from './gamepad.js';
import { navigateMenu } from './controller-menu.js';

import { menuPointer } from './menu-pointer.js';
import { pageBack } from './menu-back.js';

import { accountKeyboard } from './account-keyboard.js';

const pointer = menuPointer();
const keyboard = accountKeyboard(pointer.reset);
const back = pageBack();
const primary = document.querySelector('[data-controller-primary], main input:not([type=hidden]), main a[href]');
const status = document.getElementById('pad-status');
function activate(item) {
  if (item.matches('.form-stack input[type=text], .form-stack input[type=password]')) keyboard.open(item);
  else item.click();
}
function move(command) {
  document.body.classList.add('controller-focus');
  if (command === 'accept' && pointer.accept(activate)) return;
  if (keyboard.dialog) {
    if (command !== 'focus') pointer.hide();
    keyboard.move(command);
    return;
  }
  if (command === 'back') { pointer.reset(); back(); return; }
  if (command !== 'focus') pointer.hide();
  navigateMenu(command, document, primary, activate);
}
const pad = gamepadInput(move, pointer.reset, message => { status.textContent = message; }, axes => pointer.sample(axes, keyboard.dialog ?? document));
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
