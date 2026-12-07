import { expect, it, vi, afterEach } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

it('redetects held A on each document, opens Play once, and keeps typing focus', async () => {
  const pad = { index: 0, connected: true, mapping: 'standard', axes: [0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  pad.buttons[0].pressed = true;
  vi.stubGlobal('navigator', { getGamepads: () => [pad] });
  for (const page of ['home', 'dashboard', 'login']) {
    vi.resetModules();
    vi.stubGlobal('location', { origin: 'http://localhost', pathname: page === 'home' ? '/' : '/' + page, replace: vi.fn() });
    let frame;
    vi.stubGlobal('requestAnimationFrame', callback => { frame = callback; });
    vi.stubGlobal('window', new EventTarget());
    const doc = Object.assign(new EventTarget(), {
      body: { classList: { add() {}, remove() {} } }, hasFocus: () => true,
      getElementById: () => ({}),
    });
    const control = () => ({ focus() { doc.activeElement = this; }, click: vi.fn(),
      matches: () => false, closest: () => null, checkVisibility: () => true });
    const primary = control();
    const secondary = control();
    doc.querySelector = () => primary;
    doc.querySelectorAll = () => [primary, secondary];
    vi.stubGlobal('document', doc);
    if (page === 'login') secondary.focus();
    await import('../../highway/static/account-controller.js');
    frame(); frame();
    expect(doc.activeElement).toBe(page === 'login' ? secondary : primary);
    expect(primary.click).not.toHaveBeenCalled();
    pad.buttons[0].pressed = false; frame();
    pad.buttons[13].pressed = true; frame(); frame();
    expect(doc.activeElement).toBe(page === 'login' ? primary : secondary);
    pad.buttons[13].pressed = false; frame();
    pad.buttons[1].pressed = true; frame();
    if (page !== 'home') expect(location.replace).toHaveBeenCalledWith('/');
    expect(secondary.click).not.toHaveBeenCalled();
    primary.focus();
    pad.buttons[1].pressed = false; frame();
    pad.buttons[0].pressed = true; frame(); frame();
    expect(primary.click).toHaveBeenCalledOnce();
  }
});
