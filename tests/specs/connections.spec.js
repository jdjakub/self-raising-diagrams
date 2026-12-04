// What a connector connects (PRINCIPLES Decision 11): the background context's
// geometric rule, and which notation answers `connections` where.
const { test, expect } = require('@playwright/test');
const { openFixture, inPage } = require('../lib');

// empty-console loads every script and has no drawing, so init() leaves it alone.
const SANDBOX = 'empty-console.svg';

// In the sandbox, a small drawing in canonical form:
//   C   a 300x200 box, holding
//   B   a box at 150,40 with a text "O" inside it
//   X   a thick connector (stroke 4) from 20,20 to 120,20
// then probe connectors from 400,400 (outside everything) to each test point,
// asking `connections` of each. No titled regions, so the background answers.
test('background context: what a connector end touches', async ({ page }) => {
  const events = await openFixture(page, SANDBOX);
  const result = await page.evaluate(() => {
    const ns = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs, parent) => {
      const e = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      parent.appendChild(e);
      return e;
    };
    const box = (id, x, y, w, h, parent) => {
      const g = el('g', { class: 'boundary-wrapper' }, parent);
      el('rect', { id, class: 'boundary-shape', x, y, width: w, height: h, fill: 'white', stroke: 'black' }, g);
      return el('g', { class: 'shape-interior' }, g);
    };
    const connector = (id, [x1, y1], [x2, y2], parent, width = 1) => {
      const g = el('g', { id, class: 'connector-wrapper is-symmetric',
        'data-end-pts': x1 + ',' + y1 + ' ' + x2 + ',' + y2, 'data-end-outs': '0,0 0,0' }, parent);
      el('path', { class: 'connector-shaft', d: `M ${x1} ${y1} L ${x2} ${y2}`, fill: 'none', stroke: 'black', 'stroke-width': width }, g);
      return g;
    };
    const inC = box('C', 0, 0, 300, 200, svg_parent);
    const inB = box('B', 150, 40, 100, 80, inC);
    const tw = el('g', { id: 'O', class: 'text-wrapper', 'data-string': 'O' }, inB);
    el('text', { x: 180, y: 95, 'font-size': 40 }, tw).textContent = 'O';
    connector('X', [20, 20], [120, 20], inC, 4);

    const bb = tw.getBBox();
    const holeOfO = [bb.x + bb.width / 2, bb.y + bb.height / 2];
    const tips = {
      onOutlineOfB: [150, 80],
      twoPxShortOfB: [148, 80],
      fivePxShortOfB: [145, 80],
      inHoleOfO: holeOfO,
      inStrokeOfX: [70, 21],
      wellAwayFromX: [70, 30],
      outsideEverything: [500, 500],
    };
    const answers = {};
    for (const [name, tip] of Object.entries(tips)) {
      const probe = connector('probe-' + name, [400, 400], tip, svg_parent);
      answers[name] = send(probe, 'connections').map(t => t ? t.id : null);
      probe.remove(); // the probes share their far end, so they would touch each other
    }
    // The console message: everything at a point, innermost first.
    answers.thingsAtHoleOfO = send(svg_parent, 'thingsAt:', holeOfO).map(t => t.id);
    return answers;
  });
  expect(result).toEqual({
    onOutlineOfB: [null, 'B'],
    twoPxShortOfB: [null, 'B'],
    fivePxShortOfB: [null, 'C'],
    inHoleOfO: [null, 'O'],
    inStrokeOfX: [null, 'X'],
    wellAwayFromX: [null, 'C'],
    outsideEverything: [null, null],
    thingsAtHoleOfO: ['O', 'B', 'C'],
  });
  expect(events).toEqual([]);
});

// A connector's own shaft and heads never count, even though its ends lie on them.
test('background context: a connector never touches its own parts', async ({ page }) => {
  await openFixture(page, SANDBOX);
  const result = await page.evaluate(() => {
    const ns = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('class', 'connector-wrapper is-symmetric');
    g.dataset.endPts = '10,10 60,10';
    g.dataset.endOuts = '-1,0 1,0';
    g.innerHTML = '<path xmlns="http://www.w3.org/2000/svg" class="connector-shaft" d="M 10 10 L 60 10" stroke="black"/>'
      + '<polygon xmlns="http://www.w3.org/2000/svg" class="connector-head boundary-shape" points="60,10 52,6 52,14"/>';
    svg_parent.appendChild(g);
    return send(g, 'connections');
  });
  expect(result).toEqual([null, null]);
});

// In a titled region, the region's notation answers: each BoxGraph arrow's
// `connections` is what its BoxGraph says, by the box names it drew.
test('connections in a titled region: the notation in force answers', async ({ page }) => {
  await openFixture(page, 'notational-dispatch.svg');
  const lines = await inPage(page, () => {
    const out = [];
    const name = (t) => (t && t.name !== null ? t.name : '(unnamed)');
    for (const [title, graph] of Object.entries(semantics)) {
      if (!graph || graph.vtable !== 'BoxGraphResults') continue;
      for (const edge of graph.edges) {
        const connector = edgeConnector(edge);
        const answered = send(connector, 'connections');
        const own = send(graph, 'connectionsOf:', edge);
        out.push(title + ' ' + name(edge) + ': '
          + (answered.every((n, i) => n === own[i]) ? 'answered by its BoxGraph: ' : 'NOT by its BoxGraph: ')
          + answered.map(name).join(' -> '));
      }
    }
    return out;
  });
  expect(lines).toEqual([
    'bg1 foo: answered by its BoxGraph: (unnamed) -> (unnamed)',
    'bg2 foo: answered by its BoxGraph: A -> B',
    'bg2 bar: answered by its BoxGraph: A -> C',
    'bg2 baz: answered by its BoxGraph: B -> D',
  ]);
});

// magic-red-id-test has no titled regions, so its page parses to an empty table
// that doesn't answer connectionsOf:, and the background answers (as it does
// for its code box asking `#bidi-arrow connections` during init(), before the parse).
test('connections where no notation answers: the background does', async ({ page }) => {
  await openFixture(page, 'magic-red-id-test.svg');
  const result = await page.evaluate(() =>
    send(document.getElementById('bidi-arrow'), 'connections').map(t => t && t.id));
  expect(result).toEqual(['p1', 'r4']);
});
