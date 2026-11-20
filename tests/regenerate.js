// Rewrite every derived file from its source (PRINCIPLES.md Decision 8).
// Run with `npm run regenerate` after editing a source diagram, then review the diff
// before committing, as with snapshot updates. The list lives in derived.js.
const fs = require('fs');
const { firefox } = require('@playwright/test');
const { fixturePath, openFixture } = require('./lib');
const derived = require('./derived');

(async () => {
  const browser = await firefox.launch();
  let failed = false;
  try {
    for (const { out, from, make } of derived) {
      const page = await browser.newPage();
      const events = await openFixture(page, from);
      const text = await make(page);
      await page.close();
      const errors = events.filter((e) => e.kind !== 'dialog');
      if (errors.length) {
        failed = true;
        console.error(`${out}: not written, ${from} reported errors on opening:`, errors);
        continue;
      }
      const before = fs.existsSync(fixturePath(out)) ? fs.readFileSync(fixturePath(out), 'utf8') : null;
      fs.writeFileSync(fixturePath(out), text);
      console.log(`${before === text ? 'unchanged' : before === null ? 'created  ' : 'rewritten'}  ${out}  (from ${from})`);
    }
  } finally {
    await browser.close();
  }
  process.exitCode = failed ? 1 : 0;
})();
