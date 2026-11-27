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
  { file: 'boxGraph-example.svg', note: 'Mathcha; BoxGraph: names, connections, asJSOG' },

  // Magic-red demos (MagicRedNotation; specs/magic-red.spec.js) and demos of the deleted classic layer
  { file: 'magic-red-id-test.svg', note: 'magic-red boxes; #p1 names a Mathcha polygon-tool pentagon (fire 19); its SweetTalk box predates names on whole connectors' },
  { file: 'containment-stress-test.svg', note: 'magic-red boxes, including retired class boxes (reported as errors)' },
  { file: 'magic-red-errors.svg', note: 'magic-red error cases, one box each, plus code boxes drawn in reverse reading order; its #nil box no longer errs (nil stopped being reserved in phase 5)' },
  { file: 'notational-dispatch.svg', note: 'DefaultMetaNotation demo: (:Name)-titled boxes, some naming notations that do not exist yet (fire 2)' },
  { file: 'solid-physics-test-2.svg', note: 'magic-red boxes; code boxes run, but dragging fails until arrow editing exists (fire 6)' },
  { file: 'hole-carving-test.svg', note: 'its SweetTalk code box has no //! line, so it runs as plain JS and fails (Decision 3); it also calls instantiateAll and the classic BoxGraph/TextGraph (deleted), and parses document.documentElement, which the HTML wrapper makes the <html> element' },
  { file: 'labelGraph-example.svg', note: 'TextGraph demo (the classic TextGraph is deleted): init() runs but nothing parses it (no OmniMeta notation)' },
  { file: 'id-vanilla.svg', note: 'the ID object model, a live idea to revive after the cleanup; init() runs, nothing parses it yet' },

  // Not diagrams meant to work (fire 9 kept them)
  { file: 'music.svg', note: "Tomas's sketch of a music-staff notation, a muse to code against, not a demo; its red box holds #button plus code, so it is reported as a bad ID box" },
  { file: 'empty-console.svg', note: 'console sandbox: loads every script, has no drawing and is not meant to parse; init() notes that no editor is recognised and leaves the page alone' },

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
