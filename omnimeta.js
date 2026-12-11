/*
  OmniMeta — a substrate-neutral OMeta engine in the VVE vtable/send style.

  Depends on (already loaded from dispatch / utils): `send`, `sendNoKw`, `vtables`.

  NAMING SCHEME (suffix tracks structural role — does the vtable own a cursor type?):
    OmniMeta      the engine: universal combinators + the cursor protocol.
    ...Substrate  owns a cursor TYPE: defines initialCursor:, cursorKey:,
                  cursor:hasConsumedMoreThan:, and the primitive(s) that
                  read/advance that cursor. (Seq, Dict, Graph, DOM.)
    ...Grammar    a vtable of matchers built on a substrate, REUSING its cursor,
                  adding no new cursor type. (Char, Number, Vertex, ...)
                  NB: adding a primitive on someone else's cursor is still a Grammar.
    matcher       one rule (consumes the cursor; returns a value or throws fail).
    grammar       a named collection of matchers.
    match (m)     the runtime object { vtable, cursor, memo } — NOT called "matcher".
    -Meta         reserved for OmniMeta and the public-name exception DOMMeta.

  Architecture:
    - A match is `m = { vtable: <grammar>, cursor, memo }`. ALL mutable state
      lives on `m`; the grammar vtable is shared + stateless.
    - Rule application IS message send: `send(self, 'apply:', 'digit')` ~ sendNoKw(self,'digit').
    - Grammar inheritance / rule override IS `_parent`.
    - Backtracking IS save/restore of `self.cursor` + thrown `fail`.

  THE INVARIANT: cursor-state rolls back on backtrack; object mutation does NOT.
    Anything that must survive backtracking lives in the (immutable) cursor value.

  British spelling in comments; American in code.
*/

// ── Sentinels ──────────────────────────────────────────────────────────────
fail = { omnimetaFail: true };                // thrown for match failure; caught by combinators
MATCH_FAILED = { omnimetaMatchFailed: true }; // returned by top-level `match` on failure

// ── Engine: substrate-neutral combinators + cursor protocol ──────────────────
vtables.OmniMeta = {

  // ---- cursor protocol (substrates override) -------------------------------
  // initialCursor: MUST be overridden. The other two have defaults.
  ['initialCursor:']:            (self, input)  => { throw 'OmniMeta: abstract initialCursor:'; },
  ['cursorKey:']:                (self, cursor) => cursor,   // ints / identity by default
  ['cursor:hasConsumedMoreThan:']:(self, a, b)  => false,    // LR dormant unless overridden

  // ---- rule application ----------------------------------------------------
  // v1: direct dispatch, NO memo, NO left-recursion. This single method is the
  // ONLY place LR/packrat will ever live (Warth's seed-grow keyed on
  //   'rule@' + send(self, 'cursorKey:', self.cursor), using cursor:hasConsumedMoreThan:
  //   as the grow-termination test). Adding LR disturbs neither combinators
  //   nor substrates.
  ['apply:']:      (self, rule)       => sendNoKw(self, rule),
  ['apply:with:']: (self, rule, args) => sendNoKw(self, rule, ...args),
  //   ^ parametrised rules are just vtable methods with extra params, e.g.
  //     ['listOf:sepBy:']: (self, ruleName, delim) => ...
  //     send(self, 'apply:', 'listOf:sepBy:', 'with:', ['expr', ','])

  // ---- ordered choice ( e1 | e2 | ... ) ------------------------------------
  ['or:']: (self, alts) => {                  // alts: array of zero-arg thunks
    const save = self.cursor;
    for (const alt of alts) {
      try { self.cursor = save; return alt(); }
      catch (f) { if (f !== fail) throw f; }
    }
    throw fail;
  },

  // ---- optional ( e? ) -----------------------------------------------------
  ['opt:']: (self, thunk) => {
    const save = self.cursor;
    try { return thunk(); }
    catch (f) { if (f !== fail) throw f; self.cursor = save; return undefined; }
  },

  // ---- negation ( ~e ) — never advances ------------------------------------
  ['not:']: (self, thunk) => {
    const save = self.cursor;
    try { thunk(); }
    catch (f) { if (f !== fail) throw f; self.cursor = save; return true; }
    self.cursor = save;                        // e succeeded ⇒ ~e fails; don't advance
    throw fail;
  },

  // ---- lookahead ( &e ) — binds but never advances -------------------------
  ['lookahead:']: (self, thunk) => {
    const save = self.cursor;
    const r = thunk();
    self.cursor = save;
    return r;
  },

  // ---- repetition ( e* and e+ ) with the progress guard --------------------
  ['many:']:  (self, thunk) => send(self, 'many:', thunk, 'seed:', undefined),
  ['many1:']: (self, thunk) => { const first = thunk();
                                 return send(self, 'many:', thunk, 'seed:', first); },
  ['many:seed:']: (self, thunk, seed) => {
    const acc = seed !== undefined ? [seed] : [];
    while (true) {
      const before    = self.cursor;
      const beforeKey = send(self, 'cursorKey:', before); 
      let v;
      try { v = thunk(); }
      catch (f) {
        if (f !== fail) throw f;
        self.cursor = before;
        break;
      }   // normal end of repetition
      // Consumption-implies-progress: a successful iteration that didn't advance
      // the cursor would loop forever. The cursor-key guard is the generic,
      // substrate-neutral termination net.
      if (send(self, 'cursorKey:', self.cursor) === beforeKey)
        throw ['many: made no progress — non-terminating rule (empty success)'];
      acc.push(v);
    }
    return acc;
  },

  // ---- semantic predicate ( &`expr` ) --------------------------------------
  ['pred:']: (self, b) => { if (!b) throw fail; return true; },

  // ---- rule designators ----------------------------------------------------
  // A "rule designator" is either a NAME (string) — late-bound & overridable
  // through self's vtable chain — or a THUNK (self => result) for composed
  // applications like Named(Box) passed as an argument. `applyRule:` accepts
  // both. Prefer names wherever possible: they keep binding contexts live.
  // (A thunk still resolves its inner names late, since its body goes through
  //  apply: on self — the thunk freezes the SHAPE of the application, not the
  //  bindings.)
  ['applyRule:']: (self, designator) =>
    (typeof designator === 'function')
      ? designator(self)
      : send(self, 'apply:', designator),

  // ---- lending: foreign cursor TYPE (spawns a child match) ─────────────────
  // For same-cursor foreign rules (e.g. abstract arrow → concrete head/shaft)
  // you don't need lending — that's _parent inheritance + plain send.
  // Diverges from top-level `match` in FAILURE SEMANTICS: a failed lend THROWS
  // fail, so the calling rule's enclosing or:/opt:/not: backtracks naturally.
  // (Top-level match has no parent to backtrack into, hence MATCH_FAILED.)
  // Future divergences anticipated: inheriting parent grammar parameters
  // (e.g. ε tolerance), debug/error context, etc.  — all read off `self`.
  ['lend:input:rule:']:      (self, grammar, input, rule) => {
    const r = matchStrict(grammar, input, rule);
    if (r === MATCH_FAILED) throw fail;
    return r;
  },
  ['lend:input:rule:with:']: (self, grammar, input, rule, args) => {
    const r = matchStrict(grammar, input, rule, args);
    if (r === MATCH_FAILED) throw fail;
    return r;
  },
};

// ── Entry points ─────────────────────────────────────────────────────────────
// `match` is the friendly form: returns null on failure. Single-line composable
// at API boundaries. The project convention is that rules should not return
// null as a legitimate match value — use undefined (which `opt:` already
// returns) or a sentinel object if you genuinely need "matched but no result".
//
// `matchStrict` is the discriminating form: returns MATCH_FAILED on failure.
// Used by `lend:` internally where the engine MUST tell "rule failed" from
// "rule succeeded with null value"; available for any caller that needs the
// same distinction.
matchStrict = function(grammar, input, startRule, args) {
  return runMatch(grammar, input, startRule, args).result;
};

// The match itself as well as its result: { result, m }, result being
// MATCH_FAILED on failure. For callers that need the final cursor, such as the
// things a region named (DefaultMetaNotation's parseRegion:).
runMatch = function(grammar, input, startRule, args) {
  const m = { vtable: grammar, cursor: null, memo: new Map() };
  m.cursor = send(m, 'initialCursor:', input);
  try {
    const result = args !== undefined ? send(m, 'apply:', startRule, 'with:', args)
                                      : send(m, 'apply:', startRule);
    return { result, m };
  } catch (f) {
    if (f === fail) return { result: MATCH_FAILED, m };
    throw f;
  }
};
 
match = function(grammar, input, startRule, args) {
  const r = matchStrict(grammar, input, startRule, args);
  return r === MATCH_FAILED ? null : r;
};

perform = match; // Signal intent for when the rule is primarily match-to-mutate


// ── SeqSubstrate: linear-index cursor over any finite indexable input ────────
// Cursor is an immutable { stream, idx }. Owns the cursor type. Element type is
// irrelevant — chars, tokens, ASTs-as-lists, and vertices are all just elements,
// which is why CharGrammar and (later) VertexGrammar are SIBLINGS here, not
// subclasses of one another.
vtables.SeqSubstrate = {
  _parent: vtables.OmniMeta,

  ['initialCursor:']:             (self, seq) => ({ stream: seq, idx: 0 }),
  ['cursorKey:']:                 (self, c)   => c.idx,
  ['cursor:hasConsumedMoreThan:']:(self, a, b)=> a.idx > b.idx,   // ordered ⇒ LR works here

  // the one true primitive: consume one element
  ['anything']: (self) => {
    const { stream, idx } = self.cursor;
    if (idx >= stream.length) throw fail;
    self.cursor = { stream, idx: idx + 1 };
    return stream[idx];
  },

  ['exactly:']: (self, x) => {          // generic over element type (===)
    const r = send(self, 'apply:', 'anything');
    send(self, 'pred:', r === x);
    return r;
  },

  ['end']: (self) => {
    send(self, 'pred:', self.cursor.idx >= self.cursor.stream.length);
    return true;
  },

  ['show']: (self) => {
    let consumed = new Array(self.cursor.idx);
    let next = new Array(self.cursor.stream.length - self.cursor.idx);
    let i = 0;
    for (; i<consumed.length; i++) consumed[i] = self.cursor.stream[i];
    for (; i<next.length; i++) next[i] = self.cursor.stream[i];
    if (typeof self.cursor.stream === 'string') {
      consumed = consumed.join('');
      next = next.join('');
    }
    return [consumed, next];
  },
};

// ── CharGrammar: character-specific matchers on SeqSubstrate ─────────────────
// Scannerless: tokenisation is just rules. `token:` skips leading whitespace
// then matches a literal; the OMeta-sugar "..." compiles to send(self, 'token:', "...").
// There is deliberately NO monolithic `scanner` rule listing every token kind
// (that's Warth's Fig 2.5 capability demo, not the practical pattern) —
// whitespace-skipping is folded into each token-match at its point of use.
vtables.CharGrammar = {
  _parent: vtables.SeqSubstrate,

  ['digit']: (self) => {
    const r = send(self, 'apply:', 'anything');
    send(self, 'pred:', typeof r === 'string' && r >= '0' && r <= '9');
    return r;
  },

  ['letter']: (self) => {
    const r = send(self, 'apply:', 'anything');
    send(self, 'pred:', typeof r === 'string' && ((r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z')));
    return r;
  },

  // letter or digit — the default "identifier continuation" class.
  ['alnum']: (self) => send(self, 'or:', [
    () => send(self, 'apply:', 'letter'),
    () => send(self, 'apply:', 'digit'),
  ]),

  // exactly the given character (alias of SeqSubstrate's exactly: for chars).
  ['char:']: (self, c) => send(self, 'apply:', 'exactly:', 'with:', [c]),

  // match any one char in the given string of options.
  ['oneOf:']: (self, chars) => {
    const r = send(self, 'apply:', 'anything');
    send(self, 'pred:', typeof r === 'string' && chars.indexOf(r) >= 0);
    return r;
  },

  // zero or more whitespace chars; returns nothing useful (consumed only).
  ['spaces']: (self) => send(self, 'many:', () => send(self, 'apply:', 'oneOf:', 'with:', [' \t\r\n'])),

  // match the literal multi-char string `s` exactly, char by char.
  // Returns s on success. (No whitespace handling — that's token:.)
  ['seq:']: (self, s) => {
    for (let i = 0; i < s.length; i++) send(self, 'apply:', 'char:', 'with:', [s[i]]);
    return s;
  },

  // token: skip leading whitespace, then match literal `s`. The "..." sugar.
  // Good for punctuation/operators. For ALPHABETIC keywords that could be a
  // prefix of a longer identifier (e.g. "if" in "ifx"), use wordToken: which
  // adds a trailing-boundary check.
  ['token:']: (self, s) => {
    send(self, 'apply:', 'spaces');
    return send(self, 'apply:', 'seq:', 'with:', [s]);
  },

  // wordToken: like token: but asserts the match isn't followed by an
  // identifier-continuation char, so "if" won't match inside "ifx".
  ['wordToken:']: (self, s) => {
    send(self, 'apply:', 'spaces');
    send(self, 'apply:', 'seq:', 'with:', [s]);
    send(self, 'not:', () => send(self, 'apply:', 'alnum'));
    return s;
  },
};

// ── NumberGrammar: an example notation on CharGrammar (no LR needed) ──────────
vtables.NumberGrammar = {
  _parent: vtables.CharGrammar,

  // number = digit+   (folded in the semantic action; left-associative without LR)
  ['number']: (self) => {
    const ds = send(self, 'many1:', () => send(self, 'apply:', 'digit'));
    return ds.reduce((n, d) => n * 10 + (d.charCodeAt(0) - 48), 0);
  },
};

/*
  The classic LEFT-RECURSIVE phrasing, for reference — needs the LR mechanism in
  `apply:` and will infinite-loop under v1, so it's commented out:

    ['number']: (self) => send(self, 'or:', [
      () => { const n = send(self, 'apply:', 'number');   // <- left recursion
              const d = send(self, 'apply:', 'digit');
              return n * 10 + (d.charCodeAt(0) - 48); },
      () => { const d = send(self, 'apply:', 'digit');
              return d.charCodeAt(0) - 48; },
    ]),
*/

// (See OmniMeta's `lend:input:rule:` method above for foreign-cursor sub-matches.)

/*
  Console test (compiled-JS form, bare assignments):

    result = match(vtables.NumberGrammar, "12345", "number")   // => 12345
    bad    = match(vtables.NumberGrammar, "x99",  "number")    // => MATCH_FAILED
*/

// ── PathDataGrammar: minimal SVG path-data matching on CharGrammar ───────────
// Deliberately minimal: just enough for the literal patterns we match.
vtables.PathDataGrammar = {
  _parent: vtables.CharGrammar,

  // number = spaces '-'? digit+ ('.' digit+)?   ⟹ float
  ['number']: (self) => {
    send(self, 'apply:', 'spaces');
    const sign = send(self, 'opt:', () => send(self, 'apply:', 'char:', 'with:', ['-']));
    const int  = send(self, 'many1:', () => send(self, 'apply:', 'digit'));
    const frac = send(self, 'opt:', () => {
      send(self, 'apply:', 'char:', 'with:', ['.']);
      return send(self, 'many1:', () => send(self, 'apply:', 'digit'));
    });
    return parseFloat((sign || '') + int.join('') + (frac ? '.' + frac.join('') : ''));
  },

  // point = number ','? number   ⟹ [x, y]
  ['point']: (self) => {
    const x = send(self, 'apply:', 'number');
    send(self, 'opt:', () => send(self, 'apply:', 'token:', 'with:', [',']));
    const y = send(self, 'apply:', 'number');
    return [x, y];
  },

  // a command letter, whitespace-skipped
  ['cmd:']: (self, c) => send(self, 'apply:', 'token:', 'with:', [c]),
};

// ── VertexGrammar: cyclic vertex-list matching on SeqSubstrate ───────────────
// Cursor inherited unchanged ({stream, idx}); stream is an array of [x, y]
// vertex pairs. Vertices arrive in arbitrary starting position and winding;
// `initialCursor:` canonicalises them up front so every downstream rule sees
// the same starting point and the same winding sign.
//
// Canonical form:
//   1. The vertex with min-coords (lex-min on the [x, y] pair) is at index 0.
//   2. The cycle is wound shoelace-positive — the shoelace formula returns
//      a positive value for the canonical sequence. Polygons that arrive
//      shoelace-negative get their cycle reversed (keeping the anchor vertex
//      in place).
vtables.VertexGrammar = {
  _parent: vtables.SeqSubstrate,
 
  ['initialCursor:']: (self, verts) => ({ stream: canonicalizeVerts(verts), idx: 0 }),
 
  // polygon = anything+ end   (sanity: ≥3 vertices; consumes the full cycle).
  // Returned `verts` are in canonical form — the same array the cursor walked.
  ['polygon']: (self) => {
    const verts = send(self, 'many1:', () => send(self, 'apply:', 'anything'));
    send(self, 'apply:', 'end');
    send(self, 'pred:', verts.length >= 3);
    return { kind: 'polygon', verts };
  },
 
  // parallelogram = a b c d end
  //   ⟹ requires {b-a == c-d} and {c-b == d-a}
  //      (opposite sides equal as vectors traversed in canonical order)
  // Returns {v1, v2} — the two basis edges anchored at vertex a.
  ['parallelogram']: (self) => {
    const a = send(self, 'apply:', 'anything');
    const b = send(self, 'apply:', 'anything');
    const c = send(self, 'apply:', 'anything');
    const d = send(self, 'apply:', 'anything');
    send(self, 'apply:', 'end');
    send(self, 'pred:', vmag(vsub(vsub(b,a), vsub(c,d))) < EPS_VERTEX);
    send(self, 'pred:', vmag(vsub(vsub(c,b), vsub(d,a))) < EPS_VERTEX);
    return { kind: 'parallelogram', verts: [a,b,c,d], v1: vsub(b,a), v2: vsub(d,a) };
  },
 
  // rect = parallelogram where v1 ⊥ v2.
  // Two-tier composition: parallelogram does the structural match;
  // rect adds one perpendicularity predicate. Scale-invariant test:
  // |v1·v2| < EPS · |v1| · |v2|  ⇔  |cos θ| < EPS.
  ['rect']: (self) => {
    const p = send(self, 'apply:', 'parallelogram');
    const w = vmag(p.v1), h = vmag(p.v2);
    send(self, 'pred:', Math.abs(vdot(p.v1, p.v2)) < EPS_VERTEX * w * h);
    return { kind: 'rect', verts: p.verts, v1: p.v1, v2: p.v2, width: w, height: h };
  },
};
 
// Tolerance for vertex-level vector equality and perpendicularity tests.
// Absolute for length-like comparisons; scale-relative for angle-like
// comparisons (multiplied through by |v1|·|v2|). Adequate for Mathcha
// coordinate ranges; promote to a grammar-instance parameter if a use case
// needs finer or coarser tuning per match.
EPS_VERTEX = 0.01;
 
// Rotate the cycle so the lex-min vertex is at index 0, and reverse it if
// the shoelace sum is negative (so canonical input is always shoelace-positive).
canonicalizeVerts = function(verts) {
  if (verts.length < 3) return verts.slice();
  let mi = 0;
  for (let i = 1; i < verts.length; i++) {
    const [xi, yi] = verts[i], [xm, ym] = verts[mi];
    if (xi < xm || (xi === xm && yi < ym)) mi = i;
  }
  const rotated = verts.slice(mi).concat(verts.slice(0, mi));
  if (shoelaceArea(rotated) < 0) {
    // Reverse the cycle keeping the anchor vertex (index 0) in place.
    return [rotated[0]].concat(rotated.slice(1).reverse());
  }
  return rotated;
};
 
// Signed area via the shoelace formula. Positive ⇔ the vertex sequence
// traverses the cycle in the +-orientation defined by the formula itself
// (a property of the input numbers; independent of any screen orientation).
shoelaceArea = function(verts) {
  let s = 0;
  const n = verts.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = verts[i];
    const [x1, y1] = verts[(i + 1) % n];
    s += x0 * y1 - x1 * y0;
  }
  return s / 2;
};
 
/*
  Console test (compiled-JS, bare assignments):
 
    // Axis-aligned square, vertices given in arbitrary starting position:
    match(vtables.VertexGrammar, [[10,10],[0,10],[0,0],[10,0]], 'polygon')
    // => { kind: 'polygon', verts: [[0,0],[10,0],[10,10],[0,10]] }
 
    // The same square, reverse winding — canonicalisation makes it identical:
    match(vtables.VertexGrammar, [[0,10],[10,10],[10,0],[0,0]], 'polygon')
    // => same canonical verts
 
    // Degenerate (<3 vertices) — polygon rejects:
    match(vtables.VertexGrammar, [[0,0],[1,1]], 'polygon')           // => null
 
    // Parallelogram (sheared, not a rect):
    match(vtables.VertexGrammar, [[0,0],[10,0],[12,5],[2,5]], 'parallelogram')
    // => { kind: 'parallelogram', v1: [10,0], v2: [2,5], verts: [...] }
    match(vtables.VertexGrammar, [[0,0],[10,0],[12,5],[2,5]], 'rect') // => null
 
    // Axis-aligned rect:
    match(vtables.VertexGrammar, [[0,0],[10,0],[10,5],[0,5]], 'rect')
    // => { kind: 'rect', width: 10, height: 5, ... }
 
    // Rotated square (45°): vertices at the diamond points.
    match(vtables.VertexGrammar, [[5,0],[10,5],[5,10],[0,5]], 'rect')
    // => { kind: 'rect', width: ~7.07, height: ~7.07 }
*/

// ── DictSubstrate ────────────────────────────────────────────────────────────
// Cursor: { dict, consumed:Set }. Owns the cursor type.
// Defaults work for plain JS objects; subclass and override the three
// dict-access protocol methods for DOM attributes, Maps, etc.
vtables.DictSubstrate = {
  _parent: vtables.OmniMeta,

  // ---- cursor protocol ----
  ['initialCursor:']: (self, dict) => ({ dict, consumed: new Set() }),
  ['cursorKey:']:     (self, c)    => [...c.consumed].sort().join('\x1f'),
  // cursor:hasConsumedMoreThan: stays false (no total order ⇒ LR dormant)

  // ---- dict-access protocol (override for non-JS-object backings) ----
  ['keysOf:']:    (self, d)    => Object.keys(d),
  ['lookup:in:']: (self, k, d) => d[k],
  ['hasKey:in:']: (self, k, d) => Object.prototype.hasOwnProperty.call(d, k),

  // ---- primitives ----
  // anyKey — consume any unconsumed key (first in keysOf: order). Returns [k,v].
  ['anyKey']: (self) => {
    const { dict, consumed } = self.cursor;
    for (const k of send(self, 'keysOf:', dict)) {
      if (consumed.has(k)) continue;
      self.cursor = { dict, consumed: new Set(consumed).add(k) };
      return [k, send(self, 'lookup:', k, 'in:', dict)];
    }
    throw fail;
  },

  // key: — consume a specific named key. Returns the value.
  ['key:']: (self, k) => {
    const { dict, consumed } = self.cursor;
    if (consumed.has(k))             throw fail;
    if (!send(self, 'hasKey:', k, 'in:', dict))  throw fail;
    self.cursor = { dict, consumed: new Set(consumed).add(k) };
    return send(self, 'lookup:', k, 'in:', dict);
  },
};

/*
  Console test (compiled JS, bare assignments):

    // match a single key
    match(vtables.DictSubstrate, {name:'Joel', age:29}, 'key:', ['name'])  // => 'Joel'
    match(vtables.DictSubstrate, {name:'Joel'},          'key:', ['nope']) // => MATCH_FAILED

    // openness: extra keys silently ignored, no `closed` needed
    vtables.PersonGrammar = {
      _parent: vtables.DictSubstrate,
      ['person']: (self) => ({
        name: send(self, 'apply:', 'key:', 'with:', ['name']),
        age:  send(self, 'apply:', 'key:', 'with:', ['age']),
      }),
    }
    match(vtables.PersonGrammar, {name:'Joel', age:29, hobby:'svg'}, 'person')
    // => { name: 'Joel', age: 29 }   (hobby silently ignored — openness)
*/

// ── DOMAttrSubstrate ─────────────────────────────────────────────────────────
// Same cursor, same primitives as DictSubstrate; overrides the three dict-access
// protocol methods to read DOM attributes instead of JS object keys.
// Values are ALWAYS strings (DOM contract); lend: into a sub-grammar for parsing.
vtables.DOMAttrSubstrate = {
  _parent: vtables.DictSubstrate,

  ['keysOf:']:    (self, elt)    => [...elt.attributes].map(a => a.name),
  ['lookup:in:']: (self, k, elt) => elt.getAttribute(k),
  ['hasKey:in:']: (self, k, elt) => elt.hasAttribute(k),
};

/*
  Console test (compiled JS, bare assignments):

    elt = document.querySelector('rect')   // or whatever's handy

    // direct attribute access
    match(vtables.DOMAttrSubstrate, elt, 'key:', ['fill'])    // => 'red' (or whatever)

    // openness: extra attributes ignored — exactly as we want for DOM
    vtables.PositionedGrammar = {
      _parent: vtables.DOMAttrSubstrate,
      ['positioned']: (self) => ({
        x: parseFloat(send(self, 'apply:', 'key:', 'with:', ['x'])),
        y: parseFloat(send(self, 'apply:', 'key:', 'with:', ['y'])),
      }),
    }
    match(vtables.PositionedGrammar, elt, 'positioned')
    // => { x: 10, y: 20 }   (fill, stroke, class, etc. silently ignored)
*/

// ── DOMMeta ──────────────────────────────────────────────────────────────────
// Cursor: { dict, consumed:Set }  (inherited shape from DictSubstrate, where
// `dict` is the current DOM element). Tree navigation produces a fresh cursor
// with consumed reset; attribute matching mutates the consumed-set in place
// (immutably). Backtracking restores both atomically via cursor restoration.
vtables.DOMMeta = {
  _parent: vtables.DOMAttrSubstrate,

  // ---- tree navigation: each produces a fresh cursor at the new element ────
  // Convention: throw fail if the navigation can't land somewhere.

  ['parent']: (self) => {
    const p = self.cursor.dict.parentElement;
    if (!p) throw fail;
    self.cursor = { dict: p, consumed: new Set() };
    return p;
  },

  ['firstChild']: (self) => {
    const c = self.cursor.dict.firstElementChild;
    if (!c) throw fail;
    self.cursor = { dict: c, consumed: new Set() };
    return c;
  },

  ['firstChildWhere:']: (self, predFn) => {
    for (const c of self.cursor.dict.children) {
      if (predFn(c)) {
        self.cursor = { dict: c, consumed: new Set() };
        return c;
      }
    }
    throw fail;
  },

  ['nthChild:']: (self, n) => {
    const c = self.cursor.dict.children[n];
    if (!c) throw fail;
    self.cursor = { dict: c, consumed: new Set() };
    return c;
  },

  // CSS-selector descent: cursor moves to first matching descendant.
  ['querySelector:']: (self, sel) => {
    const c = self.cursor.dict.querySelector(sel);
    if (!c) throw fail;
    self.cursor = { dict: c, consumed: new Set() };
    return c;
  },

  // ---- backtracking-aware OMeta-style descendant search ───────────────────
  // Apply `rule` at the first descendant where it succeeds; cursor lands there.
  // Depth-first, pre-order (excluding self). Failure means no descendant matches.
  ['findFirstMatching:']: (self, rule) => {
    const root = self.cursor.dict;
    const stack = [...root.children].reverse();   // pre-order, left-to-right
    while (stack.length) {
      const node = stack.pop();
      const save = self.cursor;
      self.cursor = { dict: node, consumed: new Set() };
      try {
        const v = send(self, 'apply:', rule);
        return v;                                  // cursor stays at the match
      } catch (f) {
        if (f !== fail) throw f;
        self.cursor = save;                        // restore; try next descendant
      }
      for (let i = node.children.length - 1; i >= 0; i--) stack.push(node.children[i]);
    }
    throw fail;
  },
};

/*
  Console test (compiled-JS form, bare assignments):

    elt = document.querySelector('svg')

    vtables.PathFinderGrammar = {
      _parent: vtables.DOMMeta,
      ['hasD']: (self) => sendNoKw(self, 'key:', 'd'),
      ['anyPathD']: (self) => sendNoKw(self, 'findFirstMatching:', 'hasD'),
    }
    match(vtables.PathFinderGrammar, elt, 'anyPathD')
    // => the `d` attribute string of the first descendant that has one
*/

// ── ChildSetSubstrate ────────────────────────────────────────────────────────
// Cursor: { parent:Element, consumed:Set<Element> }.
// "Match the children of `parent` as an unordered multiset, taking without
// replacement." Each primitive success consumes one child by adding it to
// consumed. Backtracking restores the whole cursor; consumption rolls back
// automatically — cursor-state IS the rollback boundary.
//
// Designed to host abstract/concrete grammar pairs that match notation
// components: e.g. an arrow grammar identifying two heads via a paired
// DOM-rules grammar that tests individual children.
vtables.ChildSetSubstrate = {
  _parent: vtables.OmniMeta,

  ['initialCursor:']: (self, elt) => ({ parent: elt, consumed: new Set() }),

  // consumed.size suffices for many:'s progress guard (monotonic on
  // successful consumption). Full equality for memo needs a stable
  // serialisation (e.g. lazy ids via WeakMap); deferred.
  ['cursorKey:']:     (self, c)   => c.consumed.size,
  // No total order on consumed-sets ⇒ LR dormant.

  // ---- primitives ──────────────────────────────────────────────────────────

  // Consume any unconsumed child (first by document order); return the Element.
  ['anyChild']: (self) => {
    const { parent, consumed } = self.cursor;
    for (const c of parent.children) {
      if (consumed.has(c)) continue;
      self.cursor = { parent, consumed: new Set(consumed).add(c) };
      return c;
    }
    throw fail;
  },

  // Consume an unconsumed child satisfying a JS predicate.
  ['childWhere:']: (self, predFn) => {
    const { parent, consumed } = self.cursor;
    for (const c of parent.children) {
      if (consumed.has(c)) continue;
      if (predFn(c)) {
        self.cursor = { parent, consumed: new Set(consumed).add(c) };
        return c;
      }
    }
    throw fail;
  },

  // The workhorse: consume an unconsumed child for which `ruleName` in
  // `grammar` succeeds. Lends to that grammar with a fresh sub-match at the
  // candidate child; first success consumes that child and returns the
  // foreign rule's match value. This is the cross-substrate join.
  ['childMatching:inGrammar:']: (self, ruleName, grammar) => {
    const { parent, consumed } = self.cursor;
    for (const c of parent.children) {
      if (consumed.has(c)) continue;
      try {
        const v = send(self, 'lend:', grammar, 'input:', c, 'rule:', ruleName);
        self.cursor = { parent, consumed: new Set(consumed).add(c) };
        return v;
      } catch (f) {
        if (f !== fail) throw f;
        // not this one; try next unconsumed child
      }
    }
    throw fail;
  },
};

/*
  Console test (compiled-JS, bare assignments) — demonstrates the cross-grammar
  pattern that AbstractArrow / MathchaArrow will be a specialisation of:

    parentElt = document.querySelector('g')   // a <g> containing mixed children
    // A tiny DOMMeta-side rules grammar: tests a single element.
    vtables.SimpleShapeRules = {
      _parent: vtables.DOMMeta,
      ['circle']: (self) => {
        sendNoKw(self, 'pred:', self.cursor.dict.tagName === 'circle');
        return { kind: 'circle', elt: self.cursor.dict };
      },
    }

    // A ChildSet-side grammar: orchestrates which children to consume.
    vtables.CountCircles = {
      _parent: vtables.ChildSetSubstrate,
      ['circles']: (self) =>
        sendNoKw(self, 'many:', () =>
          sendNoKw(self, 'apply:with:', 'childMatching:inGrammar:',
                   ['circle', vtables.SimpleShapeRules])),
    }

    match(vtables.CountCircles, parentElt, 'circles')
    // => one entry per circle child; rect/text children silently skipped
*/

// Does this receiver's vtable chain define `sel`? (No send — avoids DNU.)
hasRule = (recv, sel) => {
  let vt = recv.vtable;
  vt = typeof vt === 'string' ? vtables[vt] : vt;
  for (; vt; vt = vt._parent) if (vt[sel] !== undefined) return true;
  return false;
};

// ── RegionSubstrate ──────────────────────────────────────────────────────────
// Claim-pruning descent over a DOM region. Like ChildSetSubstrate but searches
// the whole subtree of `scope`, not just direct children — and PRUNES: when an
// element is claimed (or already consumed), its entire subtree is skipped, so a
// claimed node is opaque (the outer notation never sees inside it). This is the
// substrate that `X*` claim-stars run on for region notations (Graph, etc.).
//
// Ported from the classic GraphNotation>>findIn:matching:excluding: (deleted
// with the classic layer, CLEANUP phase 5), with two
// faithful details preserved:
//   • node-opacity: a matched shape's contained subtree is not searched.
//   • the DOM Shape Protocol wrapper-hop: shapes sit inside a wrapper <g>, so a
//     claim on a shape propagates to its wrapper and we skip the wrapper's other
//     children (they belong to the same conceptual node).
//
// Cursor: { scope, consumed:Set<Element>, named }.  cursorKey = consumed.size
// (monotonic ⇒ good enough for the progress guard; unordered ⇒ LR dormant).
// `named` is what Named: has named so far (a linked list, newest first: see
// Named:), on the cursor so that backtracking forgets names it undoes.
vtables.RegionSubstrate = {
  _parent: vtables.OmniMeta,

  ['initialCursor:']: (self, scope) => ({ scope, consumed: new Set() }),
  ['cursorKey:']:     (self, c)     => c.consumed.size,

  // claimMatching: — descend from scope in document order, skipping consumed-or-
  // claimed subtrees; return-and-consume the FIRST element on which the given
  // rule designator succeeds. `fail` when the region is exhausted.
  //
  // The designated vocabulary rule (Box, Arrow, ...) runs THROUGH self — same
  // grammar, same vtable chain — on a TRANSIENT candidate focus. This is the
  // "candidate-focus" compromise: the region cursor temporarily grows a `dict`
  // field pointing at the candidate, so vocabulary rules read self.cursor.dict
  // (DOMMeta-style) while region-scan state (scope, consumed) rides along. The
  // focus is strictly scoped — set, rule applied, restored — and never leaks.
  // Vocabulary rules are thus SIBLINGS in the notation library, overridable via
  // _parent, with no separate grammar and no lending (a rule that genuinely
  // needs full DOMMeta machinery can still lend explicitly).
  ['claimMatching:']: (self, designator) => {
    const quickTest = send(self, 'quickTestFor:', designator);
    return send(self,
      'claimFirst:', (elem) => send(self, 'tryAt:', elem, 'rule:', designator),
      'onExhausted:', () => { throw fail; },
      'piercing:', false,
      'quickTest:', quickTest);
  },

  // Does the designator match at this element? Runs the rule via transient
  // focus; returns {value} or null. Changes nothing.
  ['tryAt:rule:']: (self, elem, designator) => {
    const savedCursor = self.cursor;
    self.cursor = { ...savedCursor, dict: elem };
    try {
      const v = send(self, 'applyRule:', designator);
      self.cursor = savedCursor;
      return { value: v };
    } catch (f) {
      if (f !== fail) throw f;
      self.cursor = savedCursor;
      return null;
    }
  },
  ['matchesAt:rule:']: (self, elem, designator) => !!send(self, 'tryAt:', elem, 'rule:', designator),

  // The cheap CSS pre-filter for a rule named `designator`, from its <Rule>Sel.
  ['quickTestFor:']: (self, designator) => {
    const selRule = (typeof designator === 'string') ? designator + 'Sel' : null;
    const sel = (selRule && hasRule(self, selRule)) ? send(self, 'apply:', selRule) : null;
    return sel ? (e => e.matches(sel)) : null;
  },

  // Every element claimMatching: could claim next or later in this region, in
  // document order: what a run of claims would reach, without claiming any.
  ['unclaimedMatching:']: (self, designator) => {
    const { scope, consumed } = self.cursor;
    const quickTest = send(self, 'quickTestFor:', designator);
    const found = [];
    const search = (elem) => {
      if (consumed.has(elem)) return;   // structural: skip AND prune
      if ((!quickTest || quickTest(elem)) && send(self, 'matchesAt:', elem, 'rule:', designator)) {
        found.push(elem);               // a claim here stops descent, and prunes it
        return;
      }
      for (const child of elem.children) search(child);
    };
    search(scope);
    return found;
  },

  // claimFirst:onExhausted:piercing:quickTest — the shared claim core. Descends the
  // region in document order. `test(elem)` returns a truthy { value } to
  // claim-here-and-stop-descent, or null to keep searching. On a claim:
  // wrapper-hops (consumes the element AND its DOM Shape Protocol wrapper root)
  // and returns test's value. On exhaustion: calls onExhausted (throw fail for
  // a required claim; return null for an optional one). quickTest is e.g. CSS selector
  //
  // `piercing` splits the two jobs opacity was doing with one mechanism:
  //   • false (STRUCTURAL, default use): a consumed element is skipped AND its
  //     whole subtree pruned — node-opacity, so an arrow inside a claimed box is
  //     never seen as an outer-graph edge.
  //   • true (ATTACHMENT): a consumed element is skipped as a CANDIDATE (can't
  //     re-claim it) but we still DESCEND into it — so a name-text inside a
  //     claimed box is reachable. The curtain lifts for looking, not for taking.
  ['claimFirst:onExhausted:piercing:quickTest:']: (self, test, onExhausted, piercing, quickTest) => {
    const { scope, consumed } = self.cursor;

    const search = (elem) => {
      const claimed = consumed.has(elem);
      if (claimed && !piercing) return null; // structural: skip AND prune
      if (!claimed && (!quickTest || quickTest(elem))) {   // cheap reject, no throw
        const hit = test(elem);
        if (hit) return { elem, value: hit.value };
      }
      for (const child of elem.children) {
        const found = search(child);
        if (found) return found;
      }
      return null;
    };

    const found = search(scope);
    if (!found) return onExhausted();

    // Wrapper-hop: consume the found element AND its wrapper root.
    const root = send(found.elem, 'localRoot');
    const nextConsumed = new Set(consumed).add(found.elem);
    if (root && root !== found.elem) nextConsumed.add(root);
    self.cursor = { scope, consumed: nextConsumed, named: self.cursor.named };

    return found.value;
  },
};

// What any notation's results understand. `start` runs the app the diagram
// describes; by default there is nothing to run.
//   send(semantics, 'start')
vtables.NotationResults = {
  ['start']: (self) => { console.log('Nothing to start.'); },
};

// ── NotationGrammar ──────────────────────────────────────────────────────────
// Shared machinery for any notation parsed from a region: proximity naming,
// tolerances, and the contract's vocabulary defaults. Sits between the
// substrate (cursor + claim primitives) and concrete notations.
vtables.NotationGrammar = {
  _parent: vtables.RegionSubstrate,

  // Read the whole diagram into the console global `semantics` (and answer it).
  ['fromDocument']: (self) => {
    window.semantics = send(self, 'resultsFrom:', send(self, 'fromRegion:', svg_parent));
    return semantics;
  },
  ['fromRegion:']: (self, scope) => match(self.vtable, scope, 'Root'), // May override

  // What a parse result understands (PRINCIPLES Decision 5): `start`, plus
  // whatever the notation adds. A result that is already an object with its
  // own vtable (AnimationNotation's controller) keeps it; a plain table or
  // object gets this one, as a hidden property, so listing it shows only data.
  ['resultsVtable']: () => 'NotationResults',
  ['resultsFrom:']: (self, result) => {
    if (result && typeof result === 'object' && !('vtable' in result))
      Object.defineProperty(result, 'vtable', {
        value: send(self, 'resultsVtable'), enumerable: false, writable: true, configurable: true });
    return result;
  },

  // ---- Named: decorator combinator ----------------------------------------
  // Named(inner): claim the inner thing, then claim the label it is given by
  // closest-first pairing (PRINCIPLES Decision 7): among the unclaimed things
  // `inner` matches and the unclaimed labels, the tightest label-thing pair is
  // settled first, then the next, and so on. File order plays no part, and
  // shapes `inner` doesn't match never compete. TOTAL and OPTIONAL: a thing
  // left without a label gets name: null (still wrapped). Passed as a
  // designator via the thunk
  //   (self) => send(self, 'Named:', 'Box')
  // The label is CLAIMED (consumed): a label names at most one thing.
  // A labelled thing whose rule is given by name is also recorded on the
  // cursor, with its label and that rule: what the region names (CLEANUP fire
  // 21), which DefaultMetaNotation collects into the region's dictionary.
  ['Named:']: (self, inner) => {
    const rivals = send(self, 'unclaimedMatching:', inner);    // captured before the claim
    const thing  = send(self, 'claimMatching:', inner);        // inner claims at region level
    const label  = send(self, 'closestLabelFor:', thing, 'among:', rivals,
                          'from:', send(self, 'unclaimedLabels'));
    if (label) send(self, 'claimElement:', label);
    const name = label ? label.dataset.string : null;
    if (name !== null && typeof inner === 'string')
      self.cursor = { ...self.cursor,
        named: { name, rule: inner, thing, rest: self.cursor.named } };
    return { vtable: 'NamedThing', name, inner: thing };
  },

  // Every unclaimed Label in the region, looking inside claimed boxes too (the
  // curtain lifts for looking, not for taking).
  ['unclaimedLabels']: (self) => {
    const { scope, consumed } = self.cursor;
    const sel = hasRule(self, 'LabelSel') ? send(self, 'LabelSel') : '*';
    return [...scope.querySelectorAll(sel)]
      .filter(e => !consumed.has(e) && send(self, 'matchesAt:', e, 'rule:', 'Label'));
  },

  // Closest-first pairing of `labels` with `things` (which include `thing`):
  // the label `thing` ends up with, or null. A label can go to a thing only if
  // it isName:for: it. Only the cluster of things and labels linked to `thing`
  // through such pairs can affect the answer, so only that is paired. Equal
  // distances go in reading order.
  ['closestLabelFor:among:from:']: (self, thing, things, labels) => {
    const memo = new Map();   // label -> (thing -> fits?)
    const fits = (l, t) => {
      if (!memo.has(l)) memo.set(l, new Map());
      const m = memo.get(l);
      if (!m.has(t)) m.set(t, send(self, 'isName:', l, 'for:', t));
      return m.get(t);
    };
    const cThings = [thing], cLabels = [];
    for (let i = 0, j = 0; i < cThings.length || j < cLabels.length; ) {
      for (; i < cThings.length; i++)
        for (const l of labels) if (!cLabels.includes(l) && fits(l, cThings[i])) cLabels.push(l);
      for (; j < cLabels.length; j++)
        for (const t of things) if (!cThings.includes(t) && fits(cLabels[j], t)) cThings.push(t);
    }
    const order = new Map(inReadingOrder([...cLabels, ...cThings]).map((e, k) => [e, k]));
    const pairs = [];
    for (const t of cThings) for (const l of cLabels)
      if (fits(l, t)) pairs.push({ t, l, d: send(t, 'signedDistanceTo:', l) });
    pairs.sort((p, q) => p.d - q.d || order.get(p.l) - order.get(q.l) || order.get(p.t) - order.get(q.t));
    const usedT = new Set(), usedL = new Set();
    for (const { t, l } of pairs) {
      if (usedT.has(t) || usedL.has(l)) continue;
      if (t === thing) return l;
      usedT.add(t); usedL.add(l);
    }
    return null;
  },

  // Consume one known element (and its wrapper), as a claim would.
  ['claimElement:']: (self, elem) => send(self,
    'claimFirst:', (e) => (e === elem ? { value: e } : null),
    'onExhausted:', () => { throw fail; },
    'piercing:', true,
    'quickTest:', null),

  // candidate is Near thing iff thing's boundary is within epsilon of the
  // candidate's closest point to thing. signedDistanceToPt: is <0 inside,
  // so `<= epsilon` also accepts a candidate point sitting inside thing.
  // TODO: reuse this for connectors, not just names?
  ['isNear:to:']: (self, candidate, thing) => {
    const sd = send(thing, 'signedDistanceTo:', candidate); // order matters...!
    return 0 <= sd && sd <= send(self, 'nameEpsilon');
  },

  // Could a text in this notation also be a graph vertex? When false, a text
  // near a connector is unambiguously its name and no incidence test is needed.
  ['textsCanBeVertices']: () => false,

  // A name-text must be Near `thing` — and for CONNECTORS, must not be one of
  // the vertices at its endpoints (those positions host what it connects to).
  ['isName:for:']: (self, text, thing) => {
    if (!send(self, 'isNear:', text, 'to:', thing)) return false;
    if (thing.matches('.connector-wrapper')
        && send(self, 'textsCanBeVertices')
        && send(thing, 'isIncidentOn:', text)) return false;
    return true;
  },

  // ---- Near / epsilon: overridable proximity, locally quantifiable ---------
  // A context can override `epsilon` (or `Near:of:` wholesale) to tune snapping.
  ['nameEpsilon']:           () => 20,
  ['connectToShapeEpsilon']: () => 3,
  ['connectToTextEpsilon']:  () => 15,

  // Attachment tolerance depends on what's being attached to.
  ['epsilonFor:']: (self, elt) =>
    elt.classList.contains('text-wrapper') ? send(self, 'connectToTextEpsilon')
                                           : send(self, 'connectToShapeEpsilon'),
  
  // Claim every unconsumed element matching focus-rule `rule` whose distance
  // to `anchor` is within eps. Satellite pattern: markers-on-path, wheels-
  // near-body, (cf. Named:). Returns the claimed list (possibly empty).
  ['claimAll:near:within:']: (self, rule, anchor, eps) => {
    const selRule = rule + 'Sel';
    const sel = hasRule(self, selRule) ? send(self, 'apply:', selRule) : null;
    return send(self, 'many:', () => send(self, 'claimFirst:', (elem) => {
      if (send(anchor, 'signedDistanceTo:', elem) > eps) return null;
      const saved = self.cursor;
      self.cursor = { ...saved, dict: elem };
      try { const v = send(self, 'applyRule:', rule); self.cursor = saved; return { value: v }; }
      catch (f) { if (f !== fail) throw f; self.cursor = saved; return null; }
    }, 'onExhausted:', () => { throw fail; },
       'piercing:', false,
       'quickTest:', sel ? (e => e.matches(sel)) : null));
  },

  // Contract vocabulary — the normalised DOM's own primitives, overridable.
  // (Default) Label = a text paragraph in Text Canonical Form
  ['LabelSel']: () => 'g.text-wrapper',
  ['Label']: (self) => {
    const elt = self.cursor.dict;
    send(self, 'pred:', elt.matches(send(self, 'LabelSel')));
    return elt;
  },

  ['ShapeSel']: () => '.boundary-shape',
  ['Shape']: (self) => {
    const elt = self.cursor.dict;
    send(self, 'pred:', elt.matches(send(self, 'ShapeSel')));
    return elt;
  },
  // Two Shapes are alike when they have the same outline and style (for ≈Shape).
  ['ShapeLike']: () => similarShapes,

  // ---- ≈X: resemblance to a drawn definition (CLEANUP fire 21) -------------
  // A focus rule: the shape in focus is an X by X's own syntax, and resembles
  // one of the things that a region around it named as an X (by Named: with
  // rule X); it takes that thing's label. Use it as send(self, 'Resembling:', 'Shape'),
  // or as a designator (self) => send(self, 'Resembling:', 'Zone'). Resemblance is X's
  // own <X>Like test, from the notation of the region that named the things:
  //   ['ZoneLike']: () => similarStyles
  // Answers a NamedThing (name: the label, inner: the focus); fails if nothing
  // resembles it. The regions around it are found by drawing containment, the
  // nearest scope first, and parsed if they haven't been yet (see regionNaming).
  // If no region around it names Xs, that is a diagram error, thrown, so the
  // region being parsed fails and is reported.
  ['Resembling:']: (self, rule) => {
    const elt = self.cursor.dict;
    send(self, 'apply:', rule);
    const { region, things } = regionNaming(elt, rule);
    const likeRule = rule + 'Like';
    if (!hasRule(region.notation, likeRule))
      throw new Error(vtableName(region.notation.vtable) + ' has no ' + likeRule
        + ', so it cannot tell what resembles a ' + rule);
    const like = send(region.notation, 'apply:', likeRule);
    const hit = things.find(t => like(t.thing, elt));
    send(self, 'pred:', hit !== undefined);
    return { vtable: 'NamedThing', name: hit.name, inner: elt };
  },

  ['ConnectorSel']: () => 'g.connector-wrapper',
  ['Connector']:    (self) => {
    const elt = self.cursor.dict;
    send(self, 'pred:', elt.matches(send(self, 'ConnectorSel')));
    return elt;
  },

  // BoxShape = a rect in Closed Canonical Form (focus rule)
  ['BoxShapeSel']: () => 'rect.boundary-shape',
  ['BoxShape']: (self) => {
    const elt = self.cursor.dict;
    send(self, 'pred:', elt.matches(send(self, 'BoxShapeSel')));
    return elt;
  },

  // Box(inner) — claim a box shape, then parse its interior as a fresh region.
  // The claim prunes the box's subtree from the outer parse, so outer rules
  // can't see inside; the lend gives `inner` its own scope and consumed-set.
  ['Box:']: (self, inner) => {
    const box = send(self, 'claimMatching:', 'BoxShape');
    return send(self, 'lend:', self.vtable, 'input:', send(box, 'interior'), 'rule:', inner);
  },

  // Graph(V,E) = E* V*
  ['GraphWithVertices:andEdges:']: (self, vertexRule, edgeRule) => {
    const es = send(self, 'many:', () => send(self, 'applyClaiming:', edgeRule)); 
    const vs = send(self, 'many:', () => send(self, 'applyClaiming:', vertexRule));
    return { vtable: 'GraphObject',
             nodes: vs, edges: es,
             epsilonFor: e => send(self, 'epsilonFor:', e) }; // HACK TODO inherit
  },

  // plain name ⇒ claim it (leaf classifier); thunk ⇒ trust it to claim itself
  ['applyClaiming:']: (self, designator) =>
    (typeof designator === 'function')
      ? designator(self)                       // Named(Box) — self-claiming
      : send(self, 'claimMatching:', designator),      // 'Box' — wrap as leaf classifier

  // BiGraph(from, via, to) — edge-driven bipartite graph.
  // Claims every `via` connector; for each, resolves its origin against `from`
  // and its target against `to` by endpoint hit-test. Endpoints are REFERENCED,
  // not claimed: several edges may share a vertex, and `to` is typically
  // unscannable. Returns [{ edge, from, to }].
  // Only DIRECTED connectors can be `via` edges: a symmetric one (no heads, or
  // two) has no origin or target, so it doesn't match and is left for other
  // rules (PRINCIPLES Decision 4). A self-claiming `via` thunk must check this
  // itself. (The wrapper loses `via`'s Sel pre-filter; the rule still runs it.)
  ['BiGraphFrom:via:to:']: (self, fromRule, viaRule, toRule) => {
    const directedVia = (m) => {
      const v = send(m, 'applyRule:', viaRule);
      send(m, 'pred:', send(m.cursor.dict, 'isDirected'));
      return v;
    };
    const claimVia = (typeof viaRule === 'function')
      ? () => viaRule(self)
      : () => send(self, 'claimMatching:', directedVia);
    const edges = send(self, 'many:', claimVia);
    return edges.map(e => {
      const [op, tp] = send(e, 'endpoints');
      return { edge: e,
               from: send(self, 'elementAt:', op, 'matching:', fromRule),
               to:   send(self, 'elementAt:', tp, 'matching:', toRule) };
    });
  },

  // The element within connectToShapeEpsilon of `pt` satisfying focus rule `rule`.
  // Does NOT claim. Skips consumed elements — which excludes the connectors
  // themselves (each sits at distance 0 from its own endpoints).
  ['elementAt:matching:']: (self, pt, rule) => {
    const selRule = (typeof rule === 'string') ? rule + 'Sel' : null;
    const sel = (selRule && hasRule(self, selRule)) ? send(self, 'apply:', selRule) : '*';
    const saved = self.cursor;
    const hits = [];
    for (const c of saved.scope.querySelectorAll(sel)) {
      if (saved.consumed.has(c)) continue;
      if (send(c, 'signedDistanceToPt:', pt) > send(self, 'epsilonFor:', c)) continue;
      hits.push(c);
    }
    // Containment is treeified ⇒ the DEEPEST hit is the tightest one.
    hits.sort((a, b) => depthOf(b) - depthOf(a));
    for (const c of hits) {
      self.cursor = { ...saved, dict: c };
      try { const v = send(self, 'applyRule:', rule); self.cursor = saved; return v; }
      catch (f) { if (f !== fail) throw f; self.cursor = saved; }
    }
    return null;
  },

  // Any — matches whatever it's focused on. Narrowed by AnySel to contract
  // primitives, since '*' would hit <g>s that can't answer signedDistanceToPt:.
  ['AnySel']: () => '.boundary-shape, g.text-wrapper',
  ['Any']: (self) => self.cursor.dict,
};

// The runtime object the Graph combinator produces. Eager sets (nodes, edges)
// already bound; connection resolution is lazy per edge and cached. This is the
// "semantic face" of the notation — distinct from the grammar face above.
vtables['GraphObject'] = {
  // The innermost node at pt, within the notation's tolerance (PRINCIPLES
  // Decision 11's rule, over this graph's nodes only); null if none.
  ['nodeAt:']: (self, pt) => {
    const nodeOf = new Map(self.nodes.map(n => [domOf(n), n]));
    const hit = thingsAt(pt, [...nodeOf.keys()], e => self.epsilonFor(e))[0];
    return hit ? nodeOf.get(hit) : null;
  },

  // The nodes an edge's ends touch (null where none), origin first when the
  // edge is a directed connector. An edge that is a connector's shaft answers
  // for its whole connector, so the arrowhead decides the order. Also what a
  // connector drawn in this graph's region answers to `connections`.
  ['connectionsOf:']: (self, edge) =>
    send(edgeConnector(edge), 'endpoints').map(pt => send(self, 'nodeAt:', pt)),
};

// The connector an edge is drawn with: its g.connector-wrapper, or the edge's
// own element when it isn't part of one.
edgeConnector = (edge) => {
  const el = domOf(edge);
  return el.closest('g.connector-wrapper') || el;
};

// What a BoxGraph's results understand, besides the graph's own messages.
vtables.BoxGraphResults = {
  _parent: vtables.GraphObject,

  // The graph as linked JS objects: one per box, { name }, plus a property for
  // each named arrow leaving it, holding the object of the box it points to.
  // Unnamed boxes are called anon1, anon2, ... in reading order; boxes with
  // one name share one object; unnamed arrows are left out. A named arrow
  // must have one head and touch a box at each end.
  //   objs = send(semantics, 'asJSOG');  objs.A.foo === objs.B
  ['asJSOG']: (self) => {
    let anon = 0;
    const nameOf = new Map(); // drawn box -> name
    inReadingOrder(self.nodes, domOf).forEach(n => nameOf.set(domOf(n), n.name ?? 'anon' + ++anon));
    const objs = {};
    nameOf.forEach(name => objs[name] = { name });
    for (const edge of self.edges) {
      if (edge.name === null) continue;
      if (!send(edgeConnector(edge), 'isDirected'))
        throw new Error('asJSOG: arrow "' + edge.name + '" needs one head, to say which way it points');
      const [from, to] = send(self, 'connectionsOf:', edge);
      if (!from || !to)
        throw new Error('asJSOG: arrow "' + edge.name + '" must touch a box at each end');
      objs[nameOf.get(domOf(from))][edge.name] = objs[nameOf.get(domOf(to))];
    }
    return objs;
  },
};

// NamedThing: a decorated node/edge carrying an optional name. Answers `name`;
// forwards everything else to the inner thing (which itself forwards to its DOM).
vtables['NamedThing'] = {
  ['name']: (self) => self.name,
  ['doesNotUnderstand:']: (self, [sel, ...args]) => sendNoKw(self.inner, sel, ...args),
};

// The drawn element behind a thing, looking through NamedThing wrappers.
domOf = (thing) => {
  while (thing && !(thing instanceof Element)) thing = thing.inner;
  return thing;
};

// ── DefaultMetaNotation ──────────────────────────────────────────────────────
// How a diagram says which notation reads which part of it (PRINCIPLES
// Decision 5). A box titled `TITLE (:Name)` (the title text just outside the
// box) has its interior parsed by Name, and the result is filed under TITLE:
//   semantics = send({vtable: 'DefaultMetaNotation'}, 'fromRegion:', svg_parent)
//   semantics['MOVES - REGULAR']        // that region's result
// Name is a rule of this notation if it has one (so a notation built on this
// one titles regions with its own rules), else a notation. Untitled boxes are
// looked through, so titled boxes drawn on a page-sized background box are
// still found; a titled box is opaque (its own notation reads inside it).
// Regions are parsed in reading order (top to bottom, then left to right),
// except that a region another one needs is parsed when first needed
// (`resultOfRegion:`, ≈X; CLEANUP fire 21). Diagram errors are reported in the
// console, in reading order, and the region is skipped: a title with nothing
// before `(:Name)`, two regions with one title, a Name that is neither a rule
// nor a notation, and a region its Name can't parse. So are the ≈X lookup's
// errors found once all have parsed (checkLookupsIn:).
vtables.DefaultMetaNotation = {
  _parent: vtables.NotationGrammar,

  ['fromRegion:']: (self, scope) => {
    self.errors = [];
    const regions = send(self, 'orderRegions:', match(self.vtable, scope, 'TitledRegions') || []);
    send(self, 'registerRegions:', regions, 'in:', scope);
    const results = send(self, 'parseRegions:', regions);
    send(self, 'checkLookupsIn:', scope);
    send(self, 'announceErrorsAbout:', regions);
    return results;
  },

  // The diagram errors, in the reading order of their regions (a region parsed
  // early because another needed it is reported in its place), to the console.
  ['announceErrorsAbout:']: (self, regions) => {
    const place = (e) => regions.indexOf(e.region);
    self.errors.sort((a, b) => place(a) - place(b));   // stable: a region's own errors keep their order
    for (const e of self.errors) console.error(e.message, e.region.box);
  },

  // Once every region has parsed: the two diagram errors a ≈X lookup can't see
  // while it runs (CLEANUP fire 21), because it stops at the first region that
  // names Xs and steps past regions still being parsed.
  //   - Two regions in one scope both name Xs: reported on the later one.
  //   - A region stepped past names Xs: it needed them itself, through the
  //     region that looked them up, so the regions need each other in a loop.
  // Reported only; results already made stand.
  ['checkLookupsIn:']: (self, scope) => {
    const { regions, lookups } = regionScopes.get(scope);
    const names = (r, rule) => r.namedThings !== undefined && r.namedThings.some(t => t.rule === rule);
    const reported = new Set();
    const reportOnce = (key, message, r) => {
      if (reported.has(key)) return;
      reported.add(key);
      send(self, 'report:', message, 'region:', r);
    };
    for (const { rule, asker, skipped } of lookups) {
      const namers = regions.filter(r => r.problem === null && names(r, rule));
      for (const r of namers.slice(1))
        reportOnce('two ' + rule + ' ' + describeTitle(r.text),
          'names things as ' + rule + ', as does region ' + describeTitle(namers[0].text)
          + ', so ≈' + rule + ' cannot tell which to use', r);
      for (const r of skipped.filter(r => names(r, rule)))
        reportOnce('loop ' + rule + ' ' + describeTitle(r.text),
          'names things as ' + rule + ', but region ' + (asker ? describeTitle(asker.text) : '?')
          + ' needed them while it was still being parsed: the regions need each other in a loop', r);
    }
  },

  // Before any region parses, each becomes a record (see regionRecords below)
  // that any parse inside `scope` can find by containment, so a region can be
  // parsed when another first needs it. A region that can't be parsed at all
  // (no title, or a title used twice) carries the reason in `problem`.
  ['registerRegions:in:']: (self, regions, scope) => {
    const count = {};
    regions.forEach(r => { if (r.title !== null) count[r.title] = (count[r.title] || 0) + 1; });
    for (const r of regions) {
      r.notation = self;
      r.namedThings = undefined;
      r.interior = send(r.box, 'interior');
      r.state = 'unparsed';
      r.problem =
          r.title === null ? 'has no title before (:' + r.name + '); a whole-diagram title must not be next to a box'
        : count[r.title] > 1 ? 'is used by ' + count[r.title] + ' regions'
        : null;
      regionRecords.set(r.interior, r);
    }
    regionScopes.set(scope, { regions, lookups: [] });
  },

  // TitledRegions = TitledRegion*. Each is { box, text, title, name }; title is
  // null when the text is just `(:Name)`.
  ['TitledRegions']: (self) => send(self, 'many:', () => send(self, 'TitledRegion')),
  ['TitledRegion']: (self) => {
    const region = send(self, 'claimMatching:', 'TitledBox'); // claims the box: its inside is pruned
    send(self, 'claimElement:', region.text);                 // and its title, so nothing reuses it
    return region;
  },

  // Focus rule: a region shape with an unclaimed title text near it. A shape
  // with no title fails here, so the search descends into it instead.
  ['TitledBoxSel']: (self) => send(self, 'BoxShapeSel'),
  ['TitledBox']: (self) => {
    const box = self.cursor.dict;
    send(self, 'pred:', box.matches(send(self, 'TitledBoxSel')));
    const text = send(self, 'titleTextNear:', box);
    send(self, 'pred:', text !== null);
    const [, title, name] = send(self, 'parseTitle:', text.dataset.string);
    return { box, text, title: title === '' ? null : title, name };
  },

  // `TITLE (:Name)` => [whole, TITLE, Name], TITLE possibly ''; null if not a title.
  ['parseTitle:']: (self, s) => (s || '').match(/^\s*(.*?)\s*\(:(\w+)\)\s*$/),

  // The title text `box` is given, or null: titles are paired closest first
  // with the region shapes still in play, like Named:'s labels (PRINCIPLES
  // Decision 7). Looks inside claimed boxes too, like Named:'s label search.
  ['titleTextNear:']: (self, box) => {
    const titles = send(self, 'unclaimedLabels').filter(t => send(self, 'parseTitle:', t.dataset.string));
    return send(self, 'closestLabelFor:', box, 'among:', send(self, 'unclaimedRegionShapes'), 'from:', titles);
  },

  // Region shapes the TitledRegions search can still reach: any not inside a
  // claimed (titled) region. Untitled boxes are looked through, so nesting in
  // them doesn't hide a shape.
  ['unclaimedRegionShapes']: (self) => {
    const { scope, consumed } = self.cursor;
    const reachable = (e) => {
      for (; e && e !== scope; e = e.parentElement) if (consumed.has(e)) return false;
      return true;
    };
    return [...scope.querySelectorAll(send(self, 'TitledBoxSel'))].filter(reachable);
  },

  // The order regions are parsed and reported in: reading order. Regions that
  // depend on each other need no order of their own (≈X; CLEANUP fire 21).
  ['orderRegions:']: (self, regions) => inReadingOrder(regions, r => r.box),

  ['parseRegions:']: (self, regions) => {
    const results = {};
    for (const r of regions) {
      if (r.problem !== null) { send(self, 'report:', r.problem, 'region:', r); continue; }
      const result = send(self, 'resultOfRegion:', r);
      if (result !== undefined) results[r.title] = result;
    }
    return results;
  },

  // A region's result, parsing it the first time it is asked for: by the loop
  // in parseRegions:, or earlier by another region that needs it. undefined if
  // it can't be parsed or failed (reported once). Asking for a region while it
  // is being parsed means the regions need each other in a loop: an error,
  // thrown to whatever asked, which then fails and is reported.
  ['resultOfRegion:']: (self, r) => {
    if (r.problem !== null || r.state === 'failed') return undefined;
    if (r.state === 'parsed') return r.result;
    if (r.state === 'parsing')
      throw new Error('it needs region ' + describeTitle(r.text) + ', which is still being parsed: the regions need each other in a loop');
    r.state = 'parsing';
    const result = send(self, 'parseRegion:', r);
    r.state = result === undefined ? 'failed' : 'parsed';
    r.result = result;
    return result;
  },

  // Rule of this notation first, then a notation; undefined (reported) on
  // failure. A rule's parse also leaves what the region named: r.namedThings,
  // each { name, thing, rule } in the order named, and r.named, the region's
  // dictionary from each label to the things it names ({ thing, rule }).
  ['parseRegion:']: (self, r) => {
    const interior = r.interior;
    let result;
    try {
      if (hasRule(self, r.name)) {
        const run = runMatch(self.vtable, interior, r.name);
        result = run.result === MATCH_FAILED ? null : run.result;
        if (result !== null) {
          r.namedThings = namedThings(run.m.cursor.named);
          r.named = namedDictionary(r.namedThings);
        }
      }
      else if (isNotation(vtables[r.name])) {
        const notation = { vtable: r.name };
        result = send(notation, 'resultsFrom:', send(notation, 'fromRegion:', interior));
      }
      else {
        send(self, 'report:', 'names ' + r.name + ', which is neither a rule of ' + vtableName(self.vtable) + ' nor a notation', 'region:', r);
        return undefined;
      }
    } catch (e) {
      const why = Array.isArray(e) && e[1] === " didn't understand: "
        ? vtableName(e[0].vtable) + " didn't understand " + e[2] : String(e);
      send(self, 'report:', 'failed while parsing: ' + why, 'region:', r);
      return undefined;
    }
    if (result === null || result === MATCH_FAILED) {
      send(self, 'report:', 'does not parse as ' + r.name, 'region:', r);
      return undefined;
    }
    return result;
  },

  // Title texts that aren't the title of any region shape: the page titles,
  // each naming the whole diagram's notation (there should be at most one).
  ['pageTitlesIn:']: (self, scope) => {
    const regions = [...scope.querySelectorAll(send(self, 'TitledBoxSel'))];
    return [...scope.querySelectorAll(send(self, 'LabelSel'))]
      .filter(t => send(self, 'parseTitle:', t.dataset.string))
      .filter(t => !regions.some(box => send(self, 'isName:', t, 'for:', box)));
  },

  ['resultsVtable']: () => 'MetaNotationResults',

  ['report:region:']: (self, message, r) => {
    const full = 'Region title ' + describeTitle(r.text) + ' ' + message;
    self.errors.push({ message: full, region: r });   // to the console at the end
  },
};

// `send(semantics, 'start')` on a table of titled regions starts each region,
// in the order they were parsed.
vtables.MetaNotationResults = {
  _parent: vtables.NotationResults,
  ['start']: (self) => {
    for (const result of Object.values(self))
      if (result && hasRule(result, 'start')) send(result, 'start');
  },
};

// The titled regions DefaultMetaNotation found, as records { box, text, title,
// name, notation, interior, state, problem, result, namedThings, named }: by
// interior in regionRecords, and by the scope they were found in (the element
// the meta-notation parsed) in regionScopes, as { regions, lookups }, regions in
// reading order, lookups the ≈X lookups made there. state is unparsed, parsing, parsed or
// failed. So a parse can find the regions around what it is reading by drawing
// containment (regionsAround; CLEANUP fires 21 and 25). Caches of the parse
// (PRINCIPLES Decision 6), never the document; the latest parse of a scope wins.
regionRecords = new WeakMap();
regionScopes = new WeakMap();

// What a region's parse named, from the linked list Named: left on the cursor
// (newest first): each { name, thing, rule }, in the order named.
namedThings = (named) => {
  const things = [];
  for (let n = named; n; n = n.rest) things.unshift({ name: n.name, thing: n.thing, rule: n.rule });
  return things;
};

// A region's dictionary: a Map from each label to the things it names, in the
// order they were named, each as { thing, rule }.
namedDictionary = (things) => {
  const dict = new Map();
  for (const { name, rule, thing } of things) {
    if (!dict.has(name)) dict.set(name, []);
    dict.get(name).push({ thing, rule });
  }
  return dict;
};

// The nearest region around `el` that names things as `rule` (CLEANUP fire 21),
// with those things: { region, things }, things each { name, thing, rule } in
// the order named. Scopes are searched from the innermost out, by drawing
// containment; within one, regions in reading order. A region not yet parsed is
// parsed now; one still being parsed is stepped past (it may be the one asking,
// or waiting on it), and checkLookupsIn: reports it later if it names such
// things after all. Throws a diagram error if no region around `el` does. (In
// a loop whose naming region fails, it fails with this error too, and is
// reported, so the error shows up where the names should come from.)
regionNaming = (el, rule) => {
  const levels = regionsAround(el);
  const asker = levels.find(l => l.region !== null)?.region ?? null;
  for (const { scope } of levels) {
    if (scope === null) continue;
    const skipped = [];
    let found = null;
    for (const r of scope.regions) {
      if (r.problem !== null) continue;
      if (r.state === 'parsing') { skipped.push(r); continue; }
      send(r.notation, 'resultOfRegion:', r);
      const things = (r.namedThings || []).filter(t => t.rule === rule);
      if (things.length > 0) { found = { region: r, things }; break; }
    }
    // One entry per rule and asker (≈X runs once per candidate shape).
    const seen = scope.lookups.find(l => l.rule === rule && l.asker === asker);
    if (seen) seen.skipped = [...new Set([...seen.skipped, ...skipped])];
    else scope.lookups.push({ rule, asker, skipped });
    if (found) return found;
  }
  throw new Error('it needs things named as ' + rule + ' (for ≈' + rule
    + '), and no region around it names any');
};

// The regions around `el`, by drawing containment (CLEANUP.md fire 25): one
// level per ancestor of `el` (itself included) that has any, nearest first, as
// { region, scope }. region is the titled region `el` is drawn inside at that
// level (whose interior the ancestor is), or null; scope is the regions
// DefaultMetaNotation found there, { regions, lookups } (see regionScopes), or
// null. Each region-contextual lookup walks these levels outward and takes what
// it needs: questions about meaning ask the regions (resultAnswering), ≈X the
// scopes (regionNaming).
regionsAround = (el) => {
  const levels = [];
  for (let a = el; a; a = a.parentElement) {
    const region = regionRecords.get(a) ?? null;
    const scope = regionScopes.get(a) ?? null;
    if (region !== null || scope !== null) levels.push({ region, scope });
  }
  return levels;
};

// The result of the notation in force where `el` is drawn that answers
// `selector` (PRINCIPLES Decision 11; CLEANUP.md fire 25): each titled region
// around `el`, nearest first, asked through its result's whole vtable chain,
// then the whole diagram's result (`semantics`). A region that hasn't parsed,
// or failed to, is passed by. null if none answers (before the parse, none
// does), and the caller falls back to the background context.
//   resultAnswering($0, 'connectionsOf:')
resultAnswering = (el, selector) => {
  const answers = (result) => result !== undefined && result !== null && hasRule(result, selector);
  for (const { region } of regionsAround(el))
    if (region !== null && region.state === 'parsed' && answers(region.result)) return region.result;
  return answers(window.semantics) ? window.semantics : null;
};

// `"TITLE (:Name)" at x,y`, for error messages.
describeTitle = (text) => {
  const b = text.getBBox();
  return '"' + text.dataset.string + '" at ' + Math.round(b.x) + ',' + Math.round(b.y);
};

// init()'s last step (PRINCIPLES Decision 5): read the diagram with its
// notation into `semantics`. The notation is the one named by the page title,
// a `(:Name)` text that isn't the title of a region; with no page title it is
// DefaultMetaNotation. Changes nothing visible. Two page titles, or one naming
// no notation, are reported, and `semantics` is left null.
parseDiagram = () => {
  window.semantics = null;
  const meta = { vtable: 'DefaultMetaNotation' };
  const titles = send(meta, 'pageTitlesIn:', svg_parent);
  if (titles.length > 1) {
    titles.forEach(t => console.error('Page title ' + describeTitle(t) + ' is one of '
      + titles.length + ' page titles; the diagram is not parsed', t));
    return null;
  }
  const name = titles.length ? send(meta, 'parseTitle:', titles[0].dataset.string)[2] : 'DefaultMetaNotation';
  if (!isNotation(vtables[name])) {
    console.error('Page title ' + describeTitle(titles[0]) + ' names ' + name
      + ', which is not a notation; the diagram is not parsed', titles[0]);
    return null;
  }
  return send({ vtable: name }, 'fromDocument');
};

// Is this vtable a notation, i.e. does its _parent chain reach NotationGrammar?
isNotation = (vt) => {
  for (; vt; vt = vt._parent) if (vt === vtables.NotationGrammar) return true;
  return false;
};

// A vtable's name, given the name or the vtable itself.
vtableName = (vt) => typeof vt === 'string' ? vt : Object.keys(vtables).find(k => vtables[k] === vt);

// BoxGraph: boxes and arrows, each optionally named (boxGraph-example.svg).
//   bg = match(vtables.BoxGraph, regionElt, 'Root')
vtables.BoxGraph = {
  _parent: vtables.NotationGrammar,

  // notation: boxes (optionally named) as vertices, arrows (optionally named)
  // as edges. Named(_) is passed as a thunk designator so it decorates at the
  // region level (its name-search needs the region cursor, not a candidate focus).
  // Root = BoxGraph, so a region titled `(:BoxGraph)` parses as one.
  ['Root']: (self) => {
    const graph = send(self, 'BoxGraph');
    graph.vtable = 'BoxGraphResults';
    return graph;
  },

  // BoxGraph = Graph(Named(Box), Named(Arrow))
  ['BoxGraph']: (self) => send(self, 'GraphWithVertices:', (self) => send(self, 'Named:', 'Box'),
                                'andEdges:', (self) => send(self, 'Named:', 'Arrow')),

  // Mathcha vocabulary leaves (run on a transient candidate focus: self.cursor.dict).

  // Box = <rect>
  ['Box']: (self) => {
    const elt = self.cursor.dict;
    send(self, 'pred:', elt.tagName === 'rect' && elt.style.stroke === 'rgb(0, 0, 0)'); // only black rects are boxes (Decision 7), so only they compete for names
    return elt;
  },

  // Arrow = <polyline|line> | <path> which isClosed, !isArrowhead
  ['Arrow']: (self) => {
    const elt = self.cursor.dict;
    send(self, 'pred:', ['polyline','line'].includes(elt.tagName) || (elt.tagName === 'path' && !send(elt, 'isClosed') && !send(elt, 'isArrowhead')));
    return elt;
  },
};

// ── MagicRedNotation ─────────────────────────────────────────────────────────
// Setup scaffolding (PRINCIPLES Decision 3), read as a notation. A rect stroked
// exactly MAGIC_RED is a magic-red box:
//   • ID box: its only text is `#name`. The name goes to the shape the box sits
//     in, or, when a red probe line (no heads, or two) has one end at the box,
//     to whatever the probe's other end touches.
//   • Code box: any other text. Run as Sucrose once every name is applied; a
//     first-line `//!` directive picks the languages, none means plain JS.
//     It stays on screen after running, so its code can be read beside what it did.
//   • Class box (text starts with `.`): retired. Reported, never run.
// init() runs it after containment. The parse reads and never mutates; the
// three messages to the result are the only steps that change the document:
//   magicRed = send({ vtable: 'MagicRedNotation' }, 'fromRegion:', svg_parent)
//   send(magicRed, 'applyNames'); send(magicRed, 'removeScaffolding'); send(magicRed, 'runCode')
// `magicRed` stays as a console global: its names, errors and codeBoxes.
MAGIC_RED = 'rgb(208, 2, 27)';
isMagicRed = e => !!e && !!e.style && e.style.stroke === MAGIC_RED;

// Sort items top edge first (tops within eps count as level), then left edge.
inReadingOrder = (items, eltOf = x => x, eps = 3) => {
  const keyed = items.map(item => ({ item, b: eltOf(item).getBBox() }));
  keyed.sort((p, q) => Math.abs(p.b.y - q.b.y) > eps ? p.b.y - q.b.y : p.b.x - q.b.x);
  return keyed.map(k => k.item);
};

vtables.MagicRedNotation = {
  _parent: vtables.NotationGrammar,

  // How close a probe end must be to a box, or to an outline, to touch it.
  ['touchEpsilon']: () => 3,

  // Root = ScaffoldBox* Probe*
  ['Root']: (self) => {
    const boxes  = send(self, 'many:', () => send(self, 'apply:', 'ScaffoldBox'));
    const probes = send(self, 'many:', () => send(self, 'claimMatching:', 'Probe'));
    return send(self, 'setupForBoxes:', boxes, 'probes:', probes);
  },

  // ScaffoldBox = a red box and the texts inside it, in reading order.
  ['ScaffoldBox']: (self) => {
    const box = send(self, 'claimMatching:', 'RedBox');
    const interior = send(box, 'interior');
    const texts = interior ? send(self, 'lend:', self.vtable, 'input:', interior, 'rule:', 'Texts') : [];
    return { box, texts: inReadingOrder(texts) };
  },
  ['Texts']: (self) => send(self, 'many:', () => send(self, 'claimMatching:', 'Label')),

  ['RedBoxSel']: () => 'rect.boundary-shape',
  ['RedBox']: (self) => {
    const elt = self.cursor.dict;
    send(self, 'pred:', elt.matches(send(self, 'RedBoxSel')) && isMagicRed(elt));
    return elt;
  },

  // Probe = a red connector with no heads or two (PRINCIPLES Decision 4).
  // A red one-headed arrow is not a probe and means nothing here.
  ['ProbeSel']: () => 'g.connector-wrapper.is-symmetric',
  ['Probe']: (self) => {
    const elt = self.cursor.dict;
    send(self, 'pred:', elt.matches(send(self, 'ProbeSel')) && isMagicRed(elt.querySelector('.connector-shaft')));
    return elt;
  },

  // Work out what every box means before anything changes (hard requirement 3).
  // Returns a MagicRedSetup; see its vtable for the steps that act on it.
  ['setupForBoxes:probes:']: (self, boxes, probes) => {
    const scope = self.cursor.scope;
    const eps = send(self, 'touchEpsilon');
    const errors = [];
    const report = (message, box, ...elements) => errors.push({ message, box, elements });

    // Classify each box by its first text.
    const idBoxes = [], codeBoxes = [];
    for (const { box, texts } of boxes) {
      if (texts.length === 0) continue; // an empty red box means nothing
      const strings = texts.map(t => t.dataset.string);
      const first = strings[0].trim();
      if (first.startsWith('#'))
        idBoxes.push({ box, text: strings.join('\n').trim(), probes: [], joins: null });
      else if (first.startsWith('.'))
        report('class boxes are retired; add classes from a code box instead', box);
      else {
        const source = strings.join('\n');
        const bb = box.getBBox();
        codeBoxes.push({ box, source, firstLine: source.split('\n')[0],
                         at: [bb.x, bb.y].map(Math.round), outcome: null });
      }
    }

    // A probe belongs to the ID box at one of its ends; the other end is the far one.
    const isAt = (box, pt) => send(box, 'signedDistanceToPt:', pt) <= eps;
    for (const probe of probes) {
      const ends = send(probe, 'endpoints');
      const at = ends.map(pt => idBoxes.filter(ib => isAt(ib.box, pt)));
      if (at[0].length && at[1].length) {
        at[0].concat(at[1]).forEach(ib => ib.joins = probe);
        continue;
      }
      const far = at[0].length ? ends[1] : ends[0];
      at[0].concat(at[1]).forEach(ib => ib.probes.push({ probe, far }));
    }

    // Red boxes and probes are never targets, nor is anything inside them.
    const scaffoldRoots = new Set(boxes.map(b => send(b.box, 'localRoot')).concat(probes));
    const isScaffolding = e => {
      for (let a = e; a; a = a.parentElement) if (scaffoldRoots.has(a)) return true;
      return false;
    };
    let touchables = null;
    const allTouchables = () => touchables = touchables ||
      Array.from(scope.querySelectorAll('.boundary-shape, g.connector-wrapper, g.text-wrapper'))
        .filter(e => !isScaffolding(e) && !e.parentElement.closest('g.connector-wrapper'));

    // What a probe's far end touches: an outline within eps (exactly one),
    // else the innermost shape containing it.
    const targetAt = (pt) => {
      const near = allTouchables().filter(c => send(c, 'distanceTo:', pt) <= eps);
      if (near.length > 1) return { error: 'touches more than one thing', elements: near };
      if (near.length === 1) return { target: near[0] };
      const inside = allTouchables().filter(c => c.matches('.boundary-shape') && send(c, 'containsPt:', pt));
      if (inside.length === 0) return { error: 'touches nothing', elements: [] };
      inside.sort((a, b) => depthOf(b) - depthOf(a));
      return { target: inside[0] };
    };

    // Each ID box's name and target, or its error.
    const named = [];
    for (const ib of idBoxes) {
      const { box } = ib;
      const m = /^#(\S*)$/.exec(ib.text);
      if (!m) { report('an ID box must hold one #name, with no spaces, and nothing else', box); continue; }
      const name = m[1];
      if (name === '') { report(`"#${name}" can't be used as a name`, box); continue; }
      if (ib.joins) { report(`#${name}'s probe line joins two ID boxes`, box, ib.joins); continue; }
      if (ib.probes.length > 1) {
        report(`#${name} has ${ib.probes.length} probe lines; at most one is allowed`, box, ...ib.probes.map(p => p.probe));
        continue;
      }
      let target;
      if (ib.probes.length === 1) {
        const { probe, far } = ib.probes[0];
        const hit = targetAt(far);
        if (hit.error) { report(`#${name}'s probe line ${hit.error} at its far end`, box, probe, ...hit.elements); continue; }
        target = hit.target;
      } else {
        const container = send(box, 'localRoot').parentElement.closest('g.boundary-wrapper');
        target = container && container.querySelector(':scope > .boundary-shape');
        if (!target || isScaffolding(target)) { report(`#${name} is in no shape and has no probe line`, box); continue; }
      }
      named.push({ name, target, box, probe: ib.probes.length ? ib.probes[0].probe : null });
    }

    // A name drawn twice, or an element named twice, is an error for every box involved.
    const groupBy = (key) => {
      const m = new Map();
      named.forEach(n => m.set(key(n), (m.get(key(n)) || []).concat([n])));
      return m;
    };
    const sameName = groupBy(n => n.name), sameTarget = groupBy(n => n.target);
    const names = [];
    for (const n of named) {
      const twins = sameName.get(n.name);
      if (twins.length > 1) {
        report(`#${n.name} is drawn ${twins.length} times`, n.box, ...twins.filter(t => t !== n).map(t => t.box));
        continue;
      }
      const rivals = sameTarget.get(n.target);
      if (rivals.length > 1) {
        report(`one element is given ${rivals.length} names: ${rivals.map(r => '#' + r.name).join(' ')}`, n.box, n.target);
        continue;
      }
      names.push(n);
    }

    // A drawn name beats any id nobody drew: whatever holds it now is displaced.
    const targets = new Set(names.map(n => n.target));
    const displaced = names.map(n => document.getElementById(n.name))
                           .filter(e => e && !targets.has(e));
    const warnings = [];
    if (displaced.length) {
      const refs = [];
      for (const e of document.querySelectorAll('*'))
        for (const a of e.attributes)
          if (a.value.includes('url(#') || (a.localName === 'href' && a.value.startsWith('#')))
            refs.push(a.value);
      displaced.forEach(e => {
        if (refs.some(v => v === '#' + e.id || v.includes('url(#' + e.id + ')')))
          warnings.push({ message: `#${e.id} is drawn as a name, but something refers to the element that already had that id; the reference now points at the drawn one`, element: e });
      });
    }

    // Only ID boxes that worked, with their probes: code boxes stay on screen.
    const scaffolding = names.flatMap(n => n.probe ? [send(n.box, 'localRoot'), n.probe] : [send(n.box, 'localRoot')]);

    return { vtable: 'MagicRedSetup', names, errors, warnings, displaced, scaffolding,
             codeBoxes: inReadingOrder(codeBoxes, cb => cb.box) };
  },
};

// What a MagicRedNotation parse found, and the steps that act on it, sent in
// this order by init(). Fields: names [{ name, target, box, probe }],
// errors [{ message, box, elements }], warnings, codeBoxes [{ firstLine,
// source, at, outcome }] in run order, and the scaffolding to remove (the
// ID boxes that worked and their probes).
vtables.MagicRedSetup = {
  // Report the diagram's errors, then give each name to its element. Elements
  // displaced by a drawn name get a fresh auto id.
  ['applyNames']: (self) => {
    self.errors.forEach(({ message, box, elements }) =>
      console.error('Magic-red box: ' + message, box, ...elements));
    self.warnings.forEach(({ message, element }) => console.warn('Magic-red box: ' + message, element));
    const drawn = new Set(self.names.map(n => n.name));
    const rename = (el, id) => { el.id = id; };
    self.displaced.forEach(el => {
      let id;
      do id = send(el, 'idPrefix') + (nextId++); while (drawn.has(id) || document.getElementById(id));
      rename(el, id);
    });
    self.names.forEach(({ name, target }) => rename(target, name));
  },

  // Delete the ID boxes that worked, with their probes. ID boxes with errors
  // stay, to show where the problem is, and so does every code box.
  ['removeScaffolding']: (self) => {
    self.scaffolding.forEach(root => root.remove());
  },

  // Run each code box at global scope, in reading order. A box that fails is
  // reported and the rest still run. Without a `//!` directive the text is
  // plain JS, so a diagram need only load the Sucrose scripts
  // (bracket-hole-carving.js, lang-*.js) if its code boxes use them.
  ['runCode']: (self) => {
    self.codeBoxes.forEach(cb => {
      try {
        const sucrose = cb.source // Mathcha's automatic Unicode substitutions
          .replaceAll('⩾','>=').replaceAll('⩽','<=').replaceAll('⟹','=>').replaceAll('≡','==');
        const js = !cb.firstLine.trimStart().startsWith('//!') ? sucrose
          : compile_with_directive(sucrose, {
              SweetTalk: ST_with_holes_to_JS, Descartes: compile_descartes_with_holes });
        console.debug('Magic-red code box compiled to:\n', js);
        (0, eval)(js); // indirect eval: global scope
        cb.outcome = 'ok';
      } catch (e) {
        cb.outcome = e;
        console.error(`Magic-red code box "${cb.firstLine}" at ${cb.at} failed:`, e);
      }
    });
  },
};
