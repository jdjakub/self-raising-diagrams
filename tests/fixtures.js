// Every SVG the harness knows about, with paths relative to the repo root.
// `note` is for humans: why a fixture is expected to fail, or what it is for.
// Fire numbers refer to CLEANUP.md.
module.exports = [
  // Collaborator notations (OmniMeta; expected to work)
  { file: 'TomasNotations/checkers.svg', note: 'PowerPoint; BoardGameNotation' },
  { file: 'TomasNotations/checkers-normalized.svg', note: 'pre-normalised: init() skips straight to the parse; derived from checkers.svg (npm run regenerate)' },
  { file: 'TomasNotations/checkers-turkish.svg', note: 'PowerPoint; BoardGameNotation' },
  { file: 'TomasNotations/checkers-turkish-normalized.svg', note: 'pre-normalised; derived from checkers-turkish.svg (npm run regenerate)' },
  { file: 'TomasNotations/cars.svg', note: 'PowerPoint; CarsNotation (unfinished: finds no cars, fire 15)' },
  { file: 'CamilleNotations/Example — animating a stack.svg', note: 'Affinity; AnimationNotation' },
  { file: 'CamilleNotations/anim-test.svg', note: 'Mathcha; AnimationNotation' },
  { file: 'CamilleNotations/Description of the notation.svg', note: 'Affinity; documentation that loads the engine' },
  { file: 'boxGraph-example.svg', note: 'Mathcha; BoxGraphOM: names and connections' },

  // Magic-red demos (MagicRedNotation; specs/magic-red.spec.js) and classic-layer demos (fire 13)
  { file: 'magic-red-id-test.svg', note: 'magic-red boxes; #p1 sits in an un-normalised Mathcha pentagon; its SweetTalk box predates names on whole connectors' },
  { file: 'containment-stress-test.svg', note: 'magic-red boxes, including retired class boxes (reported as errors)' },
  { file: 'magic-red-errors.svg', note: 'magic-red error cases, one box each, plus code boxes drawn in reverse reading order' },
  { file: 'notational-dispatch.svg', note: 'DefaultMetaNotation demo: (:Name)-titled boxes, some naming notations that do not exist yet (fire 2)' },
  { file: 'solid-physics-test-2.svg', note: 'magic-red boxes; code boxes run, but dragging fails until arrow editing exists (fire 6)' },
  { file: 'hole-carving-test.svg', note: 'no omnimeta.js (fire 13)' },
  { file: 'labelGraph-example.svg', note: 'no omnimeta.js (fire 13)' },
  { file: 'id-vanilla.svg', note: 'no omnimeta.js (fire 13); the ID object model, a live idea to revive after the cleanup' },

  // Not diagrams meant to work (fire 9 kept them)
  { file: 'music.svg', note: "Tomas's sketch of a music-staff notation, a muse to code against, not a demo; loads missing general-containment.js (fire 13)" },
  { file: 'empty-console.svg', note: 'console sandbox: loads every script, has no drawing and is not meant to parse; loads deleted probe.js (fire 13); init() throws: falls back to Mathcha (fire 15)' },

  // No scripts: documentation, notes and app assets (should just load)
  { file: 'principles/1-most-specialized-tag.svg' },
  { file: 'principles/2-dom-tree-spatial-containment.svg' },
  { file: 'principles/3-open-paths-connect-closed-shapes.svg' },
  { file: 'principles/4-open-paths-arrowhead-directed.svg' },
  { file: 'principles/5-stringify-paragraph-text.svg' },
  { file: 'principles/6-magic-red-boxes-backdoor.svg' },
  { file: 'rect-controls-wiring-diagram.svg' },
  { file: 'solid-physics-test-2-theory.svg' },
  { file: 'CamilleNotations/Extra ideas.svg' },
  { file: 'TomasNotations/CheckersApp/checkers.svg', note: 'iframe source for CheckersApp: a hand-made skin, a source (Decision 8)' },
  { file: 'TomasNotations/CarsApp/cars-spin.svg', note: 'iframe source for CarsApp: a hand-made skin, a source (Decision 8)' },
];
