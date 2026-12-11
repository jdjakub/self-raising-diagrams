# CLEANUP.md

Inventory of fires: stale claims, legacy/new conflicts, broken files and dead code. These come from a static read of the code at `a12ce7e`, checked against the harness's smoke test (stage 1; results in `tests/snapshots/smoke.spec.js/`). Items marked **[confirmed]** or **[refuted]** were checked that way; **[inferred]** items are still unverified. Section numbers (§) refer to ARCHITECTURE.md.

## How the list is ranked
Hottest first. A fire is hotter when:
1. it needs **your** judgement (an agent can't settle it alone);
2. it blocks other fires or the retirement of the classic layer;
3. it puts a hard requirement or a stated principle at stake;
4. it breaks something now, or misleads whoever reads the code next.

Mechanical fires with an obvious fix sink to the bottom, however many there are. Each fire lists:
- **Prediction**: my guess at what you'll decide.
- **Confidence**: how sure I am of that guess.
- **Decision**: **JOEL** means it needs your call; *agent* means an agent can do it once approved.

---

## Burning: needs your judgement

### 1. Magic-red boxes live only in the classic layer, and they're broken (**done**)
- **What**: ID boxes (`#name`) and code boxes were steps 6–7 of `init()`, built on classic `EdgeDrivenGraphNotation`/`CodeExecutionNotation`. They looked for `.is-paragraph` and `.connection`, which no editor vocabulary produces any more (§4), so `init()` crashed on all four magic-red demos.
- **Decided** (PRINCIPLES.md Decision 3): re-express both box kinds in OmniMeta. Containment or a red probe line names the target (probe wins); ambiguous or missing targets and clashing boxes are reported errors; a drawn name beats any undrawn id; code boxes always go through Sucrose (no shebang = plain JS) in reading order; both kinds are deleted after running, as setup scaffolding. A connector's name lands on the whole connector (`g.connector-wrapper`), not its shaft.
- **Done**: `MagicRedNotation` (omnimeta.js) replaces the classic code, which is deleted. All four demos now finish `init()`; `tests/specs/magic-red.spec.js` reports the names, errors and code-box outcomes for each. A code box with no `//!` line runs as plain JS without calling Sucrose, so a diagram needn't load the Sucrose scripts unless its code uses them.
- **Remaining**: none. containment-stress-test was deleted (2026-12-04): magic-red-id-test covers everything else it tested, and its malformed ID box became `#two words` in magic-red-errors. magic-red-id-test is done: Joel redrew its first code box (2026-12-04), which assumed names sat on arrow shafts (`a.parentElement`) and so stroked the whole page green and blanked a neighbouring red line; it now turns the coolest arrow's shaft and head green. He also removed the deprecated red "Sucrose" arrow and its label. Its `#bidi-arrow connections` box works since Decision 11 (2026-11-30): a connector answers `connections` through the notation in force where it is drawn, else a background context that answers from geometry (see fire 25). (`#p1` names its pentagon since fire 19.) solid-physics-test-2's top box needed no redrawing: since fire 6 it reads its arrows as drawn. `magic-red-errors.svg` covers each error case. See also fires 19 and 20.

### 20. Some red boxes should stay visible (**done**)
- **Decided** (2026-12-04, PRINCIPLES.md Decision 3): code boxes stay on screen after running; ID boxes that worked, and their probes, are still deleted. Every current code box is one worth seeing, so no marker yet; one for a code box that should disappear (a finished app) is to be designed when a diagram first needs it. Notation results were unaffected; only the magic-red snapshots changed.
- **What**: Decision 3 treats every magic-red box as setup scaffolding and deletes it after `init()`. But in solid-physics-test-2 the physics code is worth keeping on screen while debugging, in space that is otherwise wasted. So some red boxes are meant to disappear and others to stay.
- **Question**: how does a diagram say which? For example a second magic colour, a marker in the box, or a per-diagram setting. Hard requirement 2 applies: a box that stays is part of the document, so whatever it did must still be reproducible on reload.

### 2. No single way for a diagram to name its notation and start itself (**done**)
- **Plan** (one commit per step, harness after each):
  1. Delete the classic blue `DefaultMetaNotation` (and its region vtable), `meta_boxgraph_init`, the blue-colour helpers, `ActiveButton` and `vtables.JS`. notational-dispatch stays known-broken until Joel re-exports it. **Done**; Joel has since re-exported notational-dispatch with titled boxes and no code box. It keeps titles naming notations that don't exist yet (`TextGraph`, `ActiveButton`) as reminders. `EdgeDrivenGraphNotation`, left unused, is deleted too.
  2. New OmniMeta `DefaultMetaNotation`, extracted from BoardGameNotation's region dispatch (replacing `RegionDispatchNotation`): titled regions in reading order, looking through untitled boxes (this retires BoardGameNotation's "first `<g>`" hack), rule-then-notation lookup, results keyed by title, and reported errors (nameless title, unknown name, two regions with one title). **Done**: tested by `specs/meta-notation.spec.js` on checkers.svg; `RegionDispatchNotation` goes in step 3 with its last user.
  3. BoardGameNotation rebuilt on it, keeping its legend-then-board-state order (fire 21). **Done**: its results are unchanged and `testCheckers` still passes; regions after those two now come in reading order rather than file order, which reorders the move rules in `exportJSForApp`'s output across labels only (the app looks rules up by label, so play is unaffected). `RegionDispatchNotation` is deleted, and with it the fire 15 `findIndex` bug.
  4. On open: `init()`, then the parse (page title, else `DefaultMetaNotation`) into `semantics`; two page titles are an error. `send(semantics, 'start')` runs the app: AnimationNotation begins its slideshow; `DefaultMetaNotation` starts each region that has a `start`. **Done**: the parse is `init()`'s last step (also on already normalised files), and omnimeta.js runs `init()` on load. `semantics` answers messages through a hidden results vtable that its notation names (`BoardGameResults` holds `exportJSForApp`, moved from BoardGameNotation). The harness no longer calls `init()`. Until step 5, checkers opens with eight region errors, and the demos still need an explicit `fromDocument`.
  5. Page titles in the demos: the agent copies each editor's own text SVG into the PowerPoint and Affinity exports (checkers ×4 including `-normalized`, cars, animating-a-stack); Joel re-exports the Mathcha ones (anim-test, boxGraph-example, notational-dispatch). **Done** for the hand-edited ones: each heading gained its `(:Name)` (cars got a new heading text), the checkers console instruction now says `send(semantics, 'exportJSForApp');`, and both checkers `-normalized` files were regenerated (which also brought them up to the current engine). BoxGraphOM gained a `Root`, so its notational-dispatch boxes parse. Joel re-exported anim-test `(:AnimationNotation)` and boxGraph-example `(:BoxGraphOM)` (its two-line "sample text" became the page title).
  6. Harness launch scripts reduced to "open, read `semantics`", with snapshot changes shown to Joel; ARCHITECTURE.md §4, §5, §7 and this fire updated. **Done**: no spec launches a notation by hand any more (meta-notation.spec.js still runs `DefaultMetaNotation` directly, on purpose, to test it).
- **Done**: every demo that loads a notation names it with a drawn page title and opens straight into `semantics`. Left for other fires: region ordering conventions (21), BoxGraphOM names (4, done), the black checkers background (22), and the notations notational-dispatch names that don't exist yet (`TextGraph`, `ActiveButton`).
- **Decided** (PRINCIPLES.md Decision 5): drawn `(:Name)` titles. A box titled `TITLE (:Name)` is parsed by `Name`: (b) is extracted from BoardGameNotation as the new `DefaultMetaNotation`, assumed when there is no page title, and (a) is retired. A bare `(:Name)` text on the page names the whole diagram's notation. Opening the SVG runs `init()` automatically; starting the notation is a manual console command. `ActiveButton` goes with (a). Rejected: a red code box as the launcher (works today, but the notation is named in code and vanishes after running), and an SVG attribute written by `prepare` (invisible in the drawing).
- **What**: there are five conflicting mechanisms:
  - (a) blue box + blue arrow to a name text (`DefaultMetaNotation`, classic, broken);
  - (b) `NAME (:Rule)` box titles (`BoardGameNotation` via `RegionDispatchNotation`);
  - (c) a red code box that does the dispatch itself (notational-dispatch, hole-carving-test);
  - (d) console commands written as text in the diagram (checkers);
  - (e) nothing at all (cars, animation; launch is guesswork, §7).
- **Consequence**: nothing is actually self-raising. `init()` never runs on load, and every demo needs its own console incantation. PRINCIPLES.md says "a diagram can name its own notations", but there is no agreed way to do it.
- **Prediction**:
  - One OmniMeta region-dispatch notation in which a region names its notation visually: (a) re-expressed in OmniMeta, with (b) as the in-title shorthand.
  - The whole diagram declares its top notation the same way.
  - `init()` runs automatically on load, then dispatches.
- **Confidence**: low-medium. (a) vs (b) is a taste call.
- **Decision**: JOEL (decided: Decision 5). It blocked the uniform harness entry point, which now exists: open the fixture, read `semantics`.

### 21. Regions that depend on each other have no explicit order (**done**: first implementation, checkers)
- **What**: Decision 5 parses titled regions in reading order by default. Checkers has implicit dependencies: the legend must be parsed first (it defines the pieces), then the board state (it defines the zones), so BoardGameNotation reorders its regions in code. Nothing in the diagram says so.
- **Question** (as first posed): what explicit, drawn convention lets a diagram state such dependencies?
- **Direction** (discussed 2026-12-04 to 2026-12-07; converging, not yet a decision): no drawn ordering convention, no arrows between regions, and no dependencies written in titles. The dependency is already evident to the eye: the legend announces which shapes are which pieces, and the other regions use them. The question became how much the system works out for itself, by analogy with name binding in programming languages.
  - **Three kinds of reference in checkers; only one needs an order.** By text: the combinations graph's arrows are labelled with move names (`KING[RU]`), resolved by string later, by the app. By resemblance within one region: `CombosSpec` collects its graphs and its "Initial / final state" exemplar, then matches states to exemplars (two passes inside one rule). By resemblance across regions: pieces (against the legend) and zones (against the initial board). Only the last needs an order, because the legend decides what counts as a piece (Joel: a shape is a piece because it is in the legend), so it steers the parse rather than naming things afterwards. Compare Prolog's `op/3` (declare before use, because it steers the parser) with Haskell's fixity declarations (anywhere in a module; operators are parsed flat and re-associated afterwards, so that order doesn't matter).
  - **The ideal: grammar rules defined by the diagram.** The legend region is the right-hand side of `BoardPiece`, drawn: an ordered choice with one alternative per entry, each matching by resemblance to its exemplar and carrying its name (like a datatype declaration whose constructors' syntax is drawn). In the parsing literature this is close to adaptable grammars (Christiansen; Shutt's recursive adaptable grammars; cited from memory, unchecked), where declarations met during a parse add rules for their scope. Here the declarations are drawn, and the scope is containment. Its parts:
    - A notation's grammar may leave rules *open*: used, but not defined in code.
    - A region defines a rule wholly (a legend, read by a generic rule-defining notation; its result is a parser, not data), or exports definitions from its `Named` parts.
    - Exports are the union of a region's `Named` things: a dictionary from each label to the things it names (a list: in the legend `Board` names two rects, and in MOVES - KING `RU` names two moves, one per king colour). Each thing is its parse result, which keeps a link back to the shape(s) it was parsed from and knows which rule parsed it; by default the result is just the shapes. So after the initial board is parsed, its dictionary says that `BLACK KING AREA` names the red rect and `WHITE KING AREA` the green one, both parsed as `Zone`. No export lists, until this causes problems. Labels recur across regions (`RU` is bound in both MOVES - KING and MOVES - KING_JUMP), and the drawing already disambiguates them by qualifying with the region: the combinations graph writes `KING[RU]` and `KING_JUMP[RU]`. So a region can play two roles at once: the initial board is an instance (pieces at coordinates) and a definition (its named, styled rects define `Zone`). The roles overlap in space but are disjoint in syntax, by the notation's design; the engine doesn't check this.
    - A drawn definition is named exemplars plus a resemblance criterion, which the defining notation's code chooses: shape for the legend (`similarShapes`), border style for the zones (`similarStyles`). The zones' name colour matching their border is a cue for the eye; the parse doesn't need it (names pair closest-first, Decision 7).
    - **Use** (confirmed 2026-12-08): a grammar asks for a drawn definition explicitly, e.g. `≈Zone`: a Zone by its static syntax that resembles one of the things in scope that were parsed as `Zone`, giving its label. A plain `Zone` doesn't consult exports, and a resemblance lookup only considers things its rule parsed, so the move regions' named arrows and the combinations region's named states are never candidates for `≈Zone`. The grammar already splits things this way in code (find a candidate by syntax, then `identifyPiece:` / `identifyZone:`).
    - Definitions are scoped by containment: visible in the defining region's enclosing box, the nearest winning. Two games on one sheet, one box each, then each find their own legend (fire 8).
    - Definitions are parsed on demand: the first use of an open rule parses the region that defines it, once. There is no order anywhere. The diagram's meaning is the fixed point of definitions depending on parses depending on definitions, and parsing on demand computes it whenever there is no loop.
  - **Concessions** for practice: a loop is a reported error, not solved as a fixed point (this keeps out TeX-style mid-file grammar changes, where order creeps back); two definitions of one rule in one scope are an error, reported only when something looks the rule up (merging them, so several regions extend one open rule, waits for an example); the only rule-defining notations are `Legend` and `Named` exports; an open rule nothing defines is a reported error naming it (which also catches typos). Drawing arbitrary grammar rules (a notation's own grammar sketch, drawn in the diagram) is the long-term telos, out of scope for now.
  - **Open**:
    - Whether a legend's title names the rule it defines (`BOARD (:BoardPiece)`, read as "this region is BoardPiece", as `INITIAL (:BoardState)` reads "this region is a BoardState"). That would add a third case to Decision 5's lookup (rule, notation, and now open rule: defined by the region) and retire `BoardLegend` as a concept. The alternative is that the grammar writes `BoardPiece = ≈Shape` against the legend's `Named(Shape)` exports.
    - A region that uses its own exports (the combinations region's states) would loop under on-demand parsing; today it collects first and resolves afterwards, a link step inside one region.
    - Zone candidates are still found by a stroke-width hack (`ZoneSel`).
    - Results kept per parse and per scope, rather than on BoardGameNotation's vtable, would remove Decision 10's exception (fire 8).
  - **Done** (2026-12-08): BoardGameNotation has no `orderRegions:` override and no `_legend`/`_state`. Its sketch: `BoardPiece = ≈Shape` (new), `ZonePat = ≈Zone(BoardPiece)` (was `Zone(BoardPiece)`); `BoardLegend = Named(Shape)+` and `BoardState = BoardPiece* Named(Zone)` unchanged. Results are unchanged; the snapshots of the checkers regions list them in reading order now (BOARD and INITIAL no longer first), and `exportJSForApp`'s output is identical. How it works (ARCHITECTURE.md §5, §6):
    - **Regions on demand.** DefaultMetaNotation makes each region a record before parsing any, then parses them in reading order, each once; a region another needs is parsed then. Errors are printed in reading order once all have parsed.
    - **Dictionaries.** `Named:` records each labelled thing with the rule that matched it on the region cursor, so backtracking forgets it; each region's record keeps them (`namedThings`, and `named`: label to things).
    - **`≈X`** (`Resembling:`) finds the nearest region around the focus that named Xs, by drawing containment (decided 2026-12-08, over a parse context passed on by `lend:`; the same lookup as Decision 11's), parsing regions on the way. Resemblance is chosen per kind of thing (decided 2026-12-08, over per defining region): `<X>Like` beside `<X>Sel`, `ShapeLike` = `similarShapes`, `ZoneLike` = `similarStyles`.
    - **No declarations; loops worked around** (decided 2026-12-08). A lookup can't know which regions name Xs before parsing them, so it steps past regions still being parsed and keeps going until one does. The two concessions are checked once all regions have parsed: two regions in one scope naming Xs, and a region stepped past that names Xs (a loop), are reported. A loop in which the naming region itself fails shows as each region "needing things named as X" that no region names, the naming region included.
    - Error wording (fire 24) changed to "it needs things named as Shape (for ≈Shape), and no region around it names any".
    - **Still open**: the first three items above (titles naming rules; a region using its own exports; `ZoneSel`). The fourth is done: results live per parse (Decision 10's exception is gone). Things named inside a lent sub-parse (a box's interior) aren't recorded yet; nothing needs them. Merging several regions' definitions of one kind, open rules defined only by regions (a `doesNotUnderstand:`-style lookup), and drawn grammar rules wait for an example.
  - **Related**: fire 25 may be the same design. A rule invocation in OmniMeta is a send to the grammar's vtable, so an open rule is a `doesNotUnderstand:` that searches the enclosing regions for a definition before failing: lookup scoped by containment, which regions can extend. Keep this to rule lookup inside grammars, so plain `send` on raw DOM elements is untouched (hard requirement 1).
- **Decision**: JOEL: direction agreed (2026-12-07); first implementation decided step by step (2026-12-08, above).

### 3. Hard requirement 2 has no convention, so caches and meaning are mixed (**done**)
- **Decided** (PRINCIPLES.md Decision 6): the canonical form is the document. Connector ends and directions (`data-origin-pt` etc., `data-end-pts`) and `data-string` are not caches: normalisation channels every editor's quirks into them, and for PowerPoint arrows (one filled outline) they are the only record of where the ends are. Code that changes geometry must keep them consistent (fire 6). A cache is anything recomputable from the canonical form alone, and lives in JS. Auto ids stay as they are: consistent within a document and determined by it, so they may serve as names; tests compare them up to renaming. Saving a running diagram is deferred (fire 23).
- **Done**: a decision only; no code changed. The normalisation snapshots already record the canonical form, so their format stands.
- **Left for other fires**: the classic caches (`data-connects`/`-connectors`/`origin`/`target`, the magenta labelling lines) went with the classic layer (phase 5); stale ends after `vupd` or the drag handles, and `exposeGeometryControls` rewrapping elements in a `<g>` (its own comment warns "will break lots of stuff"), belong to arrow and geometry editing (fire 6).
- **What it was**: derivable caches and meaning sat in the DOM unmarked; `vupd` and the drag handles moved geometry without updating `data-*-pt`; animation state lived only in JS. The harness had to choose what to snapshot.

### 23. Saving a running diagram
- **What**: runtime state of self-raising apps lives only in JS. AnimationNotation's position and its animated styles (held by the browser's animations, never written to attributes) are lost on reload, which starts from the drawn initial state; a checkers game played inside the diagram would be too. Hard requirement 2 asks for such state to be written to the document at commit points. Decision 3 calls the document after `init()` a run, not something to save, and anything a code box sets up only in JS would be lost from a saved run.
- **Question**: when saving a running diagram becomes a use case: what are the commit points, how is each app's state written into the document, and does a saved run resume on opening?
- **Decision**: JOEL, later (feature work, after the fires). Until then it is a known gap in hard requirement 2 (AGENTS.md).

### 25. Meaning that depends on the enclosing notation region: a second dimension of dispatch
- **What**: decided 2026-11-30, while settling what is left of fire 1: what a connector connects depends on the notation (style matching, excluded shapes, its own sense of proximity, e.g. looking left and right for labels but not above or below), so there is no context-free `connections`. `send(c, 'connections')` is answered by the notation in force where `c` is drawn: the innermost titled region `TITLE (:Name)` around it, else the page title's notation, else a background context that answers from geometry alone. So the meaning of a message can now depend on a hierarchy of nested notation regions, orthogonal to the vtable `_parent` chain. That is a second dimension of message dispatch.
- **For now**: implemented expediently, for `connections` only, papering over the general design.
- **Question**: how should region-contextual dispatch work in general? Which messages it applies to; how it combines with the `_parent` chain (which wins, and how a notation falls back to the enclosing region's notation and finally the background); whether `send` itself should know about it (hard requirement 1); and how it relates to fire 8's option B (a parse context passed on by `lend:`), which looks like the same idea seen from inside a parse. A design discussion shelved since an early conversation in Chat, before Claude Code.
- **Related**: fire 21's direction (2026-12-07) may be the same design seen from the parsing side: rules left open by a grammar and defined by regions of the diagram, looked up by containment (nearest region first), with an open rule acting as a `doesNotUnderstand:` that searches the enclosing regions.
- **Direction** (discussion begun 2026-12-10):
  - **Scope** (decided 2026-12-11): region-contextual lookup covers questions about what a drawn thing means (today `connections`; later perhaps "what does this label name?", "what is this shape?"), asked of the regions' results, and grammar rule lookup (`≈X` now, open rules later), asked of the regions' notations. One walk serves both: the regions around the element, nearest first, then the background. Each message opts in; geometry (`containsPt:`, `endpoints`, ...) stays context-free, as Decision 11's geometric fact underneath, and `send` on raw DOM elements is untouched (hard requirement 1). Rejected: meaning only, keeping rule lookup a separate mechanism; and every message, which would put regions into `send` itself. As found: the two existing lookups fall back differently (`connections` jumps from the innermost region straight to the background; `≈X` walks outward through every enclosing scope).
  - **Order** (decided 2026-12-11): each region is asked through its notation's whole `_parent` chain before the walk moves out, as NewtonScript searches the prototype chain before the container chain (cited from memory). So an enclosing region only fills gaps the inner notation doesn't cover anywhere in its chain, and what a base class defines (NotationGrammar's tolerances, `ShapeLike`) can't be changed by whatever box a region sits in; a local name beats a global one, as in Decision 5. The walk goes all the way out before the background, so `connections` stops skipping from the innermost region to the background. Rejected: the notation's own definitions, then enclosing regions, then inherited defaults (more expressive, but which definition wins would depend on where in the chain a method happens to be defined).
  - **Plain rule names** (decided 2026-12-11): by the order above, a rule a region's notation doesn't define anywhere in its chain would next be looked up in the enclosing regions' notations (so a BoxGraph region inside a checkers page could use BoardGameNotation's `Zone`); today it is an unknown rule. This is fire 21's open rule, a `doesNotUnderstand:` that searches outward. Recorded as the intended meaning, built when a diagram needs it, along with what it leaves open (whether a drawn definition beats an enclosing notation's coded rule). Rejected for now: building it with no diagram to try it on.
  - **Already settled** by the above: `send` doesn't know about regions (scope), and fire 8's option B, a parse context passed on by `lend:`, gave way to drawing containment in fire 21.
- **Decision**: JOEL, a design discussion first; later.

### 26. A spatial query doesn't say what it is looking for
- **What**: arrows may share origin and target points. When an arrow's end lies on another arrow, sometimes that means "this arrow points at that arrow", and sometimes only non-arrow shapes are of interest and the other arrow just happens to share the point. Decision 11's background context counts connectors as drawn things, so it can't tell the two apart. What it does today (checked 2026-12-03): two arrows fanning out from one point on a box's outline each answer the box, because the box's outline shape sits one level deeper in the containment tree than the arrows beside it; two arrows starting at one point in empty space answer each other. So the common case comes out right, but as a side effect of how the containment tree nests, not by any stated intent.
- **Question**: how does a spatial query state its intent? Options include: the background stops counting connectors (or counts them only when nothing else is there); the caller says which kinds of thing it is looking for (a `connectionsAmong:`-style parameter); or intent is always the notation's job, and the background stays a rough default. Related to fire 25: both are about where the meaning of a query comes from.
- **Decision**: JOEL, later.

### 4. Two labelling semantics: Labeller vs `Named:` (**done**)
- **Decided** (PRINCIPLES.md Decision 7, 2026-11-19): closest first, among only the things the naming rule matches (option B; the alternative, every drawn shape competing, was rejected because which shapes need names is authorial intent stated in the grammar). Rules hand out the labels still free when they run, in grammar order; unnamed is `null`. Region titles follow the same rule. Multi-line labels were already a per-notation choice (`LabelSel`), so nothing to do there. The classic `Labeller` is left as it is until the classic layer goes.
- **What it was**:
  - Classic `Labeller` matches labels globally: closest pair first, arrows labelled at their origin, single-line texts only.
  - OmniMeta `Named:` matches in document order, first come first served, using the whole connector and any text.
  - Retiring the classic layer silently changes which label names which thing.
  - `BoxGraphOM Label` still uses the classic constant `ALL_LABELS` (`.is-paragraph`), so OmniMeta BoxGraph names are never found **[confirmed]**: every box and arrow in boxGraph-example comes out unnamed.
  - Separately, asking BoxGraphOM which boxes an arrow connects crashes **[confirmed]**: the graph object passes the *named wrapper* to `epsilonFor:`, which expects a raw element. It works in notations whose vertices aren't `Named:` (checkers' combos graph, the animation sequences).
  - Behind the `ALL_LABELS` bug is a second crash of the same kind **[confirmed]** (found during fire 2, 2026-11-18): with `Label` fixed, both BoxGraphOM regions of notational-dispatch fail with "TypeError: thing.matches is not a function". `isName:for:` expects a raw element, but BoxGraphOM's `Box`/`Arrow` return `GraphNode`/`GraphEdge` wrappers that only forward messages, against the "return raw elements" convention. With both patched in the page, bg2 reads as drawn (boxes A–D, arrows foo, bar, baz); in bg1 the arrow is foo and the boxes are unnamed. Unnamed things come out as `undefined`, though `Named:`'s comment promises `null`.
- **Done**: `Named:` and region titles pair closest first (ARCHITECTURE.md §5). The BoxGraphOM bugs are fixed as proposed: its `Label` override is gone, `Box`/`Arrow` return the drawn elements (`GraphNode`/`GraphEdge` deleted), the graph code looks through `NamedThing` (`domOf`), unnamed is `null`. boxGraph-example and notational-dispatch's bg2 read as drawn (boxes A–D; arrows foo, bar, baz, each connecting the right boxes); bg1's arrow is foo and its boxes are unnamed, as drawn. anim-test's sequence box is now named by its title "Operation 1", just above it, rather than by the green "disc" label below it that names the circle (that label is only referenced by the naming arrow, not claimed, so it came first in the file). No region title changed.

### 5. Which files are sources and which are derived? (**done**)
- **Decided** (PRINCIPLES.md Decision 8, 2026-11-20): raw editor exports are the sources, and so are the apps' hand-made skins (`CheckersApp/checkers.svg`, `CarsApp/cars-spin.svg`), which keep their hand-added ids and stay iframe sources. The `-normalized.svg` files and CheckersApp's rules are derived: a harness command regenerates them, and the suite fails if a committed one has drifted. CheckersApp loads its rules from a generated file via `<script src>`, one per checkers diagram (Turkish active), replacing the three pasted blocks. These are Joel's own modified copies of Tomas's diagrams, so no consent is needed. Considered and rejected: deleting the normalised files (they are the only fixtures for opening an already normalised document); putting the legend's piece shapes in the data file, which would have removed the checkers copy and its iframe (the skin is kept as a swappable source).
- **Done**:
  - `cd tests && npm run regenerate` rewrites the derived files listed in `tests/derived.js`, and `specs/generated.spec.js` fails when a committed one has drifted. The normalised files came out byte-identical to what was committed.
  - `CheckersApp/rules-checkers.js` and `rules-checkers-turkish.js` hold what `exportJSForApp` returns for each diagram; `index.html` loads the Turkish one with one `<script src>` line, and the three pasted blocks are gone. Today's export has the same rules as the pasted blocks, in reading order (fire 2) and with shifted auto-id state names; the app looks rules up by label, so play is unchanged.
  - `specs/apps.spec.js` opens CheckersApp over `file://`: no errors, 24 pieces drawn, and a piece offers moves.
- **Left for later**: the app still makes up its own starting pieces and board layout (`defaultPieces()`, ordinary diagonal checkers even for the Turkish rules) rather than exporting the diagram's INITIAL region. New work, not part of this fire.
- **What it was**:
  - `*-normalized.svg` were committed outputs of `init()`, regenerated by hand (fire 2 step 5 copied the black-background bug into them that way).
  - `CheckersApp/checkers.svg` is a script-free copy with six ids added by hand (the piece and square shapes); `CarsApp/cars-spin.svg` is `cars.svg` with ids added, car parts grouped and reformatted.
  - `exportJSForApp` output was pasted by hand into `CheckersApp/index.html`, which held three rule blocks, two commented out; the active Turkish one names its states by auto id (`c186`), so it went stale whenever the diagram changed.
  - `testCheckers` hardcoded auto ids; the harness already ports it with ids compared by order of appearance (done before this fire).
  - The normalised files are faithful: raw and `-normalized` give identical results, exported app code included **[confirmed]**.

### 6. Arrows: reading and editing still assume raw Mathcha structure (**done**: reading)
- **What**:
  - After normalisation, classic `path originPt`/`targetPt`/`isArrowhead`/ `isDirected` re-parse Mathcha's classes, which normalisation has removed. So `isDirected` is always false.
  - `vupd`, used by solid-physics-test-2 to move vector arrows, also needs the raw classes, so it is broken.
  - Canonical `connector-wrapper` is read-only: nothing can move its endpoints. Affinity and PowerPoint arrows have no setter at all.
  - The commented-out MathchaVocab protocol (`isArrowhead:`, `isConnector:`, `arrowGrammar`) and the `EditorVocab` comment describe a design (the vocabulary owns editor quirks) that the code doesn't follow.
- **Constraint** (Decision 6): connector ends and directions are canonical form, so any arrow editing must update them along with the drawn geometry.
- **Prediction**:
  - Reading uses `connector-wrapper` data only.
  - Arrow editing is new work, deferred until after cleanup; solid-physics-test-2 goes on the known-broken list until then.
  - The commented protocol is deleted.
- **Decided** (2026-11-23; PRINCIPLES.md Decision 4): reading only; arrow editing is feature work after the fires. Every connector answers `isDirected`, `endpoints` (contract: if `c isDirected`, `c endpoints` is reliably `[c originPt, c targetPt]`; otherwise the order is arbitrary), `outTangents` (unit, pointing out of the connector, same order as `endpoints`), and `originPt`/`targetPt`, which refuse unless it is directed. `ends`, `endOuts` and `isSymmetric` are retired: one word per idea. The `is-symmetric` class and `data-end-pts`/`data-end-outs` attributes in the document are unchanged.
- **Done**: connectors read only their canonical attributes. The classic shaft messages (`originPt`, `targetPt`, `isDirected`, `isArrowhead`) answer from the connector and its `.connector-head` marking, so `isDirected` is right again. The board-game move rule checks `isDirected` before reading a move's direction. The commented-out MathchaVocab protocol is deleted and the `EditorVocab` comment corrected. solid-physics-test-2's top code box now runs; dragging a shape still fails, because `vupd` edits raw Mathcha structure (marked broken in the code).
- **Left for later**: arrow editing on the canonical form (moving an endpoint must update the drawn shaft and heads and the recorded endpoints together), which revives `vupd`, the physics demo's dragging and the drag handles; and whether connectors answer `connections` (fire 1).

### 7. HTML apps break hard requirement 5 (**done**)
- **What it was**: `CheckersApp`/`CarsApp` read `iframe.contentDocument`, which Firefox's default `file://` policy blocks (each local file is its own origin). The harness couldn't tell: Playwright's Firefox sets `security.fileuri.strict_origin_policy` to false, so both apps load there over `file://`.
- **Decided** (PRINCIPLES.md Decision 9, 2026-11-25): the apps are an accepted exception. Joel runs them from a local web server. They are a stopgap, interpreters for a diagram's output; a checkers app should eventually be a self-raising diagram. What requirement 5 protects is that the SVGs run their notation code without a server, and that is unaffected.
- **Done**: the exception is recorded in AGENTS.md (requirement 5), PRINCIPLES.md, ARCHITECTURE.md and the apps' code comments. No code changed.

### 9. Legacy demos: which ideas are still alive? (**done**)
One quick call per file. **Decided** by Joel, 2026-11-26:

| File | Decision |
|---|---|
| `boxGraph-bootstrap.svg/.js` (older copy of the engine; overwrites `vtables`) | moved to `old-approaches/v3/` |
| `svgEdit.svg/.js` (superseded by `exposeGeometryControls`) | moved to `old-approaches/v3/` |
| `solid-physics-test.svg` (v1; v2 supersedes it) | moved to `old-approaches/v3/` |
| `id-vanilla.svg` + commented-out ID object model (then at the end of main-engine, now of `dispatch.jstalk.js`) | keep both: a live idea, to be made to work once the cleanup is over and feature work starts; broken until then |
| `music.svg` | keep: Tomas's sketch of a music-staff notation, not a working demo but a muse to code against for its unusual notation. Its scripts stay; fire 13 points it at `main-engine.js` instead of the missing `general-containment.js` |
| `tmp.svg` | deleted ("tmp" means deletable) |
| `hole-carving-test.svg`, `labelGraph-example.svg` | keep, fix scripts (fire 13); already in the harness |
| `empty-console.svg` | keep: Joel's console sandbox, which loads every script so he can experiment. Not a diagram, not meant to parse. Fire 13 drops the `probe.js` tag |
| notes-only SVGs (`solid-physics-test-2-theory`, `rect-controls-wiring-diagram`, Camille `Extra ideas`) | keep as is |

- **Done**: the three archived demos sit in `old-approaches/v3/` (the general-containment generation, after v1 and v2); their relative script paths no longer resolve, which is fine for an archive. They and `tmp.svg` left the harness. Script fixes for the kept files are left to fire 13, so they happen in one sweep.

### 10. The principles diagrams show retired encodings
- **What**: `principles/1–6` show `composite-shape`, `arrow-line`, `is-paragraph`, `data-connects`, `data-origin`. Readers learn the wrong forms. AGENTS.md now warns about this.
- **Prediction**: you redraw the XML snippets in canonical forms; agents can't easily re-export from Mathcha.
- **Confidence**: medium.
- **Decision**: JOEL. These are your documents.

### 11. README.md is stale (**done**)
- **Done** (2026-11-27): replaced with a short public README: the idea (Joel's own essay sections, brought up to date), requirements, a table of demos that work with what to type in the console, how a diagram names its notation, magic red boxes, console messaging, `./prepare` for your own diagram, and links to PRINCIPLES/ARCHITECTURE. Dropped: the classic examples (`doAll()`, labelGraph, bitsTable, the blue meta-box) and their screenshots, all describing deleted code; the screenshots stay in `screenshots/`.
- **What it was**: it described `general-containment.js` and `sweettalk-js-transpiler.js`.

### 8. Notations keep global, mutable state (**deferred**: Decision 10; BoardGameNotation's part **done** by fire 21)
- **What it was**: `BoardGameNotation` installs `boardPieces`/`boardZones` closures on the *shared* vtable during a parse, which breaks OmniMeta's stateless-grammar rule; and the pipeline keeps global state.
- **Checked** (2026-11-25): with one parse per load, the shared-vtable closures give correct results. A refresh reloads every script, so the vtable starts clean; within a load the legend is written once, before anything reads it, and nothing reads it after the parse (`exportJSForApp` included). The pipeline globals turned out smaller than listed: `idSetterGraph`, `codeExec` and `metaNotation` no longer exist; `semantics` (and `magicRed`) are console handles, by Decision 5; `everything` went with the classic layer (phase 5); `tool` turned out to belong to the geometry drag handles, so it stays with them (fire 6).
- **Decided** (PRINCIPLES.md Decision 10, 2026-11-25): each load parses once and notations may rely on it, so this isn't burning. Nothing changed in code.
- **Since fire 21** (2026-12-08): BoardGameNotation keeps no state; the legend and zones live in the parse's region records (option B's aim, reached by drawing containment rather than a context passed on by `lend:`). Those records are cached by drawn element, so the latest parse of a region wins and two parses of one diagram must not overlap; that and `nextId` below are what is left.
- **Reopen when** parsing more than once in a load becomes a use case (a self-raising diagram re-parsing itself as it is edited, two board games in one diagram, re-parsing a region from the console). Then:
  - The legend and zones move off the shared vtable (since fire 24 each parse clears them first, so parses one after another are fine; only overlapping ones clash). Options drafted: (A) a private child vtable per parse, which the rules and lends already pick up through `self.vtable`, so only BoardGameNotation and DefaultMetaNotation's `fromRegion:` change; (B) a parse context that `lend:` passes on, as the comment in OmniMeta plans (more general, changes OmniMeta's core). Leaning A, moving to B when a second need appears.
  - `nextId` restarts at 1 when an already normalised file opens, and classic `domNode id` doesn't skip ids already taken (MagicRedSetup's `applyNames` does). That only matters once something gives elements new auto ids after load.

---

## Smouldering: agent can do it once you approve

### 12. Mathcha arrows with zero or two heads crash normalisation (**done**)
- **What**: found by the smoke test, and it's on the OmniMeta side we're keeping. MathchaVocab's `init` asks `MathchaArrow` for each connector's outward `tangents`. That rule demands exactly one arrowhead, while the `endpoints` rule next to it already handles zero and two. A plain line or a double-headed arrow therefore makes `match` return null, and `init()` throws `match(...) is null` **[confirmed]**: magic-red-id-test and containment-stress-test (a double-headed arrow), solid-physics-test-2 (a headless red probe line).
- **Why it's high in this section**: any Mathcha diagram with a plain line or a double arrow can't be normalised at all. That hides fire 1's own crash, and it keeps those demos out of the harness.
- **Also found**: MathchaVocab never marks a Mathcha arrowhead `.connector-head` (a TODO), so after normalisation a one-headed Mathcha arrow can't be told from a plain line. Affinity and PowerPoint only recognise one-headed arrows; their plain lines aren't connectors at all (out of scope for now).
- **Decided** (PRINCIPLES.md Decision 4): one-headed arrows keep origin/target unchanged. Connectors with no heads or two get a separate symmetric form, `g.connector-wrapper.is-symmetric` with `data-end-pts` and `data-end-outs`, whose written order is meaningless. Asking a symmetric connector for origin/target fails: a grammar rule that needs a directed arrow doesn't match it, and code outside a parse gets a clear error. Mathcha heads get marked `.connector-head`. The rejected alternative was "origin = first point in the path", a direction invented from hidden file order.
- **Done**: implemented as decided. The three demos now get past normalisation and stop at fire 1; magic-red-id-test is in the normalisation snapshots (3 headless probe lines and a double-headed arrow come out symmetric).

### 13. Broken or inconsistent script lists (**done**)
- **What it was**: `labelGraph-example`, `id-vanilla` and `hole-carving-test` didn't load `omnimeta.js`, so `init()` threw `didn't understand: init`; `music` loaded the missing `general-containment.js`; `empty-console` loaded the deleted `probe.js`; `containment-stress-test` loaded a shortened list without the SweetTalk scripts. `prepare` inserted the standard block but not the HTML wrapper issues.txt asks for, always wrote `./` paths, and inserted a second block if run twice.
- **Done** (approved 2026-11-26): `prepare` now adds the wrapper (unless present), works out `./` or `../` from the file's folder, and can be re-run: it replaces engine scripts already there (and the retired `general-containment.js`, `probe.js`) and keeps a diagram's own scripts after the block. It was run on the six files above, which now all carry the standard block and the wrapper. `init()` runs on all of them.
- **What they do now** (not fixed here):
  - `labelGraph-example`, `id-vanilla`: nothing parses them; TextGraph (deleted in phase 5) and the ID object model (commented out) have no OmniMeta version.
  - `hole-carving-test`: its SweetTalk code box has no `//!` line, so it runs as plain JS and fails on `:=` (Decision 3). It also calls classic `instantiateAll`, and parses `document.documentElement`, which the wrapper turns into the `<html>` element rather than the `<svg>` (untested: the box fails before that). It needs redrawing in Mathcha with a directive line and an OmniMeta notation (the classic BoxGraph/TextGraph it calls were deleted in phase 5).
  - `music`: its red box holds `#button` plus code, so MagicRedNotation reports a bad ID box. It's a sketch; left as is.
  - `containment-stress-test`: unchanged apart from the script list.

### 14. Hard requirement 1 gap: elements without a vtable crash (**done**)
- **What**: `send` on `<svg>`, `<defs>`, etc. throws a TypeError, not `doesNotUnderstand:` (§2). The smoke test doesn't exercise this, so it's still **[inferred]** (from code, high).
- **Prediction**: elements with no `byTag` entry fall back to `vtables.domNode`.
- **Confidence**: high.
- **Note**: this touches a hard requirement, so it gets a plan first.
- **Done**: an element whose tag has no vtable of its own falls back to `vtables.domNode`, so `send($0, 'id')` answers on `<svg>` or `<defs>`; any other receiver with no vtable (a text node, `null`) gets the empty `vtables.none`. An unknown message always ends in "didn't understand", never a TypeError. Tested in `specs/engine.spec.js`; the gap notes in AGENTS.md and ARCHITECTURE.md §2 are gone.

### 15. Dead or broken code (**done**)

| Item | Prediction | Conf. |
|---|---|---|
| `BoxGraphOM Box` "TEMP black only" | Decision 7 makes this a real grammar statement: only black rects are boxes, so only they compete for names. Keep or widen it when BoxGraphOM is next used. **Done**: the comment now says so | medium |
| `VertexGrammar` (unused) | keep: issues.txt plans rect recognition with it. **Kept** | medium |
| `TextGraph asJS`, `BoxGraph asJSOG` (classic; `ActiveButton` deleted in fire 2) | port or drop with the retirement. **Done** in phase 5: `asJSOG` ported to BoxGraphOM, `asJS` dropped | medium |
| untracked, gitignored `svgEdit-old.js`, `geometry.js` | local only; you may delete. **Left** to Joel | high |
| `CarsNotation` finds no cars on cars.svg: each car's wheels are a circle *and* an ellipse (drawn slightly unequal), but the rule wants two circles. Roads now measure distance along the curve (not its bounding box), so they claim the markers along them, but where the two routes run within 2px the first road also claims the other road's markers **[confirmed]** | it's unfinished ("try cars"); ask Tomas before touching it. **Left** for Tomas | medium |
| `g encloses:` uses `firstChild`, which can be a whitespace text node with no vtable; `init()` on tmp.svg threw `resolverParent is undefined` **[confirmed]**; tmp.svg was deleted in fire 9, so the fix needs a fresh test (a shape whose `<g>` starts with whitespace) | use `firstElementChild`. **Done**, with a test in `specs/engine.spec.js` | high |
| The Mathcha and Affinity importers delete "useless empty `<g>`s", including the `<g id="nil">` placeholder `init()` has just created; PowerPoint keeps it **[confirmed]**. Also found: reopening a normalised file added a second `nil` | create the placeholder after the importer runs, or exempt it. **Done**: created after the importer, and only if missing (tested in `specs/engine.spec.js`) | high |
| `learnEditor` falls back to MathchaVocab for unknown documents, so `init()` on a page with no drawing (empty-console, a console sandbox not meant to parse) throws **[confirmed]** | fail with a clear message, or do nothing, when no editor is recognised. **Done**: `init()` logs a note and leaves the page alone | high |

### 16. Misleading comments (**done**)
- `EditorVocab`: "in every notation's `_parent` chain". It isn't in any. (**fixed** in fire 6)
- `utils.js`: "CCW" means shoelace-positive, which is clockwise on screen. "Mathcha polygons may need reversing" is wrong (§9). (**fixed**: comments say "clockwise on screen", and the helper is renamed `convex_poly_verts_screen_cw`)
- `clip_poly_by_half_plane`: "HACK" on a sign flip that is actually correct. (**fixed**: the comment now gives the derivation)
- MathchaVocab comment: "must SET … `.is-paragraph`". (**fixed** in fire 6)
- `init()` comment: the typo `data-target=pt`. (**fixed**)

**Prediction**: correct them all. **Confidence**: high.

### 17. `legible()` convention not followed in old code (**done**)
- **What it was**: `drawLLL:to:`, `createControls`, `line vertexAt:put:` and others wrote raw numbers to attributes.
- **Done** (after phase 5, which deleted `drawLLL:to:`): every number main-engine and the notation files write to an attribute goes through `legible()`: points lists (new helper `legiblePts` in utils.js), line ends, rect corners and sizes, circle radius, ellipse centres, the drag handles, AnimationNotation's `transform-origin`. Also fixed: dragging a path's control points rewrote its `d` with three significant digits (`showpts`, now deleted), so 1234.5 became `1.23e+3`. Normalised output is unchanged (the derived files came out identical).
- **Left**: `premultiplyTransform:` (Affinity import) writes its matrix through the DOM API, not as a string, so the browser serialises it at full precision; it isn't an attribute write in our code, so it's left as is.

### 18. issues.txt mixes settled history with live issues
- **What**: for example, the "annotations on the `<g>` or the shape?" question, which canonical forms have since answered.
- **Prediction**: leave it; it's your log. At most you mark entries as settled.
- **Decision**: JOEL, whenever.

### 19. A Mathcha polygon is never normalised (**done**)
- **What it was**: in magic-red-id-test and containment-stress-test, the big pentagon stayed as Mathcha drew it (`g.shape > polygon.real`), not in Closed Canonical Form, so containment never saw it. The `#p1` ID box inside it therefore had no container and was reported as an error.
- **Done**: Mathcha's polygon tool writes `g.shape` where its other closed shapes write `g.composite-shape`; MathchaVocab now normalises both. In both demos `#p1` names the pentagon, which now contains the shapes and text drawn wholly inside it (r3 with its circles, the "bbbb" text); r1 and r4 cross its edges and stay outside. No other fixture uses the polygon tool apart from notes and principles diagrams, which load no scripts.
- **Limit** (unchanged): containment tests a polygon by its vertices, which is only right for convex shapes (marked SMELL in main-engine). A concave Mathcha polygon would be misjudged.

### 22. PowerPoint clip rectangles become black boxes (checkers background turns black) (**done**)
- **What** **[confirmed]**: after `init()`, the checkers diagrams (raw and `-normalized`) show a black page, readable only where shapes are drawn. PowerPoint exports a clip rectangle inside `<defs><clipPath>`, which is never drawn. `PowerpointVocab init` wraps every `rect` as a boundary shape without skipping `<defs>`, `seedElements` then picks it up, and containment moves it out of the clip path into the page, just inside the white page rect (`#r2`). That stray box is `#r1`; it has no fill, so SVG's default black covers the page.
- **History**: `init` used to delete `<defs>`; commit `6c19db2` ("Turkish Checkers, try cars") commented that out, almost certainly because `cars.svg` keeps its background picture (a `<pattern>`) in `<defs>`. Raw checkers has been black after `init()` since then. The committed `-normalized` files predated it until fire 2 step 5 regenerated them, which copied the bug in.
- **Prediction**: anything inside `<defs>` is a resource, never a drawn shape: the vocabularies' `init` and `seedElements` skip it, `<defs>` stays (cars needs it), and the checkers `-normalized` files are regenerated. Filling `#r1` white would only hide a box that shouldn't exist. Only the PowerPoint files have such resources today.
- **Confidence**: high.
- **Decision**: *agent*, once approved.
- **Done**: the bug was in `all()` (utils.js), which now leaves out everything inside `<defs>`; nearly every use already meant drawn elements. So every vocabulary's `init` and `seedElements` skip resources, the clip rect stays in its clip path, and `<defs>` stays (cars keeps its background; PowerpointVocab reaches it with `querySelector`). Both checkers `-normalized` files are regenerated.

### 24. A legend that fails to parse gives an unhelpful error (**done**)
- **What it was**: if a board-game diagram's `BoardLegend` region failed to parse, it was skipped, and the move rules then failed with "doesn't understand `boardPieces`" (likewise `BoardState` and `boardZones`) instead of saying the legend or board state was the problem.
- **Done**: each region that needs the legend (or board state) and finds it missing is reported as "failed while parsing: it needs the board legend, a (:BoardLegend) region, which is missing or failed to parse" (since fire 21: "it needs things named as Shape (for ≈Shape), and no region around it names any"), and skipped; regions that don't need it (COMBINATIONS) still parse. Also found: a re-parse in the same page (the harness's in-page tests, a console `fromRegion:`) used to see the legend left by the parse on load. BoardGameNotation now clears its legend and board state at the start of each parse. Tested in `specs/meta-notation.spec.js` (no legend; no board state).

---

## Order of work
Each step is one small commit (or a few) on its own branch. You read the summary and try the result before the next step. The harness comes before any deletion or refactor.

**Phase 1: regression harness (no engine changes)**
0. *Your approval needed.* Node + Playwright as a **dev-only** dependency in `tests/`. Runtime stays dependency-free, so requirement 5 is unaffected. Caveats:
   - Playwright drives its own patched Firefox build, not your Firefox, so your hand testing stays the ground truth.
   - Installing it needs network access (`npm`, Playwright's browser download), which the sandbox may block.
1. **Smoke test** every SVG over `file://` (**done**). Record script-load errors, whether `init()` throws, and console errors. This turns every [inferred] item here into confirmed or refuted. Broken fixtures are recorded as *known-failing*, so fixing one shows up as a visible change.
2. **Semantic tests for the working OmniMeta notations** (**done**; `specs/notations.spec.js`):
   - `checkers.svg`: the `testCheckers` assertions, plus a snapshot of `exportJSForApp`.
   - `checkers-turkish.svg`, and both `-normalized` files.
   - `cars.svg`: `CarsNotation` output.
   - Camille's `Example — animating a stack.svg` and `anim-test.svg`: the controller tables, plus a simulated click sequence checking element styles.
   - `boxGraph-example.svg`: BoxGraphOM. This should expose the fire 4 names bug.

   Results are serialised with DOM references replaced by ids.
3. **Normalisation snapshots** (**done**; `specs/normalisation.spec.js`): the serialised DOM after `init()`, one fixture per editor (Mathcha, Affinity, PowerPoint). What it records is the canonical form, which is document, not cache (fire 3); auto-ids are blanked, attributes sorted and long decimals rounded, so diffs stay about meaning.
4. **Generated-file check** (**done**; `specs/generated.spec.js`): every `.jstalk.js` is listed in `compile-jstalk`, and its committed `.js` matches the transpiler's output.
5. One command (**done**): `cd tests && npm test`, documented in AGENTS.md "Testing".

**Phase 2: your decisions, hottest first.** Fires 1–5, then 6–8 (8 deferred by Decision 10), one per sitting. For each, I'd draft two or three concrete options with consequences, so you only have to choose. Each choice is recorded under "Decisions" in PRINCIPLES.md.

**Phase 3: safe mechanical cleanup**, harness green after each step: fires 12 (done), 15 (done), 16 (done), 14 (done), 13 (done), 17 (done), 22 (done), 24 (done).

**Phase 4: port classic capabilities to OmniMeta**, following phase 2: magic-red boxes (1, done), dispatch and launch (2, done), labelling (4, done), arrows (6, reading done; editing is feature work). Each port adds harness tests for the Mathcha demos it revives.

**Phase 5: delete** (**done**, 2026-11-27). The classic layer is gone from main-engine, one commit per step:
- BoxGraph's `asJSOG` was first ported to BoxGraphOM (`send(semantics, 'asJSOG')`), and `GraphObject connectionsOf:` now reads an arrow's whole connector, so a directed arrow gives its origin first. TextGraph's `asJS` was dropped: there is no OmniMeta TextGraph (notational-dispatch's `(:TextGraph)` title is the reminder).
- Deleted: GraphNotation, Labeller (and its magenta label lines), LabelledGraph, BoxGraph, TextGraph; the shaft's classic `target`/`origin`/`connections` and the caches they wrote (`data-origin`, `-target`, `-connects`, `-connectors`); `connectors`, `atPoint:pickFrom:`, `pickFrom:`, `insideWhichShapes:`; the shaft-level `isDirected`/`originPt`/`targetPt` (ask the connector); the `.is-paragraph` id prefix; the `<g id="nil">` placeholder (so `nil` is an ordinary name; magic-red-errors' `#nil` box now names its rect); the global `everything`.
- Kept on purpose: `vupd`, `exposeGeometryControls`, `createControls` and `tool` (arrow and geometry editing, fire 6); the `e(...)` console helper; the commented-out ID object model (fire 9); `VertexGrammar`; geometry messages no code sends (the console may).
- Afterwards BoxGraphOM was renamed BoxGraph, in the code and in the titles of boxGraph-example and notational-dispatch (edited in the exported SVGs, single text runs). Fire entries above keep the old name, as it was then.

**Phase 6: agent-friendliness (low-hanging fruit)**:
- The test command in AGENTS.md.
- A uniform launch (fire 2, **done**): opening a demo runs it up to `semantics`, so "run this demo" is scriptable.
- Possibly a hook that runs `compile-jstalk` and the harness before a commit.
- Splitting `main-engine` by role (**done**, 2026-11-27; scope B, so the cut ran through omnimeta too). main-engine is now `dispatch` (sending; loaded first) and `dom-vtables` (what DOM elements understand); `init()` went to the new `normalize`, with the arrow recognisers, editor vocabularies and load listener from omnimeta. Behaviour is unchanged: the only snapshot changes are the script lists. Diagrams outside the repo that load `main-engine.js` need `./prepare` again. Re-preparing also gave the HTML wrapper to the last three scripted SVGs without it (magic-red-errors, magic-red-id-test, solid-physics-test-2).

## Checked and fine
- All five generated `.js` files match their `.jstalk.js` sources.
- Line endings are LF throughout.
- `old-approaches/` is untouched.
- The OmniMeta notations already use the canonical forms.
