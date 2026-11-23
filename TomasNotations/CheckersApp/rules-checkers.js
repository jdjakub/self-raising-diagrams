// GENERATED from TomasNotations/checkers.svg by `cd tests && npm run regenerate` (send(semantics, 'exportJSForApp')).
// Do not edit: change the diagram and regenerate (PRINCIPLES.md Decision 8).

const rules = [
{ piece: "king-1", label: "KING[LU]", before: [[0, 0, null], [1, 1, "king-1"]], after: [[0, 0, "king-1"], [1, 1, null]] },
{ piece: "king-1", label: "KING[RU]", before: [[1, 0, null], [0, 1, "king-1"]], after: [[1, 0, "king-1"], [0, 1, null]] },
{ piece: "king-1", label: "KING[RD]", before: [[0, 0, "king-1"], [1, 1, null]], after: [[0, 0, null], [1, 1, "king-1"]] },
{ piece: "king-1", label: "KING[LD]", before: [[1, 0, "king-1"], [0, 1, null]], after: [[1, 0, null], [0, 1, "king-1"]] },
{ piece: "king-2", label: "KING[LU]", before: [[0, 0, null], [1, 1, "king-2"]], after: [[0, 0, "king-2"], [1, 1, null]] },
{ piece: "king-2", label: "KING[RU]", before: [[1, 0, null], [0, 1, "king-2"]], after: [[1, 0, "king-2"], [0, 1, null]] },
{ piece: "king-2", label: "KING[RD]", before: [[0, 0, "king-2"], [1, 1, null]], after: [[0, 0, null], [1, 1, "king-2"]] },
{ piece: "king-2", label: "KING[LD]", before: [[1, 0, "king-2"], [0, 1, null]], after: [[1, 0, null], [0, 1, "king-2"]] },
{ piece: "regular-1", label: "REGULAR", before: [[0, 0, null], [1, 1, "regular-1"]], after: [[0, 0, "regular-1"], [1, 1, null]] },
{ piece: "regular-1", label: "REGULAR", before: [[1, 0, null], [0, 1, "regular-1"]], after: [[1, 0, "regular-1"], [0, 1, null]] },
{ piece: "regular-2", label: "REGULAR", before: [[0, 0, "regular-2"], [1, 1, null]], after: [[0, 0, null], [1, 1, "regular-2"]] },
{ piece: "regular-2", label: "REGULAR", before: [[1, 0, "regular-2"], [0, 1, null]], after: [[1, 0, null], [0, 1, "regular-2"]] },
{ piece: "king-1", label: "KING_JUMP[RU]", before: [[2, 0, null], [1, 1, "any-2"], [0, 2, "king-1"]], after: [[2, 0, "king-1"], [1, 1, null], [0, 2, null]] },
{ piece: "king-1", label: "KING_JUMP[RD]", before: [[0, 0, "king-1"], [1, 1, "any-2"], [2, 2, null]], after: [[0, 0, null], [1, 1, null], [2, 2, "king-1"]] },
{ piece: "king-2", label: "KING_JUMP[RU]", before: [[2, 0, null], [1, 1, "any-1"], [0, 2, "king-2"]], after: [[2, 0, "king-2"], [1, 1, null], [0, 2, null]] },
{ piece: "king-2", label: "KING_JUMP[RD]", before: [[0, 0, "king-2"], [1, 1, "any-1"], [2, 2, null]], after: [[0, 0, null], [1, 1, null], [2, 2, "king-2"]] },
{ piece: "king-1", label: "KING_JUMP[LD]", before: [[2, 0, "king-1"], [1, 1, "any-2"], [0, 2, null]], after: [[2, 0, null], [1, 1, null], [0, 2, "king-1"]] },
{ piece: "king-1", label: "KING_JUMP[LU]", before: [[0, 0, null], [1, 1, "any-2"], [2, 2, "king-1"]], after: [[0, 0, "king-1"], [1, 1, null], [2, 2, null]] },
{ piece: "king-2", label: "KING_JUMP[LD]", before: [[2, 0, "king-2"], [1, 1, "any-1"], [0, 2, null]], after: [[2, 0, null], [1, 1, null], [0, 2, "king-2"]] },
{ piece: "king-2", label: "KING_JUMP[LU]", before: [[0, 0, null], [1, 1, "any-1"], [2, 2, "king-2"]], after: [[0, 0, "king-2"], [1, 1, null], [2, 2, null]] },
{ piece: "regular-1", label: "REGULAR_JUMP", before: [[2, 0, null], [1, 1, "any-2"], [0, 2, "regular-1"]], after: [[2, 0, "regular-1"], [1, 1, null], [0, 2, null]] },
{ piece: "regular-1", label: "REGULAR_JUMP", before: [[0, 0, null], [1, 1, "any-2"], [2, 2, "regular-1"]], after: [[0, 0, "regular-1"], [1, 1, null], [2, 2, null]] },
{ piece: "regular-2", label: "REGULAR_JUMP", before: [[2, 0, "regular-2"], [1, 1, "any-1"], [0, 2, null]], after: [[2, 0, null], [1, 1, null], [0, 2, "regular-2"]] },
{ piece: "regular-2", label: "REGULAR_JUMP", before: [[0, 0, "regular-2"], [1, 1, "any-1"], [2, 2, null]], after: [[0, 0, null], [1, 1, null], [2, 2, "regular-2"]] }
];

const combinations = {
initial: "start",
terminal: ["e412", "e413", "c423", "c432", "c441", "c424", "c433", "c442", "e459", "end"],
transitions: [
["start", "KING[RU]", "e412"],
["e412", "KING[RU]", "e412"],
["start", "KING_JUMP[RU]", "e413"],
["e412", "KING_JUMP[RU]", "e413"],
["e413", "KING[RU]", "e413"],
["start", "KING[RD]", "c423"],
["c423", "KING[RD]", "c423"],
["start", "KING_JUMP[RD]", "c424"],
["c423", "KING_JUMP[RD]", "c424"],
["start", "KING[LU]", "c432"],
["c432", "KING[LU]", "c432"],
["start", "KING_JUMP[LU]", "c433"],
["c432", "KING_JUMP[LU]", "c433"],
["start", "KING[LD]", "c441"],
["c441", "KING[LD]", "c441"],
["start", "KING_JUMP[LD]", "c442"],
["c441", "KING_JUMP[LD]", "c442"],
["c424", "KING[RD]", "c424"],
["c433", "KING[LU]", "c433"],
["c442", "KING[LD]", "c442"],
["start", "REGULAR", "e459"],
["start", "REGULAR_JUMP", "end"]
]
};

const transforms = [
{ piece: "regular-1", region: "black-king-area", transform: "king-1" },
{ piece: "regular-2", region: "white-king-area", transform: "king-2" }
];

const areas = { "black-king-area": [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0]], "white-king-area": [[0, 7], [1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7], [7, 7]] };
