import { afterEach, expect, it, vi } from 'vitest';
import { menuPointer } from '../../highway/static/menu-pointer.js';
import { pageBack } from '../../highway/static/menu-back.js';
import { openSetting } from './setting-picker.js';
import { navigateMenu } from './controller-menu.js';

afterEach(() => vi.unstubAllGlobals());

it('clamps the cursor, ignores drift and empty hits, and scrolls without focus', () => {
  const doc = new EventTarget();
  const marker = { setAttribute() {}, style: {}, remove: vi.fn() };
  const button = { matches: () => false, closest: () => null, checkVisibility: () => true,
    classList: { add() {}, remove() {} }, focus: vi.fn(), click: vi.fn() };
  let hit = { closest: () => button };
  const scroller = { scrollBy: vi.fn() };
  Object.assign(doc, { body: { append: vi.fn() }, scrollingElement: scroller,
    createElement: () => marker, contains: () => true, elementFromPoint: () => hit });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', { innerWidth: 100, innerHeight: 100 });
  const pointer = menuPointer();
  pointer.sample([1], doc, 0);
  pointer.sample([0.18], doc, 16);
  expect(doc.body.append).not.toHaveBeenCalled();
  pointer.sample([1, 1], doc, 66);
  pointer.sample([1, 1], doc, 116);
  expect(marker.style).toMatchObject({ left: '98px', top: '98px' });
  const accept = () => pointer.accept(item => item.click());
  expect(accept()).toBe(true);
  expect(button.click).toHaveBeenCalledOnce();
  hit = null;
  expect(accept()).toBe(true);
  expect(button.click).toHaveBeenCalledOnce();
  pointer.sample([0, 0, 0, 1], doc, 166);
  pointer.sample([0, 0, 0, -1], doc, 216);
  expect(scroller.scrollBy.mock.calls.map(([options]) => options.top)).toEqual([39, -39]);
  pointer.sample([1], null, 266);
  expect(marker.remove).toHaveBeenCalledOnce();
  pointer.sample([1], doc, 316);
  expect(accept()).toBe(false);
});

it('retraces same-tab app visits and excludes logout and foreign origins', () => {
  let stored;
  const origin = 'http://localhost';
  vi.stubGlobal('sessionStorage', { getItem: () => stored, setItem: (_, value) => { stored = value; } });
  const replace = vi.fn();
  function visit(pathname, referrer) {
    vi.stubGlobal('location', { origin, pathname, replace });
    vi.stubGlobal('document', { referrer });
    return pageBack();
  }
  visit('/', '');
  visit('/dashboard', origin + '/');
  visit('/account', origin + '/dashboard')();
  expect(replace).toHaveBeenLastCalledWith('/dashboard');
  visit('/dashboard', origin + '/account')();
  expect(replace).toHaveBeenLastCalledWith('/');
  for (const ref of [origin + '/logout', 'https://example.com/dashboard', '']) {
    visit('/play/', ref)();
    expect(replace).toHaveBeenLastCalledWith('/');
  }
});

it.each([['Traffic', ['Light', 'Medium', 'Heavy', 'Extreme']], ['Environment', ['Daytime', 'Sunset']],
  ['Car Color', ['Orange', 'Red', 'Blue', 'White']]])('opens, cancels and confirms %s', (label, names) => {
  const doc = { createElement: () => ({
    matches: () => false, closest: () => null, checkVisibility: () => true, setAttribute: vi.fn(),
    focus() { doc.activeElement = this; }, click() { this.onclick(); },
  }) };
  vi.stubGlobal('document', doc);
  const choices = { items: [], replaceChildren() { this.items = []; }, append(item) { this.items.push(item); } };
  const select = { labels: [{ textContent: label }], textContent: '', value: names[0], focus: vi.fn(),
    options: names.map((value, i) => ({ value, textContent: value, selected: i === 0 })), dispatchEvent: vi.fn() };
  const dialog = { showModal() {}, close() { this.onclose(); }, querySelectorAll: () => choices.items };
  const title = {};
  const open = () => openSetting(select, dialog, title, choices);
  open();
  expect(title.textContent).toBe(label);
  expect(choices.items.map(b => b.textContent)).toEqual(names);
  expect(doc.activeElement).toBe(choices.items[0]);
  navigateMenu('down', dialog, choices.items[0]);
  dialog.close();
  expect(select.value).toBe(names[0]);
  expect(select.dispatchEvent).not.toHaveBeenCalled();
  open();
  navigateMenu('down', dialog, choices.items[0]);
  navigateMenu('accept', dialog, choices.items[0]);
  expect(select.value).toBe(names[1]);
  expect(select.dispatchEvent).toHaveBeenCalledOnce();
  expect(select.focus).toHaveBeenCalledTimes(2);
});
