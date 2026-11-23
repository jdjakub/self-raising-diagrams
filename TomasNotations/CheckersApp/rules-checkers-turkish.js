// GENERATED from TomasNotations/checkers-turkish.svg by `cd tests && npm run regenerate` (send(semantics, 'exportJSForApp')).
// Do not edit: change the diagram and regenerate (PRINCIPLES.md Decision 8).

const rules = [
{ piece: "king-1", label: "KING[R]", before: [[0, 0, "king-1"], [1, 0, null]], after: [[0, 0, null], [1, 0, "king-1"]] },
{ piece: "king-1", label: "KING[L]", before: [[0, 0, null], [1, 0, "king-1"]], after: [[0, 0, "king-1"], [1, 0, null]] },
{ piece: "king-1", label: "KING[U]", before: [[0, 0, null], [0, 1, "king-1"]], after: [[0, 0, "king-1"], [0, 1, null]] },
{ piece: "king-1", label: "KING[D]", before: [[0, 0, "king-1"], [0, 1, null]], after: [[0, 0, null], [0, 1, "king-1"]] },
{ piece: "king-2", label: "KING[R]", before: [[0, 0, "king-2"], [1, 0, null]], after: [[0, 0, null], [1, 0, "king-2"]] },
{ piece: "king-2", label: "KING[L]", before: [[0, 0, null], [1, 0, "king-2"]], after: [[0, 0, "king-2"], [1, 0, null]] },
{ piece: "king-2", label: "KING[U]", before: [[0, 0, null], [0, 1, "king-2"]], after: [[0, 0, "king-2"], [0, 1, null]] },
{ piece: "king-2", label: "KING[D]", before: [[0, 0, "king-2"], [0, 1, null]], after: [[0, 0, null], [0, 1, "king-2"]] },
{ piece: "regular-1", label: "REGULAR", before: [[0, 0, "regular-1"], [1, 0, null]], after: [[0, 0, null], [1, 0, "regular-1"]] },
{ piece: "regular-1", label: "REGULAR", before: [[0, 0, null], [1, 0, "regular-1"]], after: [[0, 0, "regular-1"], [1, 0, null]] },
{ piece: "regular-1", label: "REGULAR", before: [[0, 0, null], [0, 1, "regular-1"]], after: [[0, 0, "regular-1"], [0, 1, null]] },
{ piece: "regular-2", label: "REGULAR", before: [[0, 0, "regular-2"], [1, 0, null]], after: [[0, 0, null], [1, 0, "regular-2"]] },
{ piece: "regular-2", label: "REGULAR", before: [[0, 0, null], [1, 0, "regular-2"]], after: [[1, 0, null], [0, 0, "regular-2"]] },
{ piece: "regular-2", label: "REGULAR", before: [[0, 0, "regular-2"], [0, 1, null]], after: [[0, 0, null], [0, 1, "regular-2"]] },
{ piece: "king-1", label: "KING_JUMP[R]", before: [[2, 0, null], [0, 0, "king-1"], [1, 0, "any-2"]], after: [[2, 0, "king-1"], [0, 0, null], [1, 0, null]] },
{ piece: "king-1", label: "KING_JUMP[L]", before: [[2, 0, "king-1"], [0, 0, null], [1, 0, "any-2"]], after: [[2, 0, null], [0, 0, "king-1"], [1, 0, null]] },
{ piece: "king-1", label: "KING_JUMP[U]", before: [[0, 0, null], [0, 1, "any-2"], [0, 2, "king-1"]], after: [[0, 0, "king-1"], [0, 1, null], [0, 2, null]] },
{ piece: "king-1", label: "KING_JUMP[D]", before: [[0, 0, "king-1"], [0, 1, "any-2"], [0, 2, null]], after: [[0, 0, null], [0, 1, null], [0, 2, "king-1"]] },
{ piece: "king-2", label: "KING_JUMP[R]", before: [[2, 0, null], [0, 0, "king-2"], [1, 0, "any-1"]], after: [[2, 0, "king-2"], [0, 0, null], [1, 0, null]] },
{ piece: "king-2", label: "KING_JUMP[L]", before: [[2, 0, "king-2"], [0, 0, null], [1, 0, "any-1"]], after: [[2, 0, null], [0, 0, "king-2"], [1, 0, null]] },
{ piece: "king-2", label: "KING_JUMP[U]", before: [[0, 0, null], [0, 1, "any-1"], [0, 2, "king-2"]], after: [[0, 0, "king-2"], [0, 1, null], [0, 2, null]] },
{ piece: "king-2", label: "KING_JUMP[D]", before: [[0, 0, "king-2"], [0, 1, "any-1"], [0, 2, null]], after: [[0, 0, null], [0, 1, null], [0, 2, "king-2"]] },
{ piece: "regular-1", label: "REGULAR_JUMP", before: [[2, 0, null], [0, 0, "regular-1"], [1, 0, "any-2"]], after: [[2, 0, "regular-1"], [0, 0, null], [1, 0, null]] },
{ piece: "regular-1", label: "REGULAR_JUMP", before: [[0, 0, null], [1, 0, "any-2"], [2, 0, "regular-1"]], after: [[2, 0, null], [0, 0, "regular-1"], [1, 0, null]] },
{ piece: "regular-2", label: "REGULAR_JUMP", before: [[1, 0, "any-1"], [2, 0, null], [0, 0, "regular-2"]], after: [[0, 0, null], [1, 0, null], [2, 0, "regular-2"]] },
{ piece: "regular-2", label: "REGULAR_JUMP", before: [[2, 0, "regular-2"], [0, 0, null], [1, 0, "any-1"]], after: [[2, 0, null], [1, 0, null], [0, 0, "regular-2"]] },
{ piece: "regular-1", label: "REGULAR_JUMP", before: [[0, 0, null], [0, 1, "any-2"], [0, 2, "regular-1"]], after: [[0, 0, "regular-1"], [0, 1, null], [0, 2, null]] },
{ piece: "regular-2", label: "REGULAR_JUMP", before: [[0, 0, "regular-2"], [0, 1, "any-1"], [0, 2, null]], after: [[0, 0, null], [0, 1, null], [0, 2, "regular-2"]] }
];

const combinations = {
initial: "start",
terminal: ["e157", "e158", "c168", "c177", "c186", "c169", "c178", "c187", "e204", "end"],
transitions: [
["start", "KING[R]", "e157"],
["e157", "KING[R]", "e157"],
["start", "KING_JUMP[R]", "e158"],
["e157", "KING_JUMP[R]", "e158"],
["e158", "KING[R]", "e158"],
["start", "KING[L]", "c168"],
["c168", "KING[L]", "c168"],
["start", "KING_JUMP[L]", "c169"],
["c168", "KING_JUMP[L]", "c169"],
["start", "KING[U]", "c177"],
["c177", "KING[U]", "c177"],
["start", "KING_JUMP[U]", "c178"],
["c177", "KING_JUMP[U]", "c178"],
["start", "KING[D]", "c186"],
["c186", "KING[D]", "c186"],
["start", "KING_JUMP[D]", "c187"],
["c186", "KING_JUMP[D]", "c187"],
["c169", "KING[L]", "c169"],
["c178", "KING[U]", "c178"],
["c187", "KING[D]", "c187"],
["start", "REGULAR", "e204"],
["start", "REGULAR_JUMP", "end"]
]
};

const transforms = [
{ piece: "regular-1", region: "black-king-area", transform: "king-1" },
{ piece: "regular-2", region: "white-king-area", transform: "king-2" }
];

const areas = { "black-king-area": [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0]], "white-king-area": [[0, 7], [1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7], [7, 7]] };
