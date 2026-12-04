# Self-Raising Diagrams

Draw a diagram in an ordinary vector editor, export it as SVG, and treat it as source code. The **Vector Vision Engine** (VVE) parses the drawing according to visual syntax rules (boxes, arrows, text, containment, colour) and then interprets it. A **self-raising diagram** goes one step further: opened in a browser, it bootstraps itself into a live, interactive app.

## The idea
A text file is a static medium. Source code is self-raising text: the static text raises itself into a dynamic run-time environment (usually unvisualised).

A vector graphics diagram is a static medium too. A self-raising diagram is a generalisation of source code: it raises itself into a dynamic run-time environment, this time with an obvious visualisation.

We take advantage of *existing* drawing tools to draw the diagrams, just as we take advantage of *existing* text editors to write code, even in our own custom syntaxes. This sidesteps the classic trap of having to build your own (crappy) drawing software just to get the precise notational semantics you want. Imagine if you always had to build your own text editor just to use your domain-specific syntax!

The shapes get drawn and placed in software *optimised* for drawing. Everything else is done by passes from diagram to diagram, or by interpreting the diagram at run time. *That* is the part that is actually interesting to us as notational engineers, *not* coding line-rubberbanding event handlers for the umpteenth time.

Diagrams in this repository come from [Mathcha](https://www.mathcha.io/editor), Affinity Designer and PowerPoint. Each editor has its own quirks for drawing the same thing; the engine absorbs them, rather than demanding a special editor.

### Between parsing and computer vision
Self-raising diagrams sit at a sweet spot between the ubiquitous tech of string parsing and the advanced field of computer vision. Parsing a *raster* image of pixels needs sophisticated CV (including AI). But if you draw a diagram in software, the software already knows everything relevant about your shapes, and if it exports a vector format, you can use that directly, with no CV or AI at all. What remains is the daunting, unexplored territory of *diagram parsing*, which this project is charting.

## Requirements
- A modern web browser. Firefox is what we test in.
- That's it. Diagrams run straight from disk over `file://`: no web server, build step, or install.

## Try it
Open one of these SVGs in Firefox. Opening a diagram parses it; the result is left in the console global `semantics`. Open the console (Ctrl+Shift+K) to explore.

| Diagram | Drawn in | What to do |
|---|---|---|
| `TomasNotations/checkers.svg` | PowerPoint | The rules of checkers, drawn: a legend, a board and move patterns. `send(semantics, 'exportJSForApp')` compiles them to JS. `checkers-turkish.svg` is a variant. |
| `CamilleNotations/Example — animating a stack.svg` | Affinity Designer | A drawn slideshow script. Run `send(semantics, 'start')`, then click through the animation. |
| `CamilleNotations/anim-test.svg` | Mathcha | The same animation notation, drawn in a different editor. |
| `boxGraph-example.svg` | Mathcha | Boxes and arrows as an object graph. `send(semantics, 'asJSOG')` returns linked JS objects. |
| `notational-dispatch.svg` | Mathcha | Several notations in one diagram, each box naming its own. |
| `magic-red-id-test.svg` | Mathcha | Red boxes give shapes names and run setup code (see below). |

`TomasNotations/CheckersApp/index.html` plays checkers from the compiled rules. Unlike the diagrams, it needs a local web server (Firefox won't let one local file read another inside an iframe), for example `python3 -m http.server` from the repository root, then browse to `http://localhost:8000/TomasNotations/CheckersApp/`. Or use Firefox's "Local Mode": Dev Tools > Settings > Local Mode, set a custom domain like `https://checkers.app` to point to the `TomasNotations/CheckersApp/` dir, and navigate to `https://checkers.app/index.html`.

## How a diagram says what it means
- **It names its notation.** A text with special syntax, like `(:BoardGameNotation)`, anywhere on the page, says which notation reads the whole diagram. A box titled `MOVES (:MoveSpec)` has its interior read by that rule or notation (`MoveSpec`) and the result gets filed as `semantics.MOVES`.
- **Decoration by default.** Anything not claimed by a notation is decoration.
- **Magic red boxes** are the escape hatch into JavaScript. A `#D0021B` red box whose text starts with `#` names the shape it sits in (or the shape indicated by its outgoing red line); any other red box is code, run once the diagram has loaded. ID boxes disappear once they have given out their names; code boxes stay on screen.

## Talking to the diagram
Every element, including raw DOM elements, understands Smalltalk-style messages sent from the console. Select a shape in the Inspector and type, for example:

```javascript
send($0, 'containsPt:', [10, 20])
```

Select an arrow (its outer `<g>`) and `send($0, 'connections')` answers what its two ends touch, as the notation it is drawn in sees it.

## Your own diagram
Export an SVG from your editor, then run

```bash
./prepare my-diagram.svg
```

This inserts the engine's `<script>` references and wraps the file so the Inspector highlights what you select. Add your notation's script after the inserted block, and draw a `(:YourNotation)` title on the page.

## Further reading
- [PRINCIPLES.md](PRINCIPLES.md): the ideas, and the design decisions taken so far.
- [ARCHITECTURE.md](ARCHITECTURE.md): how the engine is built.
- `principles/`: diagrams of the techniques the engine applies to a document. Their XML snippets show older encodings.
- `old-approaches/`: earlier versions of the engine, kept for history.

## Licence
Public domain ([Unlicense](LICENSE)).
