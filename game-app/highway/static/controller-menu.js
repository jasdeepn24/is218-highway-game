export const controls = 'a[href], button, select, input:not([type=hidden]), textarea, summary';

export function available(item) {
  return !item.matches(':disabled, [aria-disabled=true]') &&
    !item.closest('[hidden], [inert]') && item.checkVisibility({ visibilityProperty: true });
}

export function navigateMenu(command, root, primary, activate = item => item.click()) {
  if (!root) return;
  const items = Array.from(root.querySelectorAll(controls)).filter(available);
  if (!items.length) return;

  const active = document.activeElement;
  const index = items.indexOf(active);
  const first = items.includes(primary) ? primary : items[0];
  if (command === 'back' || index < 0) {
    first.focus();
    return;
  }
  if (command === 'focus') return;
  if (active.tagName === 'SELECT' && ['left', 'right'].includes(command)) {
    const options = Array.from(active.options).filter(option => !option.matches(':disabled, [hidden]'));
    if (!options.length) return;
    const current = options.indexOf(active.selectedOptions[0]);
    active.selectedIndex = options[(current + (command === 'left' ? -1 : 1) + options.length) % options.length].index;
    active.dispatchEvent(new Event('change', { bubbles: true }));
  } else if (['up', 'down', 'left', 'right'].includes(command)) {
    const delta = command === 'up' || command === 'left' ? -1 : 1;
    items[(index + delta + items.length) % items.length].focus();
  } else if (command === 'accept') {
    activate(active);
  }
}
