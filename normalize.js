// Normalisation: bringing a diagram up when it is opened. Works out which
// editor drew the page, rewrites that editor's XML into the canonical forms
// (boundary, connector and text wrappers; ARCHITECTURE.md §4), works out
// containment, applies the magic-red setup boxes, then parses the diagram into
// the console global `semantics`. Holds init(), the load listener that runs
// it, the arrow recognisers and the editor vocabularies (MathchaVocab,
// AffinityVocab, PowerpointVocab). Notations never see the vocabularies:
// everything after normalisation reads only the canonical form.
// Needs dispatch, utils, dom-vtables and omnimeta (whose grammars the arrow
// recognisers build on, and whose MagicRedNotation and parseDiagram init() calls).

// ── Editor vocabulary ────────────────────────────────────────────────────────
// EditorVocab stands for the vocabulary of the editor the SVG came from.
// learnEditor() points its _parent at the concrete vocab once the editor is
// known; initDocument() normalises the document through it. Notations don't
// see it: everything after normalisation reads only the canonical form.
vtables.EditorVocab = { _parent: null };   // set by init(): MathchaVocab | AffinityVocab | ...

// Work out which editor drew this page and point EditorVocab at its
// vocabulary. Answers false, leaving EditorVocab unset, when the page isn't a
// drawing from an editor we know (e.g. empty-console, a console sandbox).
function learnEditor() {
  let editor = svg_parent.dataset.exportedFrom;
  if (typeof editor === 'string') editor = editor.toLowerCase();
  else { // Heuristically guess
    if (document.querySelector('svg.role-diagram-draw-area')) editor = 'mathcha';
    else if (svg_parent.lookupNamespaceURI('serif') === 'http://www.serif.com/') editor = 'affinity designer';
    else if (svg_parent.querySelector('defs')) editor = 'powerpoint';
    else editor = 'unknown';
    log('Guessed editor = ' + editor);
  }
  vtables.EditorVocab._parent = {
    ['mathcha']: vtables.MathchaVocab,
    ['affinity designer']: vtables.AffinityVocab,
    ['powerpoint']: vtables.PowerpointVocab,
  }[editor] || null;
  return vtables.EditorVocab._parent !== null;
}

// Universal entry point; mandatory for all diagrams
// Bring the diagram up: normalise the document (unless it already is), apply
// the magic-red setup boxes, then read the diagram with its notation into the
// console global `semantics` (PRINCIPLES Decision 5). Opening the SVG runs this
// automatically (the load listener below), once per load (PRINCIPLES
// Decision 10): running it again in the same page is not supported. Nothing runs until you send
// `send(semantics, 'start')`. A page that isn't a drawing from a known editor
// is left alone, with a note in the console.
function init() {
  if (!svg_parent.dataset.normalized && !learnEditor()) {
    log("init: this page isn't a drawing from a known editor (Mathcha, Affinity Designer, PowerPoint), so nothing was normalised or parsed");
    return null;
  }
  const count = initDocument();
  parseDiagram(); // last, even when the file was already normalised
  return count;
}

// init() up to the parse. Returns the number of elements it normalised, or
// null when the file was already normalised (then it does nothing else).
// Unless the file is already normalised, learnEditor() must have recognised
// the editor first (init() sees to it).
function initDocument() {
  if (svg_parent.dataset.normalized) return null;

  // The XML conventions of the editor learnEditor() recognised.
  const vocab = { vtable: vtables.EditorVocab };

  // Next, we must normalise the document. That means:
  // 1. Specialise individual shapes as far as possible (eg path -> polygon -> rect)
  //    (see principles/1-most-specialized-tag.svg)
  // 2. Reshape the DOM tree to reflect spatial containment relations
  //    (see principles/2-dom-tree-spatial-containment.svg)
  // 3. Ensure all closed shape nodes are in Closed Canonical Form:
  //
  //      <g .boundary-wrapper >
  //        <closed-shape .boundary-shape ... /> 
  //        <g .shape-interior > ... </g>
  //      </g>
  //
  //      And all open path nodes (path, polyline, line, etc) are in Open Canonical Form:
  //
  //      <g .connector-wrapper data-origin-pt="x,y" data-origin-out="x,y"
  //                            data-target-pt="x,y" data-target-out="x,y"> 
  //        <long-shape .connector-shaft ... /> 
  //        (<shape .connector-head ... />)+
  //      </g>
  //
  //      And all text paragraphs are in Text Canonical Form:
  //      
  //      <g .text-wrapper .is-multiline? data-string=... >
  //        ...
  //      </g>
  //
  
  send(vocab, 'init'); // Normalize shapes/connectors/text exported under different editors' encodings
  svg_parent.dataset.normalized = true;

  // First, gather all exported shapes and text.
  let elems = send(vocab, 'seedElements');

  // Specialise and ID everything
  elems = elems.map((el) => {
    let newEl = el;
    let max_iter = 10; // SMELL arbitrary maximum
    do { // max specialize
      el = newEl;
      newEl = send(el, 'specialize');
      max_iter--;
    } while (max_iter > 0 && newEl);
    send(el, 'id'); // gives it an auto id if it has none
    return el;
  });

  elems = elems
    .filter(e => !e.parentElement.classList.contains('connector-wrapper'))
    .concat(all('g.connector-wrapper'));
  all('g.connector-wrapper').forEach(g => send(g, 'id')); // Force an ID so containments work

  // Next, compute spatial containment tree; store in
  // contained-in / contains dataset attributes.
  // Closed shapes inside g.connector-wrapper (e.g. arrowheads) mustn't contain anything
  elems.forEach(el => send(el, 'findTightestContainerIn:',
    elems.filter(e => !e.parentElement.classList.contains('connector-wrapper'))));
  
  // Now, reroot each node inside its tightest container
  // and erase the evidence :)
  all('[data-contained-in]').forEach(child => {
    send(child, 'reroot');
    delete child.dataset.containedIn;
  });
  all('[data-contains]').forEach(e => {
    delete e.dataset.contains;
  });

  // Now the magic-red setup scaffolding (PRINCIPLES Decision 3): read every
  // red box first, then apply the drawn names, delete the ID boxes that
  // worked, and run the code boxes (which stay). See MagicRedNotation in omnimeta.js.
  magicRed = send({ vtable: 'MagicRedNotation' }, 'fromRegion:', svg_parent);
  send(magicRed, 'applyNames');
  send(magicRed, 'removeScaffolding');
  send(magicRed, 'runCode');

  return elems.length;
}

// Opening the SVG runs init() once every script has loaded.
addEventListener('load', () => init());

// ── HeadShaftArrow ────────────────────────────────────────────────────────────
// Grammar for arrows with separate head/shaft elements, operating over a <g>'s
// children-as-multiset. Leaves `head` and `shaft` abstract; concrete grammars
// override. The endpoints rule uses the classify-then-project pattern we settled
// on: targetPt/originPt are inspections (under `lookahead:`) that share one
// classification of the head, so the original sketch's structure is preserved exactly.
vtables.HeadShaftArrow = {
  _parent: vtables.ChildSetSubstrate,
  // head, shaft: abstract — concrete grammars override.
 
  // arrow endpoints = &targetPt:t &originPt:o     => [o, t]
  //                 | head:h1 head:h2 ~head       => [h1.tip, h2.tip]
  //                 | shaft:s                     => send(s, 'endpoints')
  ['endpoints']: (self) => send(self, 'or:', [
    () => {
      const t = send(self, 'lookahead:', () => send(self, 'apply:', 'targetPt'));
      const o = send(self, 'lookahead:', () => send(self, 'apply:', 'originPt'));
      return [o, t];
    },
    () => {
      const h1 = send(self, 'apply:', 'head');
      const h2 = send(self, 'apply:', 'head');
      send(self, 'not:', () => send(self, 'apply:', 'head'));
      return [h1.tip, h2.tip];
    },
    () => {
      const s = send(self, 'apply:', 'shaft');
      return send(s, 'endpoints');
    },
  ]),
 
  // arrow targetPt = head:h ~head => h.tip
  ['targetPt']: (self) => {
    const h = send(self, 'apply:', 'head');
    send(self, 'not:', () => send(self, 'apply:', 'head'));
    return h.tip;
  },
 
  // arrow targetPt: t = head:h ~head shaft:s
  //   ⟹ send(s, 'orientWith:', h)  -- the explicit symmetry-breaking step
  //      send(s, 'target:', t)      -- moves the appropriate DOM endpoint
  //      send(h, 'touch:', t)       -- moves the head's tip to the new target
  //      send(h, 'lookAlong:', send(s, 'outwardTangentAtTarget'))  -- head aims away from shaft body
  ['targetPt:']: (self, t) => {
    const h = send(self, 'apply:', 'head');
    send(self, 'not:', () => send(self, 'apply:', 'head'));
    const s = send(self, 'apply:', 'shaft');
    send(s, 'orientWith:', h);
    send(s, 'target:', t);
    send(h, 'touch:', t);
    send(h, 'lookAlong:', send(s, 'outwardTangentAtTarget'));
  },
 
  // arrow originPt = head:h ~head shaft:s  ⟹ send(s, 'orientWith:', h); send(s, 'origin')
  ['originPt']: (self) => {
    const h = send(self, 'apply:', 'head');
    send(self, 'not:', () => send(self, 'apply:', 'head'));
    const s = send(self, 'apply:', 'shaft');
    send(s, 'orientWith:', h);
    return send(s, 'origin');
  },
 
  // arrow originPt: o = head:h ~head shaft:s
  //   ⟹ send(s, 'orientWith:', h)
  //      send(s, 'origin:', o)
  //      send(h, 'lookAlong:', vsub(h.tip, o))   -- head's tip unchanged; only its angle.
  ['originPt:']: (self, o) => {
    const h = send(self, 'apply:', 'head');
    send(self, 'not:', () => send(self, 'apply:', 'head'));
    const s = send(self, 'apply:', 'shaft');
    send(s, 'orientWith:', h);
    send(s, 'origin:', o);
    send(h, 'lookAlong:', send(s, 'outwardTangentAtTarget'));
  },

  ['outTangents']: (self) => {
    const h = send(self, 'apply:', 'head');
    send(self, 'not:', () => send(self, 'apply:', 'head'));
    const s = send(self, 'apply:', 'shaft');
    send(s, 'orientWith:', h);
    return [ send(s, 'outwardTangentAtOrigin'), send(s, 'outwardTangentAtTarget') ];
  },

  // arrow heads = head*   => every arrowhead, in no meaningful order
  ['heads']: (self) => send(self, 'many:', () => send(self, 'apply:', 'head')),

  // The two endpoints of a connector with nothing to break its symmetry
  // (PRINCIPLES Decision 4), and the outward unit tangent at each. The order of
  // the pair is meaningless; never treat the first as an origin.
  // arrow symmetricEndpoints = head:h1 head:h2 ~head  => ends at the tips, outs along the heads
  //                          | ~head shaft:s          => the shaft's own two ends
  ['symmetricEndpoints']: (self) => send(self, 'or:', [
    () => {
      const h1 = send(self, 'apply:', 'head');
      const h2 = send(self, 'apply:', 'head');
      send(self, 'not:', () => send(self, 'apply:', 'head'));
      return { ends: [h1.tip, h2.tip], outs: [vnormed(h1.fwd), vnormed(h2.fwd)] };
    },
    () => {
      send(self, 'not:', () => send(self, 'apply:', 'head'));
      const s = send(self, 'apply:', 'shaft');
      return { ends: [send(s, 'endpointAt:', 0), send(s, 'endpointAt:', 1)],
               outs: [send(s, 'outwardTangentAt:', 0), send(s, 'outwardTangentAt:', 1)] };
    },
  ]),
};

// ── MathchaArrow: the adapter ────────────────────────────────────────────────
vtables.MathchaArrow = {
  _parent: vtables.HeadShaftArrow,

  ['head']:  (self) => send(self, 'apply:', 'childMatching:inGrammar:', 'with:', ['head',  vtables.MathchaHeadShaftRules]),
  ['shaft']: (self) => send(self, 'apply:', 'childMatching:inGrammar:', 'with:', ['shaft', vtables.MathchaHeadShaftRules]),
};

// ── MathchaHeadShaftRules: per-element classifiers ───────────────────────────
vtables.MathchaHeadShaftRules = {
  _parent: vtables.DOMMeta,

  // mathcha head = g transform=(col:back col:left col:tip)
  //                => {fwd: neg(back), tip: tip}
  ['head']: (self) => {
    const elt = self.cursor.dict;
    send(self, 'pred:', elt.tagName === 'g');
    send(self, 'pred:', elt.transform?.baseVal?.numberOfItems > 0);
    const m    = elt.transform.baseVal[0].matrix;
    const back = [m.a, m.b];
    const tip  = [m.e, m.f];
    return { vtable: vtables.MathchaArrowhead, elt, tip, fwd: neg(back) };
  },

  // mathcha shaft = (path|polyline|line) .connection .real
  ['shaft']: (self) => {
    const elt = self.cursor.dict;
    const cl = elt.classList;
    send(self, 'pred:', ['path','polyline','line'].includes(elt.tagName));
    send(self, 'pred:', cl.contains('connection') && cl.contains('real'));
    return { vtable: vtables.MathchaArrowShaft, elt };
  },
};

/*
  Console test (compiled-JS, bare assignments):

    arrowG = document.querySelector('g.arrow')    // pick an arrow <g>

    eps = match(vtables.MathchaArrow, arrowG, 'endpoints')
    // directed (1 head):       [origin, target]
    // double-headed (2 heads): [tip,    tip]
    // plain line (0 heads):    [start,  end]
*/
 
// ── AbstractArrowShaft ───────────────────────────────────────────────────────
// Defines the directional API (origin/target getters & setters, outward tangents)
// in terms of three SYMMETRIC primitives that subclasses must implement:
//   endpointAt: i           → the endpoint at DOM-order index i
//   endpointAt: i put: pt   → mutate the endpoint at DOM-order index i
//   outwardTangentAt: i     → unit vector pointing AWAY from the shaft at i
//
// The directional API requires `orientWith:` to have been called first with
// the relevant arrowhead — that's the single, explicit symmetry-breaking step.
// Once oriented, origin/target/outwardTangentAt{Origin,Target} are defined
// purely in terms of self.originIdx/targetIdx and the symmetric primitives.
//
// dataset.originIndex disappears — orientation is a transient wrapper field.
vtables.AbstractArrowShaft = {
  // — orientation —
  ['orientWith:']: (self, arrowhead) => {
    const e0 = send(self, 'endpointAt:', 0);
    const e1 = send(self, 'endpointAt:', 1);
    self.targetIdx = dist2(e0, arrowhead.tip) < dist2(e1, arrowhead.tip) ? 0 : 1;
    self.originIdx = 1 - self.targetIdx;
    return self;
  },
 
  // — oriented getters & setters (require orientWith: first) —
  ['origin']:                 (self)     => send(self, 'endpointAt:', self.originIdx),
  ['target']:                 (self)     => send(self, 'endpointAt:', self.targetIdx),
  ['origin:']:                (self, pt) => send(self, 'endpointAt:', self.originIdx, 'put:', pt),
  ['target:']:                (self, pt) => send(self, 'endpointAt:', self.targetIdx, 'put:', pt),
  ['outwardTangentAtOrigin']: (self)     => send(self, 'outwardTangentAt:', self.originIdx),
  ['outwardTangentAtTarget']: (self)     => send(self, 'outwardTangentAt:', self.targetIdx),
};

// ── MathchaArrowShaft becomes a marker wrapper ────────────────────────────
// The classifier returns this so the directional API from AbstractArrowShaft
// can run. All the real work passes through to the element via the existing
// doesNotUnderstand: forwarder, which now finds endpointAt: / outwardTangentAt:
// on byTag[elt.tagName] automatically.
vtables.MathchaArrowShaft = {
  _parent: vtables.AbstractArrowShaft,
  ['doesNotUnderstand:']: (self, [sel, ...args]) => sendNoKw(self.elt, sel, ...args),
};

vtables.AbstractArrowhead = {
  // Abstract: every concrete head defines how to apply a position + direction.
  // Subclasses implement placeAt:lookingAlong: against their own encoding.
};

vtables.MathchaArrowhead = {
  _parent: vtables.AbstractArrowhead,
 
  // The single source of Mathcha-head conventions — both directions.
  // (Cross-reference: the READ side that produces {tip, fwd} from this same
  // matrix encoding lives in MathchaHeadShaftRules.head.)
  ['lookAlong:']: (self, fwd) => {
    const n = vmag(fwd) > 0.001 ? vnormed(fwd) : [1, 0];
    const m = self.elt.transform.baseVal[0].matrix;
    // Empirically determined based on Mathcha's arrowhead coord sys
    /* [ */ m.a = -n[0]; m.c =  n[1]; // e ]
    /* [ */ m.b = -n[1]; m.d = -n[0]; // f ]
    //       look back     look left
  },
 
  ['touch:']: (self, tip) => {
    const m = self.elt.transform.baseVal[0].matrix;
    m.e = tip[0]; m.f = tip[1];
  },
 
  // Everything else (id, parentElement, ...) flows through to the element.
  ['doesNotUnderstand:']: (self, [sel, ...args]) => sendNoKw(self.elt, sel, ...args),
};

vtables.PowerpointArrow = {
  _parent: vtables.DOMMeta,

  // arrow = path d=(M b1 _* b2 Z M _ tip ...) ⟹ { from: (b1 ~ b2), to: tip }
  ['endpoints']: (self) => {
    const elt = self.cursor.dict;
    send(self, 'pred:', elt.tagName === 'path');
    const d = send(self, 'apply:', 'key:', 'with:', ['d']);
    return send(self, 'lend:', vtables.PowerpointArrowPath, 'input:', d, 'rule:', 'arrow');
  },

  ['originPt']: (self) => { const [from, to] = send(self, 'endpoints'); return from; },
  ['targetPt']: (self) => { const [from, to] = send(self, 'endpoints'); return to; },
  ['isDirected']: () => true, // FOR NOW...
};

// ── PowerpointArrowPath: the literal PP arrow path-data pattern ──────────────
vtables.PowerpointArrowPath = {
  _parent: vtables.PathDataGrammar,

  // arrow = M b1 (L? _)* L? b2 Z M _ L? tip ... ⟹ { from: (b1 ~ b2), to: tip }
  // Have to cope with both implicit and explicit L's:
  // implicit is straight from PPT, paths without transform
  // explicit comes from baking transform into the path
  ['arrow']: (self) => {
    send(self, 'apply:', 'cmd:', 'with:', ['M']);
    const b1 = send(self, 'apply:', 'point');

    // `_*` — skip points, stopping at the LAST one before Z.
    // A plain `point*` here would be WRONG: PEG repetition is possessive, so it
    // would swallow b2 as well and the following `point:b2` could never match
    // (no backtracking into a `*`). The `~(point Z)` lookahead is exactly what
    // makes "stop just before the closing point" expressible — your instinct
    // that lookahead was necessary is right, and this is why.
    send(self, 'many:', () => {
      send(self, 'not:', () => { 
        send(self, 'opt:', () => send(self, 'apply:', 'cmd:', 'with:', ['L']));
        send(self, 'apply:', 'point');
        send(self, 'apply:', 'cmd:', 'with:', ['Z']);
      });
      send(self, 'opt:', () => send(self, 'apply:', 'cmd:', 'with:', ['L']));
      send(self, 'apply:', 'point');
    });

    send(self, 'opt:', () => send(self, 'apply:', 'cmd:', 'with:', ['L']));
    const b2 = send(self, 'apply:', 'point');
    send(self, 'apply:', 'cmd:', 'with:', ['Z']);
    send(self, 'apply:', 'cmd:', 'with:', ['M']);
    send(self, 'apply:', 'point');
    send(self, 'opt:', () => send(self, 'apply:', 'cmd:', 'with:', ['L']));
    const tip = send(self, 'apply:', 'point');
    // `...` — remainder deliberately unmatched; we just stop here.

    return [vmid(b1, b2), tip];
  },
};

vtables.AffinityArrowPath = {
  _parent: vtables.PathDataGrammar,

  // M b1 L tip L b2 ... => target=tip, tangent = unit(tip - (b1 ~ b2))
  ['head']: (self) => {
    send(self, 'apply:', 'cmd:', 'with:', ['M']);
    const b1 = send(self, 'apply:', 'point');
    send(self, 'apply:', 'cmd:', 'with:', ['L']);
    const tip = send(self, 'apply:', 'point');
    send(self, 'apply:', 'cmd:', 'with:', ['L']);
    const b2 = send(self, 'apply:', 'point');
    return { headTip: tip, headTangent: vnormed(vsub(tip, vmid(b1, b2))) };
  },

  // M start (L | C _ _ ) end => origin=start, tangent = unit(start - end)
  ['shaft']: (self) => {
    send(self, 'apply:', 'cmd:', 'with:', ['M']);
    const start = send(self, 'apply:', 'point');
    send(self, 'or:', [
      () => send(self, 'apply:', 'cmd:', 'with:', ['L']),
      () => {
        send(self, 'apply:', 'cmd:', 'with:', ['C']);
        send(self, 'apply:', 'point');
        send(self, 'apply:', 'point');
      },
    ]);
    const end = send(self, 'apply:', 'point');
    return { shaftOrigin: start, originTangent: vnormed(vsub(start,end)) };
  },
}

vtables.MathchaVocab = {
  ['init']: () => {
    // Pre-process Mathcha SVG into a sane structure
    const diagramSvg = some('svg.role-diagram-draw-area');
    const textSvg = diagramSvg.nextElementSibling;
    for (const c of [...textSvg.childNodes]) diagramSvg.appendChild(c);
    textSvg.remove();
    diagramSvg.replaceWith(...diagramSvg.childNodes);

    // Remove useless empty <g>s
    let gs = all('g');
    gs.filter(g => g.children.length === 0).forEach(g => g.remove());

    // Closed shapes: most are g.composite-shape > path.real; the polygon tool
    // draws g.shape > polygon.real instead.
    all('g.composite-shape, g.shape').forEach(g => {
      g.classList.remove('composite-shape', 'shape');
      g.classList.add('boundary-wrapper');
      g.appendChild(svgel('g', {class: 'shape-interior'}));
      const shape = g.querySelector('.real');
      if (shape) {
        shape.classList.remove('real');
        shape.classList.add('boundary-shape');
      }
    });
    all('g.arrow-line').forEach(g => {
      g.classList.remove('arrow-line');
      g.classList.add('connector-wrapper');
      // Capture every query before mutating (hard requirement 3)
      const heads = match(vtables.MathchaArrow, g, 'heads');
      if (heads.length === 1) { // Directed: the head breaks the symmetry
        const [originPt, targetPt] = match(vtables.MathchaArrow, g, 'endpoints');
        const [originTangent, targetTangent] = match(vtables.MathchaArrow, g, 'outTangents');
        g.dataset.originPt = legible(...originPt);
        g.dataset.targetPt = legible(...targetPt);
        g.dataset.originOut = legible(...originTangent);
        g.dataset.targetOut = legible(...targetTangent);
      } else { // No heads, or two: symmetric (PRINCIPLES Decision 4)
        const sym = match(vtables.MathchaArrow, g, 'symmetricEndpoints');
        if (!sym) throw ['Unrecognised Mathcha connector ('+heads.length+' heads):', g];
        g.classList.add('is-symmetric');
        g.dataset.endPts  = sym.ends.map(p => legible(...p)).join(' ');
        g.dataset.endOuts = sym.outs.map(v => legible(...v)).join(' ');
      }
      heads.forEach(h => h.elt.classList.add('connector-head'));
    });
    all('.connection.real').forEach(e => {
      e.classList.remove('connection');
      e.classList.remove('real');
      e.classList.add('connector-shaft');
    })
    all('g').forEach((self) => {
      if (self.children.length === 0) return false;
      for (let child of self.children) {
        if (child.tagName !== 'g') return false;
        for (let gchild of child.children) {
          if (gchild.tagName !== 'g') return false;
          if (gchild.firstChild.tagName !== 'text') return false;
        }
      }
      // TODO: maybe sanity check they're in y-order
      const lines = Array.from(self.children).map(line_g => {
        const runs = Array.from(line_g.children).map(run_g =>
          run_g.firstChild.textContent
        );
        return runs.join('');
      });
      self.dataset.string = lines.join('\n');
      if (self.children.length > 1) self.classList.add('is-multiline');
      self.classList.add('text-wrapper');

      return true;
    });
  },
  ['seedElements']: (self) => all('.boundary-shape, .connector-shaft, .text-wrapper'),
};

vtables.AffinityVocab = {
  ['init']: () => {
    // Pre-process AD SVG into a sane structure
    // Remove empty group <rect>s
    let rects = all('rect');
    rects.filter(r =>
      ['', 'none'].includes(r.style.stroke) && ['','none'].includes(r.style.fill)
    ).forEach(r => r.remove());
    // Remove useless empty <g>s
    let gs = all('g');
    gs.filter(g => g.children.length === 0).forEach(g => g.remove());
    // Put everything in absolute coords
    let transformeds = all('[transform]')
    transformeds.forEach(t => {
      send(t, 'simplifyTransform');
      send(t, 'pushTransformToDescendants');
    });
    // Unwrap all groups containing <rects> and those with ids (luckily, paragraphs lack id)
    gs = new Set(all('g > rect').map(e => e.parentElement)).union(new Set(all('g[id]')));
    gs.forEach(g => g.replaceWith(...g.childNodes));
    // Now wrap each naked single-line <text> in a <g>
    let texts = all('svg > text');
    texts.forEach(t => {
      const g = svgel('g');
      t.replaceWith(g);
      g.appendChild(t);
    });
    // Now tag paragraphs appropriately (heuristically distinguish from other <g>s...)
    // and extract their strings
    gs = all('g');
    gs.filter(g => g.querySelector('text') && !g.querySelector('path, rect'))
      .forEach(g => {
        g.classList.add('text-wrapper');
        const texts = [...g.children].filter(c => c.tagName === 'text');
        if (texts.length > 1) {
          g.classList.add('is-multiline');
          g.dataset.string = texts.map(t => t.textContent).join('\n');
        } else g.dataset.string = texts[0].textContent;
    });
    // Now wrap each <rect> in a <g>
    rects = all('rect');
    rects.forEach(r => {
      const g = svgel('g', {class: 'boundary-wrapper'});
      r.replaceWith(g);
      g.appendChild(r);
      g.appendChild(svgel('g', {class: 'shape-interior'}));
      r.classList.add('boundary-shape');
    });
    // Now pair up all the arrowhead/shaft path pairs
    let paths = all('path');
    while (paths.length > 0) {
      const p1 = paths.shift();
      const p1match = match(vtables.AffinityArrowPath, attr(p1, 'd'), 'head');
      if (!p1match) continue;
      const p2 = paths.shift();
      const p2match = match(vtables.AffinityArrowPath, attr(p2, 'd'), 'shaft');
      if (!p2match) continue;
      const g = svgel('g', {class: 'connector-wrapper'});
      p1.replaceWith(g);
      g.appendChild(p1); p1.classList.add('connector-head')
      const {headTip, headTangent}  = p1match;
      g.dataset.targetPt = legible(...headTip);
      g.dataset.targetOut = legible(...headTangent);
      g.appendChild(p2); p2.classList.add('connector-shaft');
      const {shaftOrigin, originTangent} = p2match;
      g.dataset.originPt = legible(...shaftOrigin);
      g.dataset.originOut = legible(...originTangent);
    }
  },
  ['seedElements']: (self) => all('path, .boundary-shape, .text-wrapper'),
};

vtables.PowerpointVocab = {
  ['init']: () => {
    // Pre-process PPT into a sane structure
    // First, unwrap the clipping <g>. <defs> stays (cars.svg keeps its background
    // pattern there); all() never looks inside it, so its clip <rect> is not a box.
    const defs = currentScope.querySelector('defs');
    const rootG = defs.nextSibling;
    if (rootG.tagName === 'g') rootG.replaceWith(...rootG.childNodes);
    // For some reason, <text>s use transform attr instead of x/y. Must bake
    let texts = all('text');
    texts.forEach(t => {
      send(t, 'simplifyTransform');
      send(t, 'bakeTransform');
    });
    // Next: incredibly, I see a hyphenated line (A - B) rendered as
    // <text>A</text> <text>-</text> <text>B</text>
    // So: recognise consecutive runs of <texts>, group them into a paragraph
    // Also, recognise close-enough lines and add them to the para group
    restitchTextBackTogether = function(initialText) {
      let textElt = initialText;
      let lineBbox = textElt.getBBox();
      // Begin the paragraph <g>
      let paraG = svgel('g', {class: 'text-wrapper'});
      textElt.replaceWith(paraG);
      paraG.appendChild(textElt);
      let paraBbox = paraG.getBBox();
      const strings = [textElt.textContent];
      textElt = paraG.nextSibling;
      while (textElt?.tagName === 'text') {
        let nextBbox = textElt.getBBox();
        const { height } = lineBbox;
        const isSameLine = Math.abs(lineBbox.y - nextBbox.y) < height/2
          && (lineBbox.x+lineBbox.width) + height/2 > nextBbox.x;
        const isNewLine = (lineBbox.y + lineBbox.height) < nextBbox.y
          && (lineBbox.y+lineBbox.height) + height > nextBbox.y
          && paraBbox.x <= nextBbox.x && nextBbox.x <= (paraBbox.x+paraBbox.width);
        if (isSameLine) {
          paraG.appendChild(textElt);
          strings.push(' ' + textElt.textContent);
          lineBbox.width = nextBbox.x - lineBbox.x + nextBbox.width;
          lineBbox.height = Math.max(lineBbox.height, nextBbox.height);
          paraBbox = paraG.getBBox();
        } else if (isNewLine) {
          paraG.appendChild(textElt);
          strings.push('\n' + textElt.textContent);
          paraG.classList.add('is-multiline');
          lineBbox = nextBbox;
          paraBbox = paraG.getBBox();
        } else break;
        textElt = paraG.nextSibling;
      }
      paraG.dataset.string = strings.join('');
    }
    let text = some(':not(g) > text');
    while (text) {
      // Rewind to the first in the run, if necessary
      while (text.previousSibling?.tagName === 'text') text = text.previousSibling;
      restitchTextBackTogether(text);
      text = some(':not(g) > text');
    }
    // Now wrap each <rect> in a <g>
    let rects = all('rect');
    rects.forEach(r => {
      const g = svgel('g', {class: 'boundary-wrapper'});
      r.replaceWith(g);
      g.appendChild(r);
      g.appendChild(svgel('g', {class: 'shape-interior'}));
      r.classList.add('boundary-shape');
    });
    // Paths+rects, like texts, may have transforms to bake
    let elts = all(':not(g)[transform]');
    elts.forEach(e => {
      send(e, 'simplifyTransform');
      send(e, 'bakeTransform');
    });
    // Now wrap paths, tagging arrows as cued by magic colours
    let paths = all('path');
    const MAGIC_ARROW_COLORS = [ // TODO: come up with a better solution
      '#C00000','#385723',  // checkers.svg
      '#2E75B0', '#D23630', // cars.svg
      // Possible protocol: lower 4 bits of RGB = 0 --> cue for arrow?
    ];
    paths.filter(p => MAGIC_ARROW_COLORS.includes(attr(p, 'fill')))
      .forEach(p => {
        let specialized = send(p, 'specialize');
        let g = specialized?.tagName === 'g' ? specialized : svgel('g');
        // If specialising broke it into a group of shapes, tag the group
        const isArrow = specialized?.tagName !== 'ellipse';
        if (specialized === null) specialized = p;
        if (specialized !== g && specialized.parentElement !== g) {
          specialized.replaceWith(g);
          g.appendChild(specialized);
        }
        if (isArrow) {
          g.classList.add('connector-wrapper');
          // Parse the *original* <path> for the endpoints
          const [originPt, targetPt] = match(vtables.PowerpointArrow, p, 'endpoints');
          g.dataset.originPt = legible(...originPt);
          g.dataset.targetPt = legible(...targetPt);
          // Heuristically tag head/shaft - works so far
          for (let c of [...g.children]) {
            if (c.tagName === 'polygon') {
              const vs = send(c, 'vertices');
              if (vs.length === 3) {
                c.classList.add('connector-head');
                const [b1, tip, b2] = vs;
                const targetTangent = vnormed(vsub(tip, vmid(b1, b2)));
                g.dataset.targetOut = legible(...targetTangent);
              } else {
                c.classList.add('connector-shaft');
                const [v1, v2] = vs;
                const originTangent = vnormed(vsub(v1, v2));
                g.dataset.originOut = legible(...originTangent);
              }
            } else {
              c.classList.add('connector-shaft'); // SMELL: Embedded head in this case
              const targetTangent = vnormed(vsub(targetPt, originPt));
              const originTangent = neg(targetTangent);
              g.dataset.originOut = legible(...originTangent);
              g.dataset.targetOut = legible(...targetTangent);
            }
          }
        } else {
          g.classList.add('boundary-wrapper');
          specialized.classList.add('boundary-shape');
        }
    });
    // Now wrap remaining paths in a <g>
    paths = all(':not(g) > path');
    paths.forEach(p => {
      const g = svgel('g', {class: 'boundary-wrapper'});
      p.replaceWith(g);
      g.appendChild(p);
      p.classList.add('boundary-shape');
      g.appendChild(svgel('g', {class: 'shape-interior'}));
    });
  },
  ['seedElements']: (self) => all('path, polygon, .boundary-shape, .text-wrapper'),
};
