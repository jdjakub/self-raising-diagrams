// Derived files (PRINCIPLES.md Decision 8): committed files that are written from a
// source by a command, never edited by hand. `npm run regenerate` rewrites each one;
// `npm test` (specs/generated.spec.js) fails if a committed one has drifted.
//
// Each entry: `out` is the derived file and `from` its source (both repo-relative);
// `make(page)` runs in a page that has just opened `from` over file:// (so init() has
// run) and returns the derived file's full text.
const { inPage } = require('./lib');

/** The whole document after opening, i.e. after init() normalised it. */
const normalisedDocument = (page) => inPage(page, () => new XMLSerializer().serializeToString(document));

/** CheckersApp's rules: what the diagram's `exportJSForApp` returns, loaded by index.html via <script src>. */
const checkersAppRules = (from) => async (page) =>
  '// GENERATED from ' + from + ' by `cd tests && npm run regenerate`'
  + " (send(semantics, 'exportJSForApp')).\n"
  + '// Do not edit: change the diagram and regenerate (PRINCIPLES.md Decision 8).\n\n'
  + await inPage(page, () => send(semantics, 'exportJSForApp')) + '\n';

module.exports = [
  { out: 'TomasNotations/checkers-normalized.svg', from: 'TomasNotations/checkers.svg', make: normalisedDocument },
  { out: 'TomasNotations/checkers-turkish-normalized.svg', from: 'TomasNotations/checkers-turkish.svg', make: normalisedDocument },
  { out: 'TomasNotations/CheckersApp/rules-checkers.js', from: 'TomasNotations/checkers.svg',
    make: checkersAppRules('TomasNotations/checkers.svg') },
  { out: 'TomasNotations/CheckersApp/rules-checkers-turkish.js', from: 'TomasNotations/checkers-turkish.svg',
    make: checkersAppRules('TomasNotations/checkers-turkish.svg') },
];

/**
 * The same text up to rounding: numbers with 3+ decimals are cut to 2, because
 * standards let geometry functions vary slightly between browsers (PRINCIPLES.md
 * Decision 2). Used to compare a committed derived file with a fresh one.
 */
module.exports.roundedForComparison = (text) =>
  text.replace(/-?\d+\.\d{3,}/g, (n) => String(+(+n).toFixed(2)));
