// Direct checks of engine messages that no fixture exercises on its own.
// Each test builds the shapes it needs in a page that loads every script.
const { test, expect } = require('@playwright/test');
const { openFixture } = require('../lib');

// empty-console loads every script and has no drawing, so init() leaves it alone.
const SANDBOX = 'empty-console.svg';

test('a shape group whose first child is whitespace still answers encloses:', async ({ page }) => {
  const events = await openFixture(page, SANDBOX);
  const result = await page.evaluate(() => {
    const ns = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(ns, 'g');
    g.classList.add('boundary-wrapper');
    g.appendChild(document.createTextNode('\n  ')); // as a pretty-printed file has
    const outer = document.createElementNS(ns, 'rect');
    for (const [k, v] of Object.entries({ x: 0, y: 0, width: 100, height: 100 })) outer.setAttribute(k, v);
    g.appendChild(outer);
    svg_parent.appendChild(g);
    const inner = document.createElementNS(ns, 'rect');
    for (const [k, v] of Object.entries({ x: 10, y: 10, width: 20, height: 20 })) inner.setAttribute(k, v);
    const far = document.createElementNS(ns, 'rect');
    for (const [k, v] of Object.entries({ x: 200, y: 200, width: 20, height: 20 })) far.setAttribute(k, v);
    svg_parent.append(inner, far);
    return { inner: send(g, 'encloses:', inner), far: send(g, 'encloses:', far) };
  });
  expect(result).toEqual({ inner: true, far: false });
  expect(events).toEqual([]);
});

// The classic layer's empty <g id="nil"> placeholder is gone (CLEANUP phase 5).
test('normalising adds no <g id="nil">', async ({ page }) => {
  await openFixture(page, 'TomasNotations/checkers.svg'); // opening runs init()
  const count = await page.evaluate(() => document.querySelectorAll('[id="nil"]').length);
  expect(count).toBe(0);
});

// Hard requirement 1: send works on any raw DOM element selected in the console.
test('send on an element with no vtable of its own answers or reports "didn\'t understand"', async ({ page }) => {
  const events = await openFixture(page, SANDBOX);
  const result = await page.evaluate(() => {
    const ns = 'http://www.w3.org/2000/svg';
    const defs = document.createElementNS(ns, 'defs');
    defs.id = 'my-defs';
    svg_parent.appendChild(defs);
    const textNode = document.createTextNode('\n  ');
    svg_parent.appendChild(textNode);
    const outcome = (fn) => {
      try { return { answer: fn() }; }
      catch (e) {
        if (e instanceof Error) return { crash: e.name };
        return { error: e[1] + e[2][0] }; // e[2] is [selector, ...args]
      }
    };
    return {
      svgId: outcome(() => typeof send(document.documentElement, 'id')),
      defsId: outcome(() => send(defs, 'id')),
      svgUnknown: outcome(() => send(document.documentElement, 'noSuchMessage')),
      defsUnknown: outcome(() => send(defs, 'noSuch:', 1, 'message:', 2)),
      textNode: outcome(() => send(textNode, 'id')),
      nothing: outcome(() => send(undefined, 'id')),
    };
  });
  expect(result).toEqual({
    svgId: { answer: 'string' },
    defsId: { answer: 'my-defs' },
    svgUnknown: { error: " didn't understand: noSuchMessage" },
    defsUnknown: { error: " didn't understand: noSuch:message:" },
    textNode: { error: " didn't understand: id" },
    nothing: { error: " didn't understand: id" },
  });
  expect(events).toEqual([]);
});
