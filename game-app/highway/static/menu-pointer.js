import { controls, available } from './controller-menu.js';

const deadZone = 0.2;
function strength(value) {
  return Math.sign(value) * (Math.max(0, Math.min(1, Math.abs(value)) - deadZone) / (1 - deadZone)) ** 1.5;
}

export function menuPointer() {
  let scope, marker, hover, x, y, last, armed = false;
  function highlight(item) {
    if (hover === item) return;
    hover?.classList.remove('pad-hover');
    item?.classList.add('pad-hover');
    hover = item;
  }
  function hide() {
    marker?.remove();
    marker = null;
    highlight(null);
  }
  function reset() {
    hide();
    scope = null;
    armed = false;
    last = undefined;
  }
  for (const event of ['keydown', 'pointerdown', 'pointermove']) document.addEventListener(event, reset);
  function target() {
    const hit = document.elementFromPoint(x, y);
    const item = hit?.closest(controls) ?? hit?.closest('label')?.control;
    return item && scope.contains(item) && available(item) ? item : null;
  }
  function sample(axes, root, now = performance.now()) {
    if (scope !== root) {
      reset();
      scope = root;
    }
    if (!root) return;
    const dx = strength(axes[0] || 0), dy = strength(axes[1] || 0);
    const scroll = strength(axes[3] || 0);
    const dt = Math.min(0.05, Math.max(0, (now - (last ?? now)) / 1000));
    last = now;
    if (!dx && !dy && !scroll) armed = true;
    if (!armed) return;
    if (dx || dy) {
      if (!marker) {
        const box = document.activeElement?.getBoundingClientRect();
        x = box?.width && document.activeElement !== document.body ? box.left + box.width / 2 : window.innerWidth / 2;
        y = box?.height && document.activeElement !== document.body ? box.top + box.height / 2 : window.innerHeight / 2;
        marker = document.createElement('span');
        marker.className = 'pad-cursor';
        marker.setAttribute('aria-hidden', 'true');
        (root.tagName === 'DIALOG' ? root : document.body).append(marker);
      }
      x = Math.max(1, Math.min(window.innerWidth - 2, x + dx * 950 * dt));
      y = Math.max(1, Math.min(window.innerHeight - 2, y + dy * 950 * dt));
      marker.style.left = x + 'px';
      marker.style.top = y + 'px';
    }
    if (scroll) {
      let area = marker ? document.elementFromPoint(x, y) : document.activeElement;
      if (!area || !root.contains(area)) area = root;
      while (area && area !== document && area !== root && !(area.scrollHeight > area.clientHeight &&
        /auto|scroll/.test(getComputedStyle(area).overflowY))) area = area.parentElement;
      if (!area || area === document) area = document.scrollingElement;
      if (area === root && root !== document && root.tagName !== 'DIALOG' && root.scrollHeight <= root.clientHeight) area = document.scrollingElement;
      area?.scrollBy({ top: scroll * 780 * dt, behavior: 'instant' });
    }
    if (marker) highlight(target());
  }
  function accept(activate) {
    if (!marker) return false;
    const item = target();
    if (item) { item.focus({ preventScroll: true }); activate(item); }
    return true;
  }
  return { sample, accept, reset, hide };
}
