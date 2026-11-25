// The HTML apps, opened over file://. People run them from a local web server, since
// Firefox blocks their iframe read over file:// (PRINCIPLES.md Decision 9); Playwright's
// Firefox relaxes that policy, so here they load anyway.
// CheckersApp draws its pieces from the skin (CheckersApp/checkers.svg, in an iframe)
// and plays by the rules in the generated file its <script src> names
// (PRINCIPLES.md Decision 8), so this fails if either link breaks.
const { test, expect } = require('@playwright/test');
const { openFixture } = require('../lib');

test('CheckersApp: board draws, and a piece that can move offers moves', async ({ page }) => {
  const events = await openFixture(page, 'TomasNotations/CheckersApp/index.html');
  const result = await page.evaluate(() => {
    const pieces = () => [...document.querySelectorAll('#app svg > g[onclick], #app svg > g[style*="cursor"]')]
      .filter((g) => g.getAttribute('opacity') === null);
    const ghosts = () => document.querySelectorAll('#app svg > g[opacity]').length;
    const count = pieces().length;
    // Click each piece in turn (the view is redrawn after every click) until one offers moves.
    for (let i = 0; i < count; i++) {
      pieces()[i].dispatchEvent(new MouseEvent('click', { bubbles: true }));
      const n = ghosts();
      if (n > 0) return { pieces: count, firstMovable: i, moves: n };
      document.querySelector('#app svg').dispatchEvent(new MouseEvent('click', { bubbles: true })); // deselect
    }
    return { pieces: count, firstMovable: null, moves: 0 };
  });
  expect(events.filter((e) => e.kind !== 'dialog'), 'errors while opening or playing').toEqual([]);
  expect(result.pieces, 'pieces drawn').toBe(24);
  expect(result.firstMovable, 'no piece offered any move').not.toBeNull();
});
