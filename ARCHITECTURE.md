# ARCHITECTURE.md

Implementation map of VVE. Read PRINCIPLES.md for the ideas. Mapped by static reading of the code at `d92680c`; **nothing here has been run in Firefox**. Markers: **[inferred]** = deduced, not confirmed from code; **[stale]** = code that no longer agrees with the rest of the system.

## 1. Load order and globals
SVGs load plain scripts via `<script href>` in this order (see `prepare`): `utils.js` → `bracket-hole-carving.js` → `lang-sweettalk.js` → `lang-descartes.js` → `main-engine.js` → `omnimeta.js` → optional notation file (e.g. `TomasNotations/board-game-notation.js`). Everything is a bare global. `utils.js` sets `svg_parent` to the first `<svg>` at load time. Its `all(selector)` (and `some`, built on it), which the vocabularies and much else use, never returns anything inside `<defs>`: clip paths and patterns are resources, never shapes (CLEANUP.md fire 22); `<defs>` itself is reached with `querySelector`. `./prepare FILE.svg` inserts that standard block after the root `<svg>` (paths `./` or `../` by the file's folder), and wraps the file in `<!DOCTYPE html><html><body>` so the Inspector highlights elements (issues.txt, "POST-PROCESSING"); running it again replaces the engine scripts and keeps a diagram's own. Every SVG with scripts has the standard block; those `prepare` has touched, and the collaborator SVGs, have the wrapper. Inside a wrapped file `document.documentElement` is the `<html>` element, not the `<svg>`.

**Opening runs `init()`, which ends by parsing the diagram (§4 step 7); nothing else runs automatically.** No SVG has inline script or `onload`: omnimeta.js adds a `load` listener. The parse leaves its result in the console global `semantics`, and the user starts the app by hand with `send(semantics, 'start')` or whatever the notation offers (§7). `main-engine.js` does install one live handler at load: `svg_parent.onmouseup`, which shows drag handles (`exposeGeometryControls`) when global `tool === 'select'`.

`init()` lives in main-engine but needs the editor vocabularies, which live in **omnimeta.js**. SVGs that don't load omnimeta.js cannot run `init()` (§8).

## 2. Dispatch (`main-engine.jstalk.js`, top)
- `send(recv, 'a:', x, 'b:', y)` joins keywords → `sendNoKw(recv, 'a:b:', x, y)`.
- `sendNoKw` picks the vtable: `recv.tagName` → `vtables.byTag[tagName]`, or `vtables.domNode` for a tag with no entry of its own; a 2-element Array → `vtables.point`; `recv.vtable` as a string → `vtables[name]`, otherwise the object itself. A receiver with none of these (a text node, `null`, a plain object) gets `vtables.none`, which understands nothing.
- `sendNoKwFrom` walks `_parent` until it finds the selector. If nothing does, it re-sends `doesNotUnderstand:` with `[selector, ...args]`. If that is missing too, it throws `[recv, " didn't understand: ", ...]`.
- Super: `needsSuper(fn)` marks a method. It then gets `supr` first, which re-sends starting from the parent of the vtable where the method was found.
- Wrappers (`GraphNotation-Node`, `NamedThing`, `MathchaArrowShaft`, ...) are `{vtable, dom|elt|inner, ...}`. Their `doesNotUnderstand:` passes the message on to the wrapped element, so geometry messages reach the DOM.
- Tags with their own `byTag` entry: `path polyline line polygon rect ellipse circle text tspan g`. Every other element (`<svg>`, `<html>`, `<defs>`, `<script>`, ...) answers the generic `domNode` messages (`id`, and geometry where the browser can measure it), so hard requirement 1 holds for any element. A message nobody understands always ends in the "didn't understand" error, never a TypeError.

## 3. Vtable hierarchy
```
DOM / geometry (main-engine)           OmniMeta (omnimeta + notation files)
geometric                              OmniMeta
├─ point            ([x,y] arrays)     ├─ SeqSubstrate ─ CharGrammar ─ NumberGrammar
└─ domNode                             │  │                └ PathDataGrammar ─ PowerpointArrowPath
   ├─ byTag.path                       │  │                                  └ AffinityArrowPath
   │  ├─ polyline ─ line               │  └─ VertexGrammar        (unused by any notation)
   │  │  └ polygon ─ rect              ├─ DictSubstrate ─ DOMAttrSubstrate ─ DOMMeta
   │  └─ ellipse ─ circle              │        DOMMeta ─ MathchaHeadShaftRules, PowerpointArrow
   ├─ byTag.text ─ tspan               ├─ ChildSetSubstrate ─ HeadShaftArrow ─ MathchaArrow
   └─ byTag.g                          └─ RegionSubstrate ─ NotationGrammar
Polygon (computed, no DOM)                  ├─ DefaultMetaNotation ─ BoardGameNotation
                                            ├─ BoxGraphOM, MagicRedNotation, CarsNotation
"Classic" notations (main-engine)           └─ AnimationNotation
GraphNotation                            Runtime objects: GraphObject,
GraphNotation-Common ─ -Node, -Edge        NamedThing, AnimationController, MagicRedSetup,
Labeller                                   AbstractArrowShaft ─ MathchaArrowShaft,
LabelledGraph ─ BoxGraph, TextGraph        AbstractArrowhead ─ MathchaArrowhead
LabelledGraph-Node, LabelledGraph-Edge
EditorVocab ─ (set by learnEditor) MathchaVocab | AffinityVocab | PowerpointVocab
```
The tag chain is the "maximal specialisation" ladder: each `specialize` returns a replacement element with a more specific tag, or null. Examples: straight `path` → `polygon`/`polyline`; 4-point `polygon` → `rect` (axis-aligned, corners TL,TR,BR,BL, with a horizontal-flip retry for PowerPoint); 2-point `polyline` → `line`; curved `path` → `ellipse` → `circle`. A path with several sub-polygons becomes a `<g>` of polygons. A curved `<path>` that stays a path measures distances against its curve cut into 16 straight pieces per segment (`flattenPathToSegs` in utils.js, cached per element and `d`), not against its bounding box; arcs still fall back to the bounding box.

Only `init()` uses `EditorVocab`, via `{vtable: EditorVocab}`; notations never see it, since everything after normalisation reads only the canonical form.

## 4. Pipeline: `init()` (main-engine, end of file; runs on open)
1. Unless the file is already normalised, `learnEditor()` picks the editor from `data-exported-from`, or by guessing: `svg.role-diagram-draw-area` means Mathcha; the `serif` namespace means Affinity; `<defs>` means PowerPoint. It then points `EditorVocab._parent` at that vocabulary. If no editor is recognised (e.g. `empty-console.svg`, a console sandbox with no drawing), `init()` logs a note and stops: nothing is normalised or parsed.
2. If `svg[data-normalized]` is set, stop (the file was already normalised). Either way, `ensureNil()` makes sure the document has exactly one empty `<g id="nil">` (`nilElem`, the classic layer's "no shape"); for a fresh file this happens just after the vocab `init` below, whose tidying deletes empty groups.
3. **Vocab `init`** (omnimeta.js) rewrites the editor's XML into canonical forms:
   - Closed: `g.boundary-wrapper > (.boundary-shape, g.shape-interior)`
   - Open, directed (exactly one arrowhead): `g.connector-wrapper[data-origin-pt, data-target-pt, data-origin-out, data-target-out] > (.connector-shaft, .connector-head)`
   - Open, symmetric (no heads, or two; PRINCIPLES.md Decision 4): `g.connector-wrapper.is-symmetric[data-end-pts, data-end-outs] > (.connector-shaft, .connector-head{0,2})`. Each attribute holds two space-separated `x,y` values, paired by position; their order means nothing. Only Mathcha produces this form: the Affinity and PowerPoint importers recognise one-headed arrows only, and leave plain lines as ordinary shapes.
   - Reading connectors (`g` vtable), from these attributes only: `isDirected` (exactly one head); `endpoints` answers for either kind, as [origin, target] when the connector `isDirected` and in arbitrary order otherwise (PRINCIPLES.md Decision 4); `outTangents`, unit tangents pointing out of the connector at each endpoint, in the same order; `originPt`/`targetPt`, which refuse with a clear error unless the connector `isDirected`; `isIncidentOn:` treats both ends alike. The classic `path` messages `originPt`/`targetPt`/`isDirected` ask the connector around the shaft (null when it isn't directed), and `path isArrowhead` reads the `.connector-head` marking. In OmniMeta, `BiGraphFrom:via:to:` only matches directed connectors as `via` edges, so symmetric ones are left for other rules.
   - Text: `g.text-wrapper[.is-multiline][data-string]`

   Per editor:
   - Mathcha: merges the text sub-SVG and renames `composite-shape` (and `g.shape`, the polygon tool's `g.shape > polygon.real`), `arrow-line` and `.connection.real`. `MathchaArrow heads` counts the arrowheads (each marked `.connector-head`); one head gives the directed form via `endpoints`/`outTangents`, none or two give the symmetric form via `symmetricEndpoints` (tips and head directions for two heads, the shaft's own ends for none). Text is g/g/g/text runs joined by line.
   - Affinity: pushes transforms down into the geometry, unwraps groups, and pairs head+shaft paths with `AffinityArrowPath`.
   - PowerPoint: bakes transforms, stitches split `<text>` runs back into paragraphs geometrically, and treats paths with `MAGIC_ARROW_COLORS` fills as arrows (`PowerpointArrowPath`).
4. `seedElements` → specialise each element up to 10 times → give it an id → record it in global `everything`.
5. **Containment** (`findTightestContainerIn:`): the tightest enclosing shape wins; one drawn above the current pick (`covers:`) also wins. Each element is then moved into its container's `.shape-interior` (`reroot`), and the temporary `data-contained-in`/`data-contains` are deleted.
6. **Magic-red boxes** (PRINCIPLES.md Decision 3; `MagicRedNotation` and `MagicRedSetup` in omnimeta.js). A rect stroked exactly `MAGIC_RED` (`rgb(208, 2, 27)`) is setup scaffolding. The parse (`fromRegion:`, rule `Root`) reads and changes nothing (hard requirement 3); it claims every red box and lends its interior to collect its texts in reading order, then claims every red symmetric connector as a probe. It returns a `MagicRedSetup`, kept as the console global `magicRed` (`names`, `errors`, `warnings`, `codeBoxes`). Classification by the first text:
   - `#name` alone: an **ID box**. If a probe has one end at the box (inside, or within 3px of its outline), the target is what the probe's other end touches: the one outline (shape, connector line or text box) within 3px, else the innermost shape containing it. Otherwise the target is the shape the box sits in. The id lands on `.boundary-shape`, `g.text-wrapper` or the whole `g.connector-wrapper`. Errors (reported with `console.error`; the box stays): no target, two or more outlines touched, two or more probes, a probe joining two ID boxes, a name drawn twice, an element named twice, an unusable name (empty, spaces, `nil`), extra text in the box. Red scaffolding is never a target.
   - Text starting with `.`: a retired **class box**, reported as an error.
   - Anything else: a **code box**.
   Then `init()` sends three messages: `applyNames` (report errors; a drawn name beats any undrawn id, so its holder gets a fresh auto id; `everything` is re-keyed), `removeScaffolding` (deletes the ID boxes that worked, their probes, and every code box), and `runCode` (each code box in reading order, top edge then left edge, tops within 3px counting as level; Mathcha's ⩾ ⩽ ⟹ ≡ turned back into ASCII; with a first-line `//!` directive it's compiled by Sucrose (`compile_with_directive` with SweetTalk and Descartes), otherwise it's plain JS; run by indirect `eval`, i.e. at global scope; a failing box is reported and the rest still run). Red one-headed arrows mean nothing to it and stay as decoration.

7. **Parse** (`parseDiagram`, omnimeta.js; PRINCIPLES.md Decision 5). Runs even when step 2 stopped early. The page title is any `(:Name)` text that isn't within `nameEpsilon` outside a region shape (`DefaultMetaNotation pageTitlesIn:`); its notation, or `DefaultMetaNotation` when there is none, is sent `fromDocument`, which sets the console global `semantics`. Two page titles, or one naming no notation, are reported and leave `semantics` null. The result answers messages through a results vtable that the notation names (`resultsVtable`, attached by `resultsFrom:` as a hidden, non-enumerable `vtable`, unless the result already has one): `NotationResults` (`start` does nothing), `MetaNotationResults` (`start` starts each region that understands it, in parse order), `BoardGameResults` (`exportJSForApp`); AnimationNotation's `AnimationController` has its own (`start` = `beginSlideshow`). Nothing runs until `send(semantics, 'start')`.

`init()` is `initDocument()` (steps 1–6) followed by step 7. omnimeta.js adds a `load` listener that runs `init()` once every script has loaded, so opening an SVG that loads omnimeta.js brings it up; `init()` runs once per load (PRINCIPLES.md Decision 10): running it again in the same page is not supported.

Other PRINCIPLES.md entries: **connector attachment** = `path connections` (writes `data-connects`/`-connectors`), `GraphNotation-Edge connections`, OmniMeta `GraphObject connectionsOf:`/`elementAt:matching:`. **Arrowhead direction** = `HeadShaftArrow` + `AbstractArrowShaft orientWith:` (the shaft end nearer the head tip is the target). **Stringification** = vocab `init` (`data-string`). **Magic red** = step 6.

**[stale] The classic layer predates the canonical forms** (commit `2ef5577` "Towards canonical DOM"). `BoxGraph` and `TextGraph` still look for `.is-paragraph`, `.connection` and `.arrow-line`, which no vocabulary produces any more. The classic `isDirected` is always false for the same reason. The OmniMeta notations, including the magic-red step, are unaffected by this.

## 5. Two notation layers
**Decision (Joel):** the classic layer is being retired in favour of OmniMeta, and canonical forms are to be used everywhere. Until it is gone, both exist:
- **Classic** (main-engine), built via `send({vtable:'X'}, 'fromRegion:', scope)`: `GraphNotation` claims nodes and doesn't look inside them; `Labeller` greedily pairs labels with the nearest labellable and draws magenta "LLL" lines into the DOM, from which `LabelledGraph` names things. The blue box-and-arrow meta-notation (classic `DefaultMetaNotation`), `ActiveButton` and the `JS` compiler are deleted (PRINCIPLES.md Decision 5; an OmniMeta `DefaultMetaNotation` replaces it, CLEANUP.md fire 2).
- **OmniMeta** (omnimeta.js + notation files): PEG-style grammars where each rule is a vtable method. Entry point: `match(grammar, input, rule)` (null on failure), or `NotationGrammar fromDocument` (sets `window.semantics`), which defaults to `match(..., 'Root')`.
- **`DefaultMetaNotation`** (omnimeta.js; PRINCIPLES.md Decision 5): a box titled `TITLE (:Name)` (title text within `nameEpsilon` outside the box) has its interior parsed by `Name`, a rule of the receiving notation if it has one (`match`), else a notation (`isNotation`: its `_parent` chain reaches `NotationGrammar`; `fromRegion:`). `fromRegion:` returns a table from each TITLE to its result. The parse (rule `TitledRegions`) claims each titled box, which prunes its inside, and its title text, given closest first among the region shapes still reachable (`titleTextNear:`, the same pairing as `Named:`); a box with no title isn't claimed, so the search descends into it (Tomas's page-sized white box). Regions are then parsed in reading order (`orderRegions:`, overridable). Diagram errors go to `console.error` and to the receiver's `errors` list, and the region is skipped: a nameless `(:Name)` title, two regions with one title, a Name that is neither rule nor notation, a region that doesn't parse or throws. BoardGameNotation is built on it (§7). It is the diagram's notation when there is no page title (§4 step 7).

## 6. OmniMeta substrates
A match is `m = {vtable: grammar, cursor, memo}`. All mutable state lives on `m`; grammars are meant to be shared and stateless. Backtracking = restore `m.cursor` + throw `fail`. **Invariant:** the cursor rolls back on backtrack; mutation of other objects does not. A *Substrate* owns a cursor type (`initialCursor:`, `cursorKey:`); a *Grammar* reuses one. Combinators: `or: opt: not: lookahead: many: many1: pred:`. There is no memo or left recursion yet (`apply:` is a plain send). `many:` guards against looping by checking that `cursorKey:` changed.

| Substrate | Cursor | Primitives |
|---|---|---|
| SeqSubstrate | `{stream, idx}` | `anything`, `exactly:`, `end` (strings, token lists, vertex lists) |
| DictSubstrate / DOMAttrSubstrate | `{dict, consumed:Set<key>}` | `anyKey`, `key:` (JS object keys / DOM attributes) |
| DOMMeta | same, `dict` = current element | `parent`, `firstChild`, `nthChild:`, `querySelector:`, `findFirstMatching:` |
| ChildSetSubstrate | `{parent, consumed:Set<Element>}` | `anyChild`, `childWhere:`, `childMatching:inGrammar:` (children as an unordered set) |
| RegionSubstrate | `{scope, consumed:Set<Element>}` (+ transient `dict`) | `claimMatching:`, `claimFirst:onExhausted:piercing:quickTest:` |

`NotationGrammar` (on RegionSubstrate) supplies the shared combinators:
- `Named:` claims a thing, then claims the label closest-first pairing gives it (PRINCIPLES.md Decision 7), else answers name `null`. Just before the claim it captures the rivals: every unclaimed element its rule matches (`unclaimedMatching:`). Then `closestLabelFor:among:from:` pairs rivals with the unclaimed labels (`unclaimedLabels`, which can see inside claimed boxes), tightest pair first (`isName:for:` decides which pairs are allowed; equal distances go in reading order), and only the cluster linked to the claimed thing is paired. Nothing is cached: each claim re-pairs what is still free, which within one rule gives the same answer as pairing all at once, and between rules means earlier rules in the grammar choose first. Caveat: a notation that takes labels with some other rule *between* two claims of the same naming rule would let file order back in; none does today.
- `Box:` claims a box, then parses its interior with a separate match.
- `GraphWithVertices:andEdges:` (E* then V*); `BiGraphFrom:via:to:` (only references the endpoints, doesn't claim them); `claimAll:near:within:`.
- Tunable distances `nameEpsilon` 20, `connectToShapeEpsilon` 3, `connectToTextEpsilon` 15.
- Default element rules (`Label`, `Shape`, `Connector`, `BoxShape`, `Any`), each with an optional `<Rule>Sel` CSS selector used as a cheap pre-filter.

### claimMatching: vs lend:
| | `claimMatching: rule` | `lend: grammar input: x rule: r` |
|---|---|---|
| Match object | same `m`, same grammar chain | new child match (`matchStrict`), fresh memo and cursor from *grammar*'s `initialCursor:` |
| Input | searches `cursor.scope` in document order | anything: string, element, vertex array, ... |
| How the rule runs | on each candidate in turn: `cursor` briefly gains `dict = candidate`, then is restored | the foreign start rule on its own cursor |
| Effect on caller | **consumes** the hit and its wrapper (`localRoot`); later claims skip that whole subtree (opacity); undone on backtrack | none: the child's claims stay invisible to the caller; only the value comes back |
| Failure | `fail` when the region is exhausted | child's `MATCH_FAILED` is re-thrown as `fail` |
| Purpose | claim elements within one region, without overlap | cross cursor types (attribute string → path grammar), or parse a sub-region in isolation |

They combine in `Box:` (claim, then lend the box's `interior` to `self.vtable`): the outer parse can't see in, and the inner parse starts with an empty consumed-set. `BoardGameNotation Before:After:` *references* boxes (`boxAt:`, no claim) before lending, so one box can serve several arrows **[inferred purpose]**. `lend:` takes rule *names* only: a thunk would break `apply:`. It doesn't pass grammar parameters on yet (the comment says this is planned).

## 7. Collaborator notations: wiring and launch
All three are `NotationGrammar` subclasses (BoardGameNotation via `DefaultMetaNotation`), loaded as the last `<script>` of their SVGs. Every compiled `.js` matches what `compile-jstalk` produces from its `.jstalk.js` today (checked).

**BoardGameNotation** (`TomasNotations/board-game-notation.jstalk.js`, PowerPoint).
- Built on `DefaultMetaNotation` (§5): each box title `NAME (:Rule)` picks one of its rules for that box: `BoardLegend`, `BoardState`, `MoveSpec`, `TransformSpec`, `CombosSpec`. The page-sized white box the regions sit on is looked through. It overrides `orderRegions:` (legend first, then board state, then the rest in reading order; CLEANUP.md fire 21) and `parseRegion:` (installs the closures below, tags each result with `fromRule`).
- Pieces are identified by `similarShapes` against the legend's examples; zones by a hardcoded `stroke-width` selector.
- Side effect: keeps the parsed legend and board state on the shared vtable (`_legend`, `_state`, read through `boardPieces`/`boardZones`), breaking the stateless-grammar rule. Each parse clears them first, so a later parse never sees an earlier one's; overlapping parses would still clash (PRINCIPLES.md Decision 10; CLEANUP.md fire 8). A region that needs a missing or unparsed legend or board state is reported as a diagram error naming what it needs, and skipped (fire 24).
- Launch: the heading is the page title (`CHECKERS (:BoardGameNotation)`), so opening runs `init()` and parses into `semantics`. Then `send(semantics, 'exportJSForApp')` (`BoardGameResults`; the console instruction drawn on the diagram says so) returns JS source. That output is a derived file (PRINCIPLES.md Decision 8): `npm run regenerate` writes it to `CheckersApp/rules-checkers.js` and `rules-checkers-turkish.js`, and `CheckersApp/index.html` loads one of them (Turkish now) with `<script src>`.
- `*-normalized.svg` have `data-normalized`, so `init()` skips to step 7 and parses them straight away; they give the same results as the raw files. They are derived files (PRINCIPLES.md Decision 8): `cd tests && npm run regenerate` rewrites them from the raw files (the document after opening, serialised), and the suite fails if they have drifted.
- `testCheckers` (Tomas's own assertions) now fails, because it hardcodes auto-ids that have shifted. The harness runs a port of it that compares ids by order of appearance; that passes on the raw and normalised files.

**CarsNotation** (`cars-notation.jstalk.js`, PowerPoint `cars.svg`; unfinished: on cars.svg it currently finds no cars, see CLEANUP.md fire 15). `Root = Car* RoadPath* Arrow*`. `Car` = a 9-vertex polygon plus exactly 2 circles within 10px (`claimAll:near:within:`). `RoadPath` = a path with stroke-width `1.33333px` plus 10-vertex polygon markers within 2px. Launch: the page title `CARS (:CarsNotation)` (top left, white on the background) makes opening parse it into `semantics`. `CarsApp/` does **not** use it: `cars.html` reads hardcoded ids from the script-free `cars-spin.svg` in an iframe.

**BoxGraphOM** (`omnimeta.jstalk.js`, Mathcha `boxGraph-example.svg`). `Root = Graph(Named(Box), Named(Arrow))`: black rects as boxes, open shafts as arrows, each optionally named. Its result (`BoxGraphResults`, a `GraphObject`) answers `connectionsOf:`, which reads the arrow's whole connector, so a directed arrow gives its origin box first; and `asJSOG`, the graph as linked JS objects (`objs.A.foo === objs.B`; unnamed boxes become `anon1`, ...; unnamed arrows are left out; a named arrow needs one head). Launch: the page title `(:BoxGraphOM)`.

**AnimationNotation** (`CamilleNotations/animation-notation.jstalk.js`; Affinity SVGs, except Mathcha `anim-test.svg`).
- `Root`: a green (`rgb(45,184,10)`) arrow from a green label names its target element. Red (`rgb(184,10,10)`) boxes each hold a `SeqGraph = Graph(Text, Named(SeqArrow))`; texts can be vertices, so the name-vs-endpoint test is on.
- Compiles to an `AnimationController` (`byEvent`, `cmdsByState`). Commands: `opacity stroke scale text wait anim`. Events: `click`, `click N`, `Ns`.
- Launch: the page title (`Example: animating a stack (:AnimationNotation)`; anim-test's is a bare `(:AnimationNotation)`) makes opening parse it into `semantics`. Then `send(semantics, 'start')` (= `beginSlideshow`); click.

**Apps**: `CheckersApp/index.html` + `app.js` and `CarsApp/cars.html` + `cars.js` are standalone Elm-style HTML pages. They read their SVG (a hand-made skin, Decision 8) through `iframe.contentDocument`; CheckersApp's rules come from a generated file (§7). Firefox's default file:// policy gives each file its own origin, so that read fails over file://; the apps are run from a local web server, an accepted exception to hard requirement 5 (PRINCIPLES.md Decision 9). Playwright's Firefox relaxes that policy, so the harness opens them over file:// regardless.

## 8. Which SVGs exercise what
| File | Editor | Exercises | Notes |
|---|---|---|---|
| principles/1–6 | Mathcha | documentation only (no scripts) | show the *old* encodings (`composite-shape`, `arrow-line`, `is-paragraph`, `data-connects`) |
| boxGraph-example | Mathcha | vocab, containment, BoxGraph / BoxGraphOM (page title `(:BoxGraphOM)`, so opening parses it) | no red boxes; boxes A–D and arrows foo, bar, baz read as drawn |
| labelGraph-example | Mathcha | TextGraph | classic only: `init()` runs, nothing parses it |
| containment-stress-test, magic-red-id-test | Mathcha | containment, magic-red ID boxes (container and probe), code boxes, retired class boxes, displaced ids | demo code assumes names on shafts |
| notational-dispatch | Mathcha | `DefaultMetaNotation`: boxes titled `(:BoxGraphOM)`, `(:TextGraph)`, `(:ActiveButton)` | the two BoxGraphOM boxes parse (their names and connections are in the snapshot); the TextGraph and ActiveButton boxes report errors, kept as reminders: they have no OmniMeta notation |
| hole-carving-test | Mathcha | SweetTalk holes, meta-dispatch, `asJS` | its SweetTalk code box lacks a `//!` line, so it runs as plain JS and fails; it also uses classic `instantiateAll` |
| solid-physics-test-2 | Mathcha | SweetTalk+Descartes, `Polygon intersectWith:`, `vupd` vector arrows, ID boxes naming connectors | code boxes run; dragging fails until arrow editing exists (CLEANUP fire 6) |
| id-vanilla | Mathcha | the ID object model (commented-out code at the end of main-engine, kept): a live idea, to be revived after the cleanup | `init()` runs, nothing parses it yet |
| music | Mathcha | Tomas's sketch of a music-staff notation: a muse to code against, not a working demo | its red box holds `#button` plus code, reported as a bad ID box |
| empty-console | none | console sandbox: loads every script so Joel can experiment in the console; not a diagram, not meant to parse | `init()` recognises no editor and leaves the page alone |
| rect-controls-wiring-diagram, solid-physics-test-2-theory, CamilleNotations/Extra ideas | — | design notes | |
| old-approaches/v3: boxGraph-bootstrap, svgEdit, solid-physics-test | Mathcha | archived by CLEANUP fire 9 (an older engine copy, an editing experiment superseded by `exposeGeometryControls`, physics v1); not in the harness, and their relative script paths no longer resolve | archive |
| TomasNotations/checkers(-turkish)(-normalized), cars | PowerPoint | PowerpointVocab, BoardGame/Cars notations | §7 |
| CheckersApp/checkers.svg, CarsApp/cars-spin.svg | PowerPoint | no scripts; iframe sources for the apps: hand-made skins, sources in their own right (Decision 8) | |
| Camille Description, Example stack, anim-test | Affinity / Mathcha | AffinityVocab, AnimationNotation | |

## 9. Orientation / shoelace sign convention
- Both implementations sum `xᵢ·yᵢ₊₁ − xᵢ₊₁·yᵢ`: `shoelaceArea` (omnimeta, halved) and `convex_poly_verts_screen_cw` (utils, not halved). SVG's y axis points down, so a **positive sum means clockwise as seen on screen**. Check: `rect vertices` gives TL,TR,BR,BL and a sum of +2wh.
- `convex_poly_verts_screen_cw` returns screen-clockwise vertices (reversing negative input), which is what `convex_polys_intersection` expects. Avoid "CW"/"CCW" without saying "on screen": the maths names assume y up, so they swap meaning here.
- `clip_poly_by_half_plane` counts cross ≥ 0 as inside: on screen that's the right-hand side of the edge, i.e. the interior of a positive polygon. Its negated denominator is correct: t = −cross(e, a−A) / cross(e, d).
- `normal_for_seg` rotates (vx,vy) to (−vy,vx): **inward** on screen for positive polygons.
- `VertexGrammar` canonical order: start at the lex-min vertex (lowest x, then y), reverse if the sum is negative. So screen-clockwise from the left(-top) vertex; for an axis-aligned rect, TL,TR,BR,BL.
- The Mathcha arrowhead matrix (columns: look back, look left; `MathchaArrowhead lookAlong:`) is a separate convention, unrelated to this sign.

## 10. `_claimedLabels` caching
- `Labeller run` sets `_claimedLabels`, `_claimedLabellables` and `_drawnLines` on the Labeller JS object, replacing them on every run (no invalidation).
- Only `attachmentGraph` reads them, building a new `GraphNotation` over the lines just drawn (compared by `l.dom || l`, since wrappers are re-created per call). Owners keep that object (`self.boxAttachments`, `self.arrowAttachments`) and its own `_nodes`/`_edges` cache serves `nameFromAttachments`.
- Claims are **not** passed between passes via `_claimedLabels`: `unclaimedLabels()` re-derives them from the DOM (a label is taken if any `g.attachment-line > line` endpoint lies inside its box). So the magenta lines in the document are the lasting record, and running `run` twice draws duplicates **[inferred]**.
- Contrast OmniMeta `Named:`: a claimed label lives only in the cursor's `consumed` Set, undone on backtrack and never written to the DOM.

## 11. Document vs JS state (hard requirement 2)
PRINCIPLES.md Decision 6: the canonical form is the document; caches stay out of it. What the DOM holds after `init()`:
- **Canonical form** (document): the wrapper classes, nesting by containment, connector ends and directions (`data-origin-pt`/`-target-pt`/`-origin-out`/`-target-out`, `data-end-pts`/`-end-outs`) and `data-string`. Normalisation writes them once; an already normalised file is read straight from them. Code that changes geometry must keep them consistent; today nothing moves connectors on the canonical form (`vupd` is broken, and the drag handles leave stale ends; arrow editing is feature work after the fires, CLEANUP.md fire 6).
- **Ids**: drawn names from `#` boxes (meaning; the boxes are then deleted as scaffolding under Decision 3's scoped exception, so reloading the *original* file re-runs them), editor ids, and auto ids (`e411`, `t41`). Auto ids are handles, numbered in file order: consistent within a document, so notations use them as names (BoardGameNotation's and AnimationNotation's state names); tests compare them up to renaming.
- **Pipeline marker**: `data-normalized` (the file is already canonical; `init()` skips to the parse).
- **Classic leftovers**, going with the classic layer: `data-connects`/`-connectors`/`origin`/`target` and the magenta "LLL" lines.

JS-only, and that's correct for caches and parse results: `pieceName`, `zone`, `js_func`, `_connections`, `semantics`, `magicRed`. JS-only as a known gap: the animation's `animState`/`timerId`/`activeAnim` and its animated styles (held by the browser's animations, not written to attributes), so a reload restarts the slideshow from the drawn initial state. Saving a running diagram is deferred (CLEANUP.md fire 23).

## 12. Regression harness (`tests/`)
Playwright driving its own Firefox build over `file://`. It is dev-only: no SVG loads anything from `tests/`, and runtime stays dependency-free. Commands and the snapshot-approval rule are in AGENTS.md "Testing".
- `fixtures.js`: every tracked SVG outside `old-approaches/`, each with a note on what it is or why it fails.
- `lib.js`: shared helpers (open a fixture, record errors, turn page values into JSON, scrub machine paths).
- `specs/smoke.spec.js` (stage 1): for every fixture, records its `<script href>` references and whether each file exists, any page or console errors while opening (which runs `init()`), and whether `init()` exists and what kind of `semantics` the parse left (its vtable and number of entries; `"undefined"` when `init()` didn't run or threw).
- `snapshots/<spec>/<fixture>.json`: committed results. A failing fixture's snapshot records the failure, so a fix shows up as a snapshot diff.
- `specs/notations.spec.js` (stage 2): launches each collaborator notation as a person would in the console and records its result as a readable text report: checkers (all four files, plus the `testCheckers` port against `expected/tomas-checkers.json`), cars, both animation diagrams (with a simulated click-and-wait playback on a fake clock), and BoxGraphOM. Reports avoid auto-ids: elements are described by appearance (`rect @30,40 90x80 fill=...`), and any remaining ids become `#1`, `#2`, ... in order of appearance.
- `specs/normalisation.spec.js` (stage 3): the whole `<svg>` tree after `init()`, one element per line, for one diagram per editor (Mathcha boxGraph-example, Affinity animating-a-stack, PowerPoint checkers), plus Mathcha magic-red-id-test for symmetric connectors and the magic-red step's effect on the tree, headed by counts of the canonical forms. A symmetric connector's ends are sorted, since their written order means nothing. Auto-ids show as `id=auto`, attributes are sorted, decimals rounded to 2 places, and values over 500 characters (except paragraph text) shortened to a fingerprint.
- `specs/meta-notation.spec.js`: `DefaultMetaNotation` on checkers.svg (as plain titles that name no notation, then through a test notation with one rule and stand-in notations, with titles rewritten in the page to trigger each error), on its demo notational-dispatch.svg, and on a diagram with no titles: the results in parse order and the errors.
- `specs/magic-red.spec.js`: for each magic-red demo, the names applied and where they landed (by appearance), the diagram errors, the code boxes in run order with each outcome, and the red elements left in the document.
- `specs/generated.spec.js`: every `.jstalk.js` is listed in `compile-jstalk` and its committed `.js` is exactly the transpiler's output (runs Perl, no browser); and every derived file is what `npm run regenerate` would write from its source today, up to rounding of long decimals (PRINCIPLES.md Decision 8).
- `specs/apps.spec.js`: opens CheckersApp over `file://` and checks it draws its 24 pieces without errors and that a piece offers moves, so a broken link to the skin or the generated rules fails.
- `derived.js`: the derived files (PRINCIPLES.md Decision 8), each with its source and how to make it from the opened source; currently the two `-normalized.svg` files and CheckersApp's two rules files. `regenerate.js` (`npm run regenerate`) rewrites them all.
- `expected/`: hand-written or extracted expectations, as opposed to generated snapshots (currently Tomas's `testCheckers` strings).
