// Runs only in the disposable Flask browser fixture. All credentials are synthetic.
const device = { mapping: 'standard', index: 0, connected: true, axes: [0, 0, 0, 0],
  buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
Object.defineProperty(navigator, 'getGamepads', { value: () => device.connected ? [device] : [] });
const frame = () => new Promise(requestAnimationFrame);
async function press(index) {
  device.buttons[index].pressed = true;
  await frame(); await frame();
  device.buttons[index].pressed = false;
  await frame(); await frame();
}
function check(condition, message) { if (!condition) throw Error(message); }
const dialog = () => document.querySelector('dialog[open]');
const keys = () => [...dialog().querySelectorAll('button')];
function key(label) { return keys().find(button => button.textContent === label); }
async function pointAt(button) {
  const bounds = button.getBoundingClientRect();
  device.axes[0] = .4;
  await frame(); await frame();
  for (let i = 0; i < 300; i++) {
    const cursor = dialog().querySelector('.pad-cursor');
    check(cursor, 'missing dialog cursor');
    const dx = bounds.left + bounds.width / 2 - parseFloat(cursor.style.left);
    const dy = bounds.top + bounds.height / 2 - parseFloat(cursor.style.top);
    if (Math.abs(dx) < 5 && Math.abs(dy) < 5) {
      device.axes[0] = device.axes[1] = 0;
      await frame(); await press(0);
      return;
    }
    const strength = delta => Math.abs(delta) < 4 ? 0 :
      Math.sign(delta) * Math.min(.8, .25 + Math.abs(delta) / 140);
    device.axes[0] = strength(dx);
    device.axes[1] = strength(dy);
    await frame();
  }
  throw Error('cursor failed to reach key');
}
async function selectKey(label) {
  const target = key(label);
  check(target, 'missing key ' + label);
  const rows = [...dialog().querySelectorAll('.key-row')];
  const row = target.parentElement;
  for (let i = 0; i < rows.length && document.activeElement.parentElement !== row; i++) {
    const down = rows.indexOf(row) > rows.indexOf(document.activeElement.parentElement);
    await press(down ? 13 : 12);
  }
  const buttons = [...row.children];
  for (let i = 0; i < buttons.length && document.activeElement !== target; i++) {
    const right = buttons.indexOf(target) > buttons.indexOf(document.activeElement);
    await press(right ? 15 : 14);
  }
  check(document.activeElement === target, 'unreachable key ' + label);
  await press(0);
}
async function edit(id, sequence) {
  const field = document.getElementById(id);
  field.focus();
  await press(0);
  check(dialog(), 'missing keyboard for ' + id);
  for (const label of sequence) {
    await selectKey(label);
    if (field.type === 'password') check(/^•*$/.test(dialog().querySelector('p').textContent), 'unmasked preview');
  }
  await selectKey('Done');
  check(document.activeElement === field && !dialog(), 'focus after Done');
}
async function activate(element) { element.focus(); await press(0); }
window.addEventListener('load', async () => {
  try {
    await frame(); await frame();
    if (location.hash === '#manual') {
      document.getElementById('username').focus();
      await press(0);
      return;
    }
    const stage = sessionStorage.getItem('keyboard-test-stage') || 'register';
    const next = value => sessionStorage.setItem('keyboard-test-stage', value);
    const submit = () => activate(document.querySelector('main button'));
    const username = ['r','a','c','e','Symbols','_','Symbols','7'];
    const password = ['Shift','R','Shift',...'acing2026','Symbols','!','!'];
    if (stage === 'register') {
      const field = document.getElementById('username');
      field.focus(); await press(0);
      const chars = new Set([' ']);
      for (const layer of [null, 'Shift', 'Symbols']) {
        if (layer) key(layer).click();
        for (const button of keys()) if (button.textContent.length === 1) chars.add(button.textContent);
      }
      check(chars.size === 95, 'printable ASCII coverage');
      await press(1); check(document.activeElement === field && !field.value, 'B cancel');
      await press(0); await press(13); await press(15); await press(0);
      check(dialog().querySelector('p').textContent === 'w', 'spatial navigation');
      device.connected = false; await frame(); await frame();
      device.buttons[0].pressed = true; device.connected = true; await frame(); await frame();
      check(dialog().querySelector('p').textContent === 'w', 'held reconnect edit');
      device.buttons[0].pressed = false; await frame(); await frame();
      await pointAt(key('z'));
      check(dialog().querySelector('p').textContent === 'wz', 'cursor key activation');
      await press(1); check(field.value === '', 'cancel after cursor edit');
      await edit('username', username); await edit('password', password);
      next('login'); await submit();
    } else if (stage === 'login' || stage === 'relogin') {
      await edit('username', username);
      await edit('password', stage === 'login' ? password : [...password, '?']);
      next(stage === 'login' ? 'dashboard' : 'passed'); await submit();
    } else if (stage === 'dashboard') {
      next('name'); await activate(document.querySelector('a[href="/account"]'));
    } else if (stage === 'name') {
      await edit('display_name', ['Space','x','Backspace','7']);
      next('password'); await submit();
    } else if (stage === 'password') {
      check(document.querySelector('#display_name').value.endsWith(' 7'), 'display name persistence');
      await edit('current_password', password); await edit('new_password', [...password, '?']);
      next('relogin'); await activate(document.querySelector('#new_password').form.querySelector('button'));
    } else {
      check(location.pathname === '/dashboard', 'final sign-in');
      document.title = 'PASS · keyboard journey';
      document.body.prepend(document.createTextNode(document.title));
    }
  } catch (error) { document.title = 'FAIL · ' + error.message; document.body.prepend(document.createTextNode(document.title)); }
});
