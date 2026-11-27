vtables = { byTag: {}, };

// We want to be able to send Smalltalk-style messages to SVG DOM nodes
// e.g. send(rectElem, 'doSomething:', blah1, 'with:', blah2, 'and:', blah3)
// = sendNoKw(rectElem, 'doSomething:with:and:', blah1, blah2, blah3)
// NOTE: JSTalk macro syntactic sugar
//   send(rectElem, 'doSomething:', blah1, 'with:', blah2, 'and:', blah3)
// should expand (jstalk2js.pl) into the above send().
// BTW: the VS Code extension.js auto-replaces [[ -> ⟦ and ]] -> ⟧ as you type
// If the sugar isn't working for you, just work with the verbose .js output file

// This could be a macro itself, but it's convenient to retain the interleaved syntax
// in the browser debugger, for readability.
send = function(recv, ...pairs) {
  if (pairs.length === 1) return sendNoKw(recv, ...pairs); // Unary message
  if (pairs.length % 2 !== 0) throw ['Odd args:', pairs]; // Binary / keyword message
  let selector = [];
  const args = [];
  for (let i=0; i<pairs.length; i += 2) {
    selector.push(pairs[i]);
    args.push(pairs[i+1]);
  }
  selector = selector.join('');
  return sendNoKw(recv, selector, ...args);
}

// Used to add super-send support while keeping calls to send() backwards-compatible.
// Send to recv, starting the method search *from* a given vtable.
// SMELL: pairing logic duped from send()
// sendFrom just uses sendNoKwFrom instead of sendNoKw and passes vtable thru.
sendFrom = function(vtable, recv, ...pairs) {
  if (pairs.length === 1) return sendNoKwFrom(vtable, recv, ...pairs); // Unary message
  if (pairs.length % 2 !== 0) throw ['Odd args:', pairs]; // Binary / keyword message
  let selector = [];
  const args = [];
  for (let i=0; i<pairs.length; i += 2) {
    selector.push(pairs[i]);
    args.push(pairs[i+1]);
  }
  selector = selector.join('');
  return sendNoKwFrom(vtable, recv, selector, ...args);
}

// Picks the receiver's vtable. An element whose tag has no vtable of its own
// (<svg>, <defs>, <pattern>, <script>, ...) gets the generic element one, so
// `send($0, 'id')` works on any element selected in the console. Anything else
// with no vtable (a text node, null, a plain object) understands nothing, so
// every send to it ends in "didn't understand" rather than a TypeError.
sendNoKw = function(recv, selector, ...args) {
  let vtable;
  if (recv == null) vtable = vtables.none;
  else if (recv.tagName) vtable = vtables.byTag[recv.tagName] || vtables.domNode;
  else if (recv instanceof Array && recv.length === 2) vtable = vtables.point;
  else if (typeof recv.vtable === 'string') vtable = vtables[recv.vtable];
  else vtable = recv.vtable;
  return sendNoKwFrom(vtable || vtables.none, recv, selector, ...args);
}

// Understands no message, not even doesNotUnderstand:, so sendNoKwFrom throws
// its "didn't understand" error.
vtables.none = {};

IS_SUPER_AWARE = Symbol('isSuperAware');
// Methods that call `super` must be wrapped in this and declare a first
// param called `supr`. E.g. needsSuper((supr, self, arg1) => ...)
// JSTalk sugar supr('doSomething:', blah1, 'with:', blah2)
// will compile to supr('doSomething:', blah1, 'with:', blah2)
needsSuper = (fn) => { fn[IS_SUPER_AWARE] = true; return fn; };

sendNoKwFrom = function(vtable, recv, selector, ...args) {
  let resolverParent = vtable;
  let method;
  do {
    method = resolverParent[selector];
    resolverParent = resolverParent._parent; // i.e. superclass
  } while (!method && resolverParent);
  if (!method && !resolverParent) {
    if (selector === 'doesNotUnderstand:')
      throw [recv," didn't understand: ", args[0], args];
    else
      return sendNoKw(recv, 'doesNotUnderstand:', [selector, ...args]);
  }
  if (method[IS_SUPER_AWARE]) {
    const superSend = (...pairs) => {
      if (!resolverParent) throw [resolverParent, 'has no parent vtable'];
      return sendFrom(resolverParent, recv, ...pairs);
    }
    return method(superSend, recv, ...args);
  }
  return method(recv, ...args);
}

vtables.geometric = {
  ['distanceTo:']: (self, other) =>
    Math.sqrt(distance2_line_segs_to_segs(send(self, 'lineSegments'), send(other, 'lineSegments'))),
};

vtables.point = {
  _parent: vtables.geometric,
  /*
  ['distanceTo:']: (self, other) => {
    if (other instanceof Array && other.length === 2) {
      return Math.sqrt(dist2(self, other));
    } else { // Assumes < domNode
      const closest = closest_line_seg_to_pt(self, send(other, 'lineSegments'));
      return Math.sqrt(distance2_pt_to_line_seg(self, ...closest));
    }
  },*/
  ['lineSegments']: (self) => [[self, self]],
  ['vertices']: (self) => [self],
  ['insideWhichShapes:']: (self, shapes) =>
    shapes.filter(s => send(s, 'containsPt:', self)).sort(inTopToBottomOrder),
  ['pickFrom:']: (self, shapes) => {
    shapes = send(self, 'insideWhichShapes:', shapes);
    if (shapes.length > 0) return shapes[0];
    else return nilElem;
  },
  ['closestPointOn:']: (self, shape) => send(shape, 'closestPtToPt:', self),
};

nextId = 1;

vtables.domNode = {
  _parent: vtables.geometric,

  ['id']: (self) => {
    // TODO: pull in + exec any red boxes on demand!?
    let id = attr(self, 'id');
    if (!id) {
      const prefix = send(self, 'idPrefix');
      id = prefix+(nextId++);
      attr(self, 'id', id);
    }
    return id;
  },
  ['idPrefix']: (self) => {
    let ret = {
      'path': 'e', 'polygon': 'p', 'polyline': 'pl',
      'text': 't', 'circle': 'c', 'rect': 'r', 'line': 'l'
    }[self.tagName];
    if (!ret) ret = 'e';
    return ret;
  },
  ['containsPt:']: (self, [x,y]) => {
    const bb = self.getBBox();
    const [l,t,r,b] = [bb.x,bb.y,bb.x+bb.width,bb.y+bb.height];
    return l<=x && x<=r && t<=y && y<=b;
  },
  ['encloses:']: (self, other) => 
    send(other, 'vertices').every(v => send(self, 'containsPt:', v)),  // SMELL convex polys only
  ['covers:']: (self, other) => {
    const self_minus_other = inTopToBottomOrder(self, other);
    return self_minus_other < 0 && getComputedStyle(self).fill !== 'none';
  },
  ['vertices']: (self) => {
    const bb = self.getBBox(); // SMELL duped
    const [l,t,r,b] = [bb.x,bb.y,bb.x+bb.width,bb.y+bb.height];
    return [ [l,t], [r,t], [r,b], [l,b] ];
  },
  ['center']: self => {
    const vs = send(self, 'vertices');
    return vmul(1/vs.length, sum(...vs));
  },
  ['isClosed']: (self) => true,
  ['lineSegments']: (self) => explode_poly_segs(send(self, 'vertices'), send(self, 'isClosed')),
  ['distanceTo:']: (self, other) => {
    if (other instanceof Array) return send(other, 'distanceTo:', self);
    return Math.sqrt(distance2_line_segs_to_segs(send(self, 'lineSegments'), send(other, 'lineSegments')));
  },
  ['signedDistanceToPt:']: (self, pt) => {
    const dist = send(self, 'distanceTo:', pt);
    return send(self, 'containsPt:', pt) ? -dist : dist;
  },
  ['signedDistanceTo:']: (self, other) => {
    const dist = send(self, 'distanceTo:', other);
    return send(self, 'encloses:', other) ? -dist : dist;
  },
  ['findTightestContainerIn:']: (self, elems) => { // -> containedIn
    // MUCH nicer code than annotateAllContainments plus treeifyContainments
    // I want to find my least / tightest container
    let container = null; // Infinitely big initial container
    elems.filter(other => self !== other).forEach(other => {
      const rivalExists = send(other, 'encloses:', self);
      if (rivalExists) {
        const rival = other;
        // If the rival sits within my current tightest container, rival is tighter
        // If it doesn't, but the rival covers my current container (it sits above in the draw order)
        // then it takes priority
        if (container === null || send(container, 'encloses:', rival) || send(rival, 'covers:', container))
          container = rival;
      }
    });
    if (container) {
      addSetAttr(container.dataset, 'contains', send(self, 'id'));
      self.dataset.containedIn = send(container, 'id');
    }
  },
  ['specialize']: (self) => null,
  ['localRoot']: (self) => self,
  ['reroot']: (self) => { // Given: containedIn
    const soonToBeParent = byId(self.dataset.containedIn);
    let parentRoot = send(soonToBeParent, 'localRoot');
    parentRoot = parentRoot.querySelector('g.shape-interior') || parentRoot;
    const myRoot = send(self, 'localRoot');
    parentRoot.appendChild(myRoot);
  },
  ['atPoint:pickFrom:']: (self, pt, shapes) => send(pt, 'pickFrom:', shapes.filter(s => s !== self)),
  ['connectors']: (self) => {
    if (self.dataset.connectors) return setAttrToArray(self.dataset.connectors).map(byId);
    return [];
  },
  ['isArrowhead']: (self) => false,
  ['onClick:']: (self, handler) => { self.onclick = handler; },
  // Combine M (a DOMMatrix, from an ancestor) into this element's own transform,
  // parent on the left: point maps as M · ownM · p. Writes the result back as a
  // single consolidated matrix transform.
  ['premultiplyTransform:']: (self, M) => {
    const list = self.transform.baseVal;
    const own  = list.consolidate(); // single SVGTransform, or null
    const combined = own ? M.multiply(own.matrix) : M;
    list.initialize(svg_parent.createSVGTransformFromMatrix(combined));
  },
  // matrix(1,0,0,1,tx,ty) → translate(tx,ty); identity → remove entirely.
  // Leaves genuine scale/rotation matrices untouched (baking those would need
  // stroke-width scaling / rect→polygon, deferred).
  ['simplifyTransform']: (self) => {
    const list = self.transform.baseVal;
    const t = list.consolidate();
    if (!t) { self.removeAttribute('transform'); return; }
    const m = t.matrix;
    if (isNearIdentity(m)) t.setTranslate(...legible(m.e, m.f));
  },
  // Default: this element type doesn't bake translations into geometry —
  // keep the transform on the element. Tag vtables override where they can.
  ['bakeTransform']: (self) => false,
  // Assumes self's transform is already simplified. After this method:
  //   • self has its transform baked into geometry (no-op on <g>)
  //   • each child has self's transform premultiplied AND simplified
  //   • self's transform attribute is cleared
  // Pushes to children even when self bakes (e.g. <text> bakes its x/y lists
  // AND pushes to its <tspan>s, which carry their own coords).
  ['pushTransformToChildren']: (self) => {
    const t = self.transform.baseVal.consolidate();
    send(self, 'bakeTransform');
    if (t) {
      const M = t.matrix;
      for (const c of self.children) {
        send(c, 'premultiplyTransform:', M);
        send(c, 'simplifyTransform');
      }
    }
    self.transform.baseVal.clear();
    self.removeAttribute('transform');
  },
  ['pushTransformToDescendants']: (self) => {
    send(self, 'pushTransformToChildren');
    [...self.children].forEach(c => send(c, 'pushTransformToDescendants'));
  },
  ['interior']: (self) => send(send(self, 'localRoot'), 'interior'),
  ['exposeGeometryControls']: (self) => {
    // Wrap in a <g> !! WARN experimental, will break lots of stuff
    const g = svgel('g', {class: 'edit-controls'});
    self.replaceWith(g); g.appendChild(self);
    const [cx,cy] = send(self, 'center'); // local coords
    createControls(['translate', [cx,cy], self, (x,y) => {
      // Intent: The coords of the control, in the (x,y) system, should become (x,y)
      const [tx,ty] = legible(x-cx, y-cy);
      const t = g.transform.baseVal[0];
      if (!t) attr(g, 'transform', `translate(${tx},${ty})`);
      else {
        t.matrix.e += tx; t.matrix.f += ty;
      }
      return send(self, 'center');
    }]);
  },
};

pathSegsCache = new WeakMap(); // element -> { d, segs }; see path lineSegments

vtables.byTag['path'] = {
  _parent: vtables.domNode,

  ['isClosed']: (self) => {
    return attr(self, 'd').toUpperCase().trimEnd().endsWith('Z');
  },
  ['isCurved']: (self) => { // NB: technically could be degen bezier polygon
    const d = attr(self, 'd').toUpperCase();
    return d.includes('Q') || d.includes('C') || d.includes('S') || d.includes('T') || d.includes('A');
  },
  ['commands']: (self) => {
    const d = attr(self, 'd');
    return parsePath(d);
  },
  ['pointAtFrac:']: (self, frac /* 0 to 1 */) => {
    const total = self.getTotalLength();
    const pt = self.getPointAtLength(frac * total);
    return [pt.x, pt.y];
  },
  ['tangentAtFrac:']: (self, frac /* 0 to 1 */) => {
    const epsilon = 0.0001;
    const pt = send(self, 'pointAtFrac:', frac);
    let delta;
    if (frac > epsilon) {
      const prevPt = send(self, 'pointAtFrac:', frac-epsilon);
      delta = vsub(pt, prevPt);
    } else {
      const postPt = send(self, 'pointAtFrac:', frac+epsilon);
      delta = vsub(postPt, pt);
    }
    return vnormed(delta);
  },
  ['outwardTangentAt:']: (self, frac /* 0 to 1 */) => {
    const tangent = send(self, 'tangentAtFrac:', frac);
    return frac < 0.5 ? neg(tangent) : tangent;
  },
  ['closestPtToPt:']: (self, pt) => closestPointOnPath(self, pt),
  // Straight segments following the drawn outline, used for distances. A curved
  // path is cut into short chords along the curve itself (flattenPathToSegs),
  // so "how far is this point from the curve?" follows the curve rather than its
  // bounding box, at about the same cost. Cached per element and `d` (a pure
  // cache: derivable from geometry, never stale if `d` changes). Falls back to
  // the bounding box for paths it can't flatten (arcs). Subtags with no `d`
  // (ellipse, circle, polygon, ...) keep their inherited behaviour.
  ['lineSegments']: needsSuper((supr, self) => {
    const d = attr(self, 'd');
    if (!d || !send(self, 'isCurved')) return supr('lineSegments');
    const cached = pathSegsCache.get(self);
    if (cached && cached.d === d) return cached.segs;
    const segs = flattenPathToSegs(d);
    if (!segs) return supr('lineSegments');
    pathSegsCache.set(self, { d, segs });
    return segs;
  }),
  ['containsPt:']: needsSuper((supr, self, pt) => {
    if (!send(self, 'isClosed')) {
      /*const {point, d2} = send(pt, 'closestPointOn:', self);
      if (d2 < 4) return true;
      return false;*/
      return self.isPointInStroke({ x: pt[0], y: pt[1] });
    }
    return supr('containsPt:', pt); // SMELL too coarse
  }),
  ['encloses:']: needsSuper((supr, self, other) => {
    if (!send(self, 'isClosed')) return false;
    else return supr('encloses:', other);
  }),
  ['specialize']: (self) => {
    let newTag = null;
    if (!send(self, 'isCurved')) { // => Polygon | Polyline
      const polygons = polysFromPath(send(self, 'commands'));
      if (polygons.length > 1) {
        const g = svgel('g');
        self.replaceWith(g);
        polygons.forEach(pts => {
          const elt = cloneNode(self, 'polygon');
          elt.removeAttribute('d');
          attr(elt, 'points', pts.map(v => v.join(',')).join(' '));
          g.appendChild(elt);
        });
        return g;
      }
      const polyPts = polygons[0].map(v => v.join(',')).join(' ');
      attr(self, 'points', polyPts);
      newTag = send(self, 'isClosed')? 'polygon' : 'polyline';
    } else {
      const params = extractEllipse(self);
      if (params) {
        attr(self, params);
        newTag = 'ellipse';
      }
    }
    if (newTag) {
      self = replaceTag(self, newTag);
      self.removeAttribute('d');
      return self;
    }
    return null;
  },
  ['localRoot']: (self) => self.parentElement, // SMELL: wrong for arrowheads
  ['endpointAt:']: (self, i/* 0 or 1 */) => {
    if (send(self, 'isClosed')) throw [self, ' is closed, no endpoints'];
    if (i !== 0 && i !== 1) throw [i, ' must be 0 or 1'];
    return send(self, 'pointAtFrac:', i);
  },
  ['endpointAt:put:']: (self, i/* 0 or 1 */, newPt) => {
    throw ['endpointAt:put: not yet implemented for <path>', self];
  },
  ['endpoints']: (self) => {
    if (send(self, 'isClosed')) return [];
    return [ send(self, 'pointAtFrac:', 0), send(self, 'pointAtFrac:', 1) ];
  },
  ['connections']: (self) => {
    if (self.dataset.connects) return self.dataset.connects.split(' ').map(byId);
    if (self.dataset.origin && self.dataset.target
      && self.dataset.origin !== 'nil' && self.dataset.target !== 'nil')
      return [self.dataset.origin, self.dataset.target].map(byId);
    const endpoints = send(self, 'endpoints');
    const connections = endpoints.map(pt => send(self, 'atPoint:', pt, 'pickFrom:', Object.values(everything)));
    self.dataset.connects = connections.map(c => send(c, 'id')).join(' ');
    const myId = send(self, 'id');
    connections.forEach(e => addSetAttr(e.dataset, 'connectors', myId))
    return connections;
  },
  // Normalisation marks each head .connector-head: the path itself (Affinity),
  // or the <g> around it (Mathcha).
  ['isArrowhead']: (self) => self.matches('.connector-head, .connector-head > *'),
  // path bakeTransform: shift absolute-command points by the element's own
  // (already-simplified) pure translation. Relative-command points are deltas
  // from the pen position, so they must NOT be shifted — translating the
  // leading (absolute) moveto carries them along automatically. Other transforms applied
  ['bakeTransform']: (self) => {
    const t = self.transform.baseVal.consolidate();
    if (!t) return false;
    const m = t.matrix;
    const d = send(self, 'commands').map(([cmd, ...pts]) => {
      if (cmd === 'Z' || cmd === 'z') return 'Z';
      const abs = cmd === cmd.toUpperCase();
      return cmd + pts.map(([x, y]) => legible(
        m.a * x + m.c * y + (abs ? m.e : 0), // deltas get linear part only
        m.b * x + m.d * y + (abs ? m.f : 0)
      ).join(',')).join(' ');
    }).join(' ');
    attr(self, 'd', d);
    self.removeAttribute('transform');
    return true;
  },
  ['commandsUpdated']: (self) => {
    const d = self.cmds.map(([c,...pts]) => c+' '+showpts(pts)).join(' ');
    attr(self, 'd', d);
  },
  ['exposeGeometryControls']: needsSuper((supr, self) => {
    supr('exposeGeometryControls');
    if (self.tagName !== 'path') return;
    self.cmds = send(self, 'commands');
    createControls(...self.cmds.map(([c,...pts],i) => pts.map((pt,j) => [
      c+''+i+'-'+j, pt, self, (...editPos) => {
        self.cmds[i][j+1] = editPos;
        send(self, 'commandsUpdated');
        return editPos;
      }]
    )).flat());
  }),
};

vtables.byTag['polyline'] = {
  _parent: vtables.byTag['path'],

  ['vertices']: (self) => {
    return attr(self, 'points').trim().split(' ').map(v => v.split(',').map(Number));
  },
  ['vertexAt:put:']: (self, i, pt) => {
    const vs = send(self, 'vertices');
    if (i<0) i = vs.length + i;
    vs[i] = pt;
    attr(self, 'points', vs.map(v => v.join(',')).join(' '));
  },
  ['isClosed']: () => false,
  ['isCurved']: () => false,
  ['endpointAt:put:']: (self, i /* 0 or 1 */, pt) => {
    if (i === 1) i = -1;
    else if (i !== 0) throw [i, 'must be 0 or 1'];
    return send(self, 'vertexAt:', i, 'put:', pt);
  },
  ['commands']: (self) => {
    let vs = send(self, 'vertices');
    vs = vs.map(v => ['L', v]);
    vs[0][0] = 'M';
    return vs;
  },
  ['encloses:']: () => false,
  ['closestPtToPt:']: (self, pt)=> {
    const segs = send(self, 'lineSegments');
    const closest_seg = closest_line_seg_to_pt(pt, segs);
    return closest_pt_on_line_seg(pt, ...closest_seg);
  },
  ['specialize']: (self) => {
    let newTag = null;
    const points = send(self, 'vertices');
    if (points.length === 2) {
      attr(self, {x1: points[0][0], y1: points[0][1], x2: points[1][0], y2: points[1][1]});
      newTag = 'line';
    }
    if (newTag) {
      self = replaceTag(self, newTag);
      self.removeAttribute('points');
      return self;
    }
    return null;
  },
};

vtables.byTag['line'] = {
  _parent: vtables.byTag['polyline'],

  ['vertices']: (self) => [attrs(self, 'x1', 'y1'), attrs(self, 'x2', 'y2')].map(pt => pt.map(parseFloat)),
  ['vertexAt:put:']: (self, i, [x,y]) => {
    if (i === 0) attr(self, {x1: x, y1: y});
    else if (i === 1 || i === -1) attr(self, {x2: x, y2: y});
    else throw ['Out of bounds: ', i];
  },
  ['specialize']: () => null,
};

vtables.byTag['polygon'] = {
  _parent: vtables.byTag['polyline'],

  ['isClosed']: () => true,
  ['specialize']: (self) => {
    let newTag = null;
    const vertices = send(self, 'vertices');
    if (vertices.length === 4) {
      let [tl,tr,br,bl] = vertices;
      // NB: requires axis-aligned and clockwise starting from top-left
      if (tr[0] - tl[0] < 0) [tl,tr,br,bl] = [tr,tl,bl,br]; // PPT: try hor flip
      if (tl[0] === bl[0] && tr[0] === br[0] && tl[1] === tr[1] && bl[1] === br[1]) { // SMELL exact
        const params = { x: legible(tl[0]), y: legible(tl[1]),
          width: legible(tr[0]-tl[0]), height: legible(bl[1]-tl[1]) };
        attr(self, params);
        newTag = 'rect';
      }
    }
    if (newTag) {
      self = replaceTag(self, newTag);
      self.removeAttribute('points');
      return self;
    }
    return null;
  },
  ['containsPt:']: (self, pt) => {
    const vs = send(self, 'vertices');
    return isPointInPolygon(pt, vs);
  },
  ['encloses:']: vtables.domNode['encloses:'], // HACK super?
  ['intersectWith:']: (self, other) => {
    const    myVerts = convex_poly_verts_screen_cw(send(self, 'vertices'));
    const otherVerts = convex_poly_verts_screen_cw(send(other, 'vertices'));
    const isect = convex_polys_intersection(myVerts, otherVerts);
    if (isect) return send({vtable: 'Polygon'}, 'fromVertices:', isect);
    else return null;
  },
  ['translateBy:']: (self, vec) => {
    const vs = send(self, 'vertices').map(v => vadd(v,vec));
    attr(self, 'points', vs.map(v => v.join(',')).join(' '));
  },
}

vtables['Polygon'] = {
  ['fromVertices:']: (self, vs) => {
    self.vertices = vs;
    return self;
  },
  ['vertices']: self => self.vertices,
  ['closestNormalTo:']: (self, vec) => {
    const mySegs = explode_poly_segs(self.vertices);
    const normals = mySegs.map(normal_for_seg);
    const nvec = vnormed(vec);
    // Want to maximise dot = cosine (1 = 0 angle)
    return normals.thatWhichMinimizes(n => -vdot(nvec,n));
  },
  ['longestDiameterParallelTo:']: (self, vec) => {
    const nvec = vnormed(vec);
    const projected = self.vertices.map(v => vdot(v, nvec));
    const [min, max] = [Math.min(...projected), Math.max(...projected)];
    return max - min;
  },
};

vtables.byTag['rect'] = {
  _parent: vtables.byTag['polygon'],

  ['vertices']: (self) => {
    const [x,y,w,h] = attrs(self, 'x', 'y', 'width', 'height').map(Number);
    return [ [x,y], [x+w,y], [x+w,y+h], [x,y+h] ];
  },
  ['specialize']: () => null,
  ['topLeft']: self => nums(attrs(self, 'x', 'y')),
  ['topLeft:']: (self, [x,y]) => {
    attr(self, {x, y});
  },
  ['translateBy:']: (self, vec) => send(self, 'topLeft:', vadd(send(self, 'topLeft') ,vec)),
  ['bakeTransform']: (self) => {
    const t = self.transform.baseVal.consolidate();
    if (!t) return false;
    const m = t.matrix;
    if (m.b !== 0 || m.c !== 0) return false; // rotation/skew ⇒ no longer a rect. SMELL exact
    const x0 = m.a * self.x.baseVal.value + m.e;
    const y0 = m.d * self.y.baseVal.value + m.f;
    const w  = m.a * self.width.baseVal.value;
    const h  = m.d * self.height.baseVal.value;
    [self.x.baseVal.value, self.width.baseVal.value ] = legible(Math.min(x0, x0 + w), Math.abs(w));
    [self.y.baseVal.value, self.height.baseVal.value] = legible(Math.min(y0, y0 + h), Math.abs(h));
    self.removeAttribute('transform');
    return true;
  },
  ['exposeGeometryControls']: needsSuper((supr, self) => {
    supr('exposeGeometryControls');
    const tl = send(self, 'topLeft');
    const wh = attrs(self, 'width', 'height').map(Number);
    createControls(['width-height', vadd(tl,wh), self, (...pos) => {
      const tl = send(self, 'topLeft');
      const [width,height] = vmax(0,vsub(pos, tl));
      attr(self, {width, height});
      return vadd(tl, [width,height]);
    }]);
  }),
}

vtables.byTag['ellipse'] = {
  _parent: vtables.byTag['path'],

  ['isClosed']: () => true,
  ['isCurved']: () => true,
  ['radii']: (self) => attrs(self, 'rx', 'ry').map(Number),
  ['vertices']: (self) => {
    // Sigh ... approximate ellipse as octagon
    const [cx,cy] = attrs(self, 'cx', 'cy').map(Number);
    const [rx,ry] = send(self, 'radii');
    const n = 8;
    const theta = Math.PI*2/n;
    const avg_r = (1+1/Math.cos(theta/2))/2; // 1/2 between inner and outer polygon (radius-independent factor)
    const vs = [];
    for (let i=0; i<n; i++) {
      const itheta = i*theta;
      const [x,y] = [Math.cos(itheta), Math.sin(itheta)];
      vs.push(vadd([cx,cy], [rx*avg_r*x, ry*avg_r*y]));
    }
    return vs;
  },
  ['specialize']: (self) => {
    const [rx,ry] = send(self, 'radii');
    if (Math.abs(rx - ry) < 0.01) { // SMELL epsilon
      self = replaceTag(self, 'circle');
      self.removeAttribute('rx');
      self.removeAttribute('ry');
      attr(self, 'r', rx);
      return self;
    }
    return null;
  },
  ['containsPt:']: (self, pt) => {
    const [cx,cy] = attrs(self, 'cx', 'cy').map(Number);
    const [rx,ry] = send(self, 'radii');
    const pt_from_c = vsub(pt, [cx,cy]);
    const [nx,ny] = [pt_from_c[0]/rx, pt_from_c[1]/ry];
    return nx*nx + ny*ny < 1;
  },
}

vtables.byTag['circle'] = {
  _parent: vtables.byTag['ellipse'],

  ['radii']: (self) => {
    const r = +attr(self, 'r');
    return [r,r];
  },
  ['specialize']: () => null,
  ['exposeGeometryControls']: needsSuper((supr,self) => {
    supr('exposeGeometryControls');
    const center = nums(attrs(self, 'cx', 'cy'));
    createControls(['radius', vadd(center,[+attr(self, 'r'),0]), self, (...pos) => {
      const center = nums(attrs(self, 'cx', 'cy'));
      const rel = vsub(pos, center);
      attr(self, 'r', legible(vmag(rel)));
      return pos;
    }]);
  }),
}

vtables.byTag['text'] = {
  _parent: vtables.domNode,
  ['bakeTransform']: (self) => {
    const t = self.transform.baseVal.consolidate();
    if (!t) return false;
    const m = t.matrix;
    if (m.b !== 0 || m.c !== 0) return false; // rotated text: keep the transform
    const xs = self.x.baseVal, ys = self.y.baseVal;
    for (let i = 0; i < xs.numberOfItems; i++) {
      const it = xs.getItem(i); [it.value] = legible(m.a * it.value + m.e);
    }
    for (let i = 0; i < ys.numberOfItems; i++) {
      const it = ys.getItem(i); [it.value] = legible(m.d * it.value + m.f);
    }
    if (xs.numberOfItems === 0 && ys.numberOfItems === 0)
      attr(self, {x: legible(m.e), y: legible(m.f)});
    self.removeAttribute('transform');
    return true;
  },
}

tool = null;
svg_parent.onmouseup = e => {
  if (tool === 'select') {
    if (!svg_parent.onmousemove && e.target.tagName !== 'svg') try {
      send(e.target, 'exposeGeometryControls');
    } catch (e) {
      if (!e.length || e[1] !== " didn't understand: ") throw e;
    }
  }
  svg_parent.onmousemove = null;
};

function createControls(...specs) {
  for (const [name, [x0,y0], elt, onMove] of specs) {
    const control = svgel('circle', {
      cx: x0, cy: y0, r: 5, stroke: 'black', fill: 'yellow', class: 'ctl-'+name},
      elt.parentElement);
    control.onmousedown = e => {
      svg_parent.onmousemove = ({clientX,clientY}) => {
        const pt = new DOMPoint(clientX, clientY);
        const svgUnits = pt.matrixTransform(svg_parent.getScreenCTM().inverse());
        const eltUnits = svgUnits.matrixTransform(elt.parentElement.getCTM().inverse());
        const [cx,cy] = onMove(eltUnits.x, eltUnits.y);
        attr(e.target, {cx, cy});
      };
      e.preventDefault();
    }
  }
}

vtables.byTag['tspan'] = {
  _parent: vtables.byTag['text'],
}

vtables.byTag['g'] = {
  _parent: vtables.domNode,

  ['idPrefix']: (self) => {
    if (self.classList.contains('is-paragraph')) return 'par'; // TODO deprecate
    if (self.classList.contains('text-wrapper')) return 't';
    if (self.classList.contains('connector-wrapper')) return 'a';
    else return 'g';
  },
  ['containsPt:']: (self, pt) => {
    for (let c of [...self.children])
      if (send(c, 'containsPt:', pt)) return true;
    return false;
  },
  ['encloses:']: needsSuper((supr, self, other) =>
    self.classList.contains('text-wrapper') ? supr('encloses:', other)
    : self.firstElementChild && send(self.firstElementChild, 'encloses:', other) // Assumes wrapped shape
  ),
  ['specialize']: (self) => {
    let anySpecialized = false;
    for (let c of [...self.children])
      if (send(c, 'specialize')) anySpecialized = true;
    return anySpecialized? self : null;
  },
  ['string']: (self) => self.dataset.string,
  ['boundaryShape']: (self) => self.querySelector('.boundary-shape'),
  ['interior']: (self) => self.querySelector('.shape-interior'),
  // Connectors (PRINCIPLES Decision 4). Contract: if `c isDirected`, then
  // `c endpoints` is reliably [c originPt, c targetPt]; otherwise its order is
  // arbitrary and nothing may depend on it.
  //
  // Does this connector have exactly one arrowhead (so an origin and a target)?
  // No heads, or two, means nothing breaks its symmetry.
  ['isDirected']: (self) => self.matches('.connector-wrapper:not(.is-symmetric)'),
  // Any connector's two endpoints: [origin, target] when it isDirected,
  // otherwise in no meaningful order.
  ['endpoints']: (self) => send(self, 'isDirected')
    ? props(self.dataset, 'originPt', 'targetPt').map(atov)
    : self.dataset.endPts.split(' ').map(atov),
  // Unit tangents at the endpoints, each pointing out of the connector (away
  // from its body), in the same order as `endpoints`.
  ['outTangents']: (self) => send(self, 'isDirected')
    ? props(self.dataset, 'originOut', 'targetOut').map(atov)
    : self.dataset.endOuts.split(' ').map(atov),
  // Where a directed connector starts and points to. A connector that isn't
  // directed has neither, so these refuse rather than guess.
  ['originPt']: (self) => {
    if (!send(self, 'isDirected')) throw ['Connector has no origin: it is not directed', self];
    return atov(self.dataset.originPt);
  },
  ['targetPt']: (self) => {
    if (!send(self, 'isDirected')) throw ['Connector has no target: it is not directed', self];
    return atov(self.dataset.targetPt);
  },
  ['lineSegments']: needsSuper((supr, self) => {
    if (self.matches('.connector-wrapper'))
      return send(self.querySelector('.connector-shaft'), 'lineSegments');
    return supr('lineSegments');
  }),
  ['closestPtToPt:']: (self, pt)=> { // SMELL duped from <polygon>
    // Intended for .text-wrapper ie bbox
    const segs = send(self, 'lineSegments');
    const closest_seg = closest_line_seg_to_pt(pt, segs);
    return closest_pt_on_line_seg(pt, ...closest_seg);
  },
  ['isIncidentOn:']: (self, other) => {
    if (!self.matches('.connector-wrapper')) throw 'Not a connector';
    // Symmetric in the two ends, so it works for both kinds of connector
    const ends = send(self, 'endpoints');
    const outs = send(self, 'outTangents');
    return ends.some((pt, i) => vdot(vsub(send(other, 'closestPtToPt:', pt), pt), outs[i]) > 0);
  },
}

similarStyles = function(sh1, sh2) {
  const st1 = getComputedStyle(sh1);
  const st2 = getComputedStyle(sh2);
  for (const prop of ['strokeWidth', 'stroke', 'fill'])
    if (st1[prop] !== st2[prop]) return false;
  return true;
}

// TODO: shift some functionality into tag dispatch
similarShapes = function(sh1, sh2) {
  if (send(sh1, 'id') === send(sh2, 'id')) return true; // Seems correct
  if (!similarStyles(sh1, sh2)) return false; // Included for now
  if (send(sh1, 'isCurved') !== send(sh2, 'isCurved')) return false;
  if (send(sh1, 'isCurved')) {
    if (!['circle', 'ellipse'].includes(sh1.tagName) ||
        !['circle', 'ellipse'].includes(sh2.tagName)) return false;
    const r = sh => attr(sh, 'r') === null?
      (+attr(sh, 'rx') + +attr(sh, 'ry'))/2 : attr(sh, 'r');
      // SMELL probably avg radius not what we want...
      // seems to correspond to equality of area regardless of shape...
    return Math.abs(r(sh1) - r(sh2)) <= 1; // SMELL avg radius epsilon
  } else {
    if (sh1.tagName !== sh2.tagName) return false;
    const [vs1, vs2] = [send(sh1, 'vertices'), send(sh2, 'vertices')];
    if (vs1.length !== vs2.length) return false;
    // WARN: will unjustly reject mutually rotated lists.
    // WARN: only quotients by translations.
    const [o1, o2] = [vs1[0], vs2[0]];
    for (let i=1; i<vs1.length; i++) {
      const [v1, v2] = [vsub(vs1[i], o1), vsub(vs2[i], o2)];
      const dv = vsub(v1, v2);
      // SMELL epsilon is 2px - empirically necessary (keeps increasing lol)
      if (Math.abs(dv[0]) > 2 || Math.abs(dv[1]) > 2) return false;
    }
  }
  return true;
}

// Of a connector (open path) c, we must be able to ask:
// c endpoints -> [p1, p2]
// c connections -> [el1, el2]
// c origin/target -> el or null

// === MATHCHA ARROW SUPPORT ===

/* In DOMMeta terms, a Mathcha arrow is recognised something like:
  * g .arrow-line {
      path .connection .real :shaft ,
      ( g { path } :head1 ) ? ,
      ( g { path } :head2 ) ?
    }
  But remember: we also have "fat arrows". Generally, any shape can
  be parsed as a connector: just determine the two endpoints.
  However, such "generalised connector" behaviour should probably not
  live in Path.

  Anyway. If there's an arrowhead, its tip is the endpoint, and the
  shaft will be cut short for aesthetic reasons. So if we just rely
  on the shaft path, it'll be a bit too short.

  Arrowhead pivots around its tip; convenient convention. Its g
  transform has these columns: [look back], [look left], [tip pos].
  That is, the first col points opposite the head direction, and the
  second points left. Not the convention I would pick but OK.

  mathcha head = g transform=(col:back col:left col:tip) => ({fwd: neg(back), tip: tip})
  mathcha shaft = path .connection .real
  -- but here we probs want path or any "specialization subclass" eg polyline, line

  arrow endpoints = targetPt:t originPt:o => [o,t]
                  | head:h1 head:h2 ~head => [h1.tip, h2.tip]
                  | shaft:s => send(s, 'endpoints')

  arrow targetPt = head:h ~head => h.tip
  arrow originPt = head:h ~head shaft:s => {
      const eps = send(s, 'endpoints');
      const ds = eps.map(p => |p-h.tip|);
      return eps[ds[0] < ds[1] ? 1 : 0]; // get the "opposite" path endpoint to the head
    }
*/

vtables.byTag['path']['target'] = (self) => {
  if (self.dataset.target) return byId(self.dataset.target);
  let target = nilElem;
  const targetPt = send(self, 'targetPt');
  const originPt = send(self, 'originPt');
  self.dataset.origin = 'nil';
  self.dataset.target = 'nil';
  if (originPt) {
    const origin = send(self, 'atPoint:', originPt, 'pickFrom:', Object.values(everything));
    if (origin) {
      self.dataset.origin = send(origin, 'id');
      addSetAttr(origin.dataset, 'connectors', send(self, 'id'));
    }
  }
  if (targetPt) {
    target = send(self, 'atPoint:', targetPt, 'pickFrom:', Object.values(everything));
    if (target) {
      self.dataset.target = send(target, 'id');
      addSetAttr(target.dataset, 'connectors', send(self, 'id'));
    }
  }
  return target;
}

vtables.byTag['path']['origin'] = (self) => {
  if (self.dataset.origin) return byId(self.dataset.origin);
  send(self, 'target');
  return byId(self.dataset.origin);
}

// Classic layer: a connector's shaft answers for its connector (the
// g.connector-wrapper around it), with null where the connector has no
// direction, as the classic callers above expect. A path outside any connector
// has no direction either.
const connectorOf = (path) => path.parentElement?.matches('g.connector-wrapper')
  ? path.parentElement : null;

vtables.byTag['path']['isDirected'] = (self) => {
  const c = connectorOf(self);
  return c !== null && send(c, 'isDirected');
};

vtables.byTag['path']['originPt'] = (self) =>
  send(self, 'isDirected') ? send(connectorOf(self), 'originPt') : null;

vtables.byTag['path']['targetPt'] = (self) =>
  send(self, 'isDirected') ? send(connectorOf(self), 'targetPt') : null;

// Update a named visual vector arrow, or init if applicable.
// BROKEN (CLEANUP.md fire 6): this edits the raw Mathcha structure, which
// normalisation removes, so it fails on every loaded diagram. It also leaves
// the connector's recorded endpoints stale (PRINCIPLES Decision 6). Kept until
// arrow editing is built on the canonical form.
// Drawn names land on the whole connector (g.connector-wrapper); an id on the
// shaft alone (older documents) still works.
vupd = (name, value, origin, prototypeId) => {
  const wrapperOf = e => e.matches('g.connector-wrapper') ? e : e.parentElement;
  let arrow = byId('vec-'+name);
  if (!arrow) {
    arrow = wrapperOf(byId(prototypeId)).cloneNode(/*deep=*/true);
    arrow.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
    arrow.id = 'vec-'+name;
    svg_parent.appendChild(arrow);
  } else arrow = wrapperOf(arrow);
  if (!origin) {
    origin = match(vtables.MathchaArrow, arrow, 'originPt');
  } else perform(vtables.MathchaArrow, arrow, 'originPt:', [origin]);
  perform(vtables.MathchaArrow, arrow, 'targetPt:', [vadd(origin,value)]);
};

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

everything = {};
// Universal entry point; mandatory for all diagrams
// Bring the diagram up: normalise the document (unless it already is), apply
// the magic-red setup boxes, then read the diagram with its notation into the
// console global `semantics` (PRINCIPLES Decision 5). Opening the SVG runs this
// automatically (omnimeta.js), once per load (PRINCIPLES Decision 10): running
// it again in the same page is not supported. Nothing runs until you send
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

// The empty <g id="nil"> that classic code (nilElem) uses for "no shape".
// Kept in the document, once: a normalised file already has it.
function ensureNil() {
  nilElem = byId('nil') || svgel('g', {id: 'nil'});
}

// init() up to the parse. Returns the number of elements it normalised, or
// null when the file was already normalised (then it does nothing else).
// Unless the file is already normalised, learnEditor() must have recognised
// the editor first (init() sees to it).
function initDocument() {
  if (svg_parent.dataset.normalized) { ensureNil(); return null; }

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
  ensureNil(); // after the vocab, whose tidying deletes empty <g>s

  // First, gather all exported shapes and text.
  let elems = send(vocab, 'seedElements');

  // Specialise and ID everything
  elems.forEach((el) => {
    let newEl = el;
    let max_iter = 10; // SMELL arbitrary maximum
    do { // max specialize
      el = newEl;
      newEl = send(el, 'specialize');
      max_iter--;
    } while (max_iter > 0 && newEl);
    everything[ send(el, 'id') ] = el;
  });

  elems = Object.values(everything)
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
  // red box first, then apply the drawn names, delete the scaffolding, and
  // run the code boxes. See MagicRedNotation in omnimeta.js.
  magicRed = send({ vtable: 'MagicRedNotation' }, 'fromRegion:', svg_parent);
  send(magicRed, 'applyNames');
  send(magicRed, 'removeScaffolding');
  send(magicRed, 'runCode');

  return elems.length;
}

// For minimal typing in the console. E.g:
// e(`#btn3 onClick: {[ () => log('Hello World!') ]}`)
e = str => {
  const wrapped = `//! {[ SweetTalk ]} {< Descartes >}\n{[${str}]}`;
  return eval(compile_with_directive(wrapped, {
    SweetTalk: ST_with_holes_to_JS,
    Descartes: compile_descartes_with_holes,
  }));
};

// === ID OBJ MODEL STUFF ===

/*
parseAsObjModel = function() {
  boxGraph.connectors.forEach(a => send(a, 'checkIfSeparator'));

  const vt = send(boxGraph, 'boxNamed:', 'Vtable');
  id_vtable_lookup = send(vt, 'methodAt:', 'lookup');

  id_send   = send(send(boxGraph, 'boxNamed:', 'id_send'), 'asJSFunc');
  id_bind   = send(send(boxGraph, 'boxNamed:', 'id_bind'), 'asJSFunc');
  id_vtable = send(send(boxGraph, 'boxNamed:', 'id_vtable'), 'asJSFunc');
}
*/

// Translate the code in id-simple.svg to access the right state...!
/*
id_vtable = (o) => send(o, 'at:', 'vtable');

function id_bind(recv, selector) {
  if (send(recv, 'name') === 'Vtable' && selector === 'lookup')
    return id_vtable_lookup;
  return id_send(id_vtable(recv), 'lookup', selector);
}

function id_send(recv, selector, ...args) {
  let method = id_bind(recv, selector);
  if (!method)
    throw [recv, 'Does Not Understand', selector, ...args];
  let js_func = send(method, 'asJSFunc');
  return js_func(recv, ...args);
}

function vtable_lookup(self, symbol) {
  let method = send(self, 'methodAt:', symbol);
  if (method) return method;
  let parent = send(self, 'at:', 'parent');
  if (parent) return id_send(parent, 'lookup', symbol);
}
*/