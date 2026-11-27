// Dispatch: Smalltalk-style message sending to DOM elements and other objects
// through vtables. Loaded first; everything after it may send messages.
// Hard requirement 1: send, sendNoKw and the vtable dispatch stay global and
// work on raw DOM elements, so the console can `send($0, 'containsPt:', [10, 20])`.
// What DOM elements understand is in dom-vtables.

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
