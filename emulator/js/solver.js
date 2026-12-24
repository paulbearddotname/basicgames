// @ts-check
"use strict";

/**
 * Works out where the mines can be on a Minesweeper field, from the numbers
 * that show and how many mines there are.
 */
const Solver = (() => {
    /** The most steps spent on one part of the field, before estimating it. */
    const MAX_STEPS = 200000;

    /**
     * A field, as the player sees it. Its squares are numbered from 0, row by row.
     * @typedef {object} Field
     * @property {number} rows
     * @property {number} cols
     * @property {number} mines How many mines it hides
     * @property {number} mineCols How many columns, from the left, can hide a mine
     * @property {readonly number[]} squares Each square's number, or HIDDEN or more
     */

    /**
     * Squares touching the same numbers, which are all as likely to be mines.
     * @typedef {object} Group
     * @property {number[]} squares
     * @property {number[]} clues The numbers they touch, as indexes of the clues
     */

    /**
     * The ways to place mines in groups that depend on each other, by how
     * many mines each uses.
     * @typedef {object} Part
     * @property {Group[]} groups
     * @property {number[]} ways
     * @property {number[][]} mined For each group, the ways that make one of its squares a mine
     * @property {number[][]} clear For each group, the ways that leave one of its squares clear
     * @property {boolean} estimated Whether there were too many ways to count
     */

    /** The value of a square that isn't cleared. A marked square's is higher. */
    const HIDDEN = 9;

    /**
     * The squares touching a square.
     * @param {Field} field
     * @param {number} square
     * @returns {number[]}
     */
    const neighbours = (field, square) => {
        const row = Math.floor(square / field.cols);
        const col = square % field.cols;
        const found = [];
        for (let r = Math.max(0, row - 1); r <= Math.min(field.rows - 1, row + 1); r++) {
            for (let c = Math.max(0, col - 1); c <= Math.min(field.cols - 1, col + 1); c++) {
                if (r !== row || c !== col) {
                    found.push(r * field.cols + c);
                }
            }
        }
        return found;
    };

    /**
     * Whether a square could be a mine, before looking at the numbers.
     * @param {Field} field
     * @param {number} square
     */
    const canHide = (field, square) => (field.squares[square] ?? 0) >= HIDDEN && square % field.cols < field.mineCols;

    /**
     * The numbers that show, each with the squares it counts mines in.
     * @param {Field} field
     * @returns {{ mines: number, squares: number[] }[]}
     */
    const cluesOf = (field) => field.squares.flatMap((value, square) => {
        const squares = value < HIDDEN ? neighbours(field, square).filter((near) => canHide(field, near)) : [];
        return squares.length > 0 ? [{ mines: value, squares }] : [];
    });

    /**
     * The number of ways to choose some of a number of things.
     * @param {number} from
     * @param {number} count
     */
    const choose = (from, count) => {
        if (count < 0 || count > from) {
            return 0;
        }
        let ways = 1;
        for (let i = 1; i <= Math.min(count, from - count); i++) {
            ways = ways * (from - i + 1) / i;
        }
        return Math.round(ways);
    };

    /**
     * Combines the ways of two parts, each by how many mines it uses.
     * @param {readonly number[]} a
     * @param {readonly number[]} b
     */
    const combine = (a, b) => {
        /** @type {number[]} */
        const ways = new Array(a.length + b.length - 1).fill(0);
        a.forEach((x, i) => b.forEach((y, j) => {
            ways[i + j] = (ways[i + j] ?? 0) + x * y;
        }));
        return ways;
    };

    /**
     * Counts the ways to place mines in groups that depend on each other.
     * @param {Group[]} groups In an order that keeps groups with the same clues together
     * @param {{ mines: number, squares: number[] }[]} clues
     * @returns {Part}
     */
    const count = (groups, clues) => {
        const most = groups.reduce((sum, group) => sum + group.squares.length, 0);
        const zeros = () => /** @type {number[]} */ (new Array(most + 1).fill(0));
        /** @type {Part} */
        const part = { groups, ways: zeros(), mined: groups.map(zeros), clear: groups.map(zeros), estimated: false };
        const needed = clues.map((clue) => clue.mines);
        const free = clues.map((clue) => clue.squares.length);
        /** @type {number[]} */
        const chosen = [];
        let steps = 0;

        /** @param {number} index @param {number} mines @param {number} ways */
        const place = (index, mines, ways) => {
            steps++;
            if (steps > MAX_STEPS) {
                return;
            }
            const group = groups[index];
            if (!group) {
                part.ways[mines] = (part.ways[mines] ?? 0) + ways;
                groups.forEach(({ squares }, i) => {
                    const here = chosen[i] ?? 0;
                    const [mined = [], clear = []] = [part.mined[i], part.clear[i]];
                    mined[mines] = (mined[mines] ?? 0) + ways * here / squares.length;
                    clear[mines] = (clear[mines] ?? 0) + ways * (squares.length - here) / squares.length;
                });
                return;
            }
            const size = group.squares.length;
            for (const clue of group.clues) {
                free[clue] = (free[clue] ?? 0) - size;
            }
            for (let here = 0; here <= size; here++) {
                const fits = group.clues.every((clue) => {
                    const left = (needed[clue] ?? 0) - here;
                    return left >= 0 && left <= (free[clue] ?? 0);
                });
                if (fits) {
                    for (const clue of group.clues) {
                        needed[clue] = (needed[clue] ?? 0) - here;
                    }
                    chosen[index] = here;
                    place(index + 1, mines + here, ways * choose(size, here));
                    for (const clue of group.clues) {
                        needed[clue] = (needed[clue] ?? 0) + here;
                    }
                }
            }
            for (const clue of group.clues) {
                free[clue] = (free[clue] ?? 0) + size;
            }
        };
        place(0, 0, 1);

        if (steps > MAX_STEPS) {
            // Too many ways to count: go by the most worrying number each group touches
            const risks = groups.map((group) => Math.min(0.99, Math.max(0.01, ...group.clues.map((clue) => {
                const { mines, squares } = clues[clue] ?? { mines: 0, squares: [0] };
                return mines / squares.length;
            }))));
            const mines = Math.round(groups.reduce((sum, group, i) => sum + group.squares.length * (risks[i] ?? 0), 0));
            part.ways = zeros();
            part.ways[mines] = 1;
            part.mined = risks.map((risk) => Object.assign(zeros(), { [mines]: risk }));
            part.clear = risks.map((risk) => Object.assign(zeros(), { [mines]: 1 - risk }));
            part.estimated = true;
        }
        return part;
    };

    /**
     * Splits the squares next to numbers into parts that don't depend on each other.
     * @param {Field} field
     * @returns {{ parts: Part[], open: number[] }} The parts, and the squares touching no number
     */
    const split = (field) => {
        const clues = cluesOf(field);
        /** @type {Map<number, number[]>} */
        const touching = new Map();
        clues.forEach((clue, index) => {
            for (const square of clue.squares) {
                touching.set(square, [...touching.get(square) ?? [], index]);
            }
        });
        /** @type {Map<string, Group>} */
        const groups = new Map();
        for (const [square, touched] of touching) {
            const key = touched.join();
            const group = groups.get(key);
            if (group) {
                group.squares.push(square);
            } else {
                groups.set(key, { squares: [square], clues: touched });
            }
        }
        /** @type {Group[][]} */
        const byClue = clues.map(() => []);
        for (const group of groups.values()) {
            for (const clue of group.clues) {
                byClue[clue]?.push(group);
            }
        }
        /** @type {Part[]} */
        const parts = [];
        /** @type {Set<Group>} */
        const seen = new Set();
        for (const first of groups.values()) {
            if (seen.has(first)) {
                continue;
            }
            seen.add(first);
            // The array grows as it's walked, one clue's groups at a time
            const linked = [first];
            for (const group of linked) {
                for (const other of group.clues.flatMap((clue) => byClue[clue] ?? [])) {
                    if (!seen.has(other)) {
                        seen.add(other);
                        linked.push(other);
                    }
                }
            }
            parts.push(count(linked, clues));
        }
        const open = field.squares.flatMap((_, square) => (canHide(field, square) && !touching.has(square) ? [square] : []));
        return { parts, open };
    };

    /**
     * How likely each square is to be a mine: exactly 0 if it can't be, and
     * exactly 1 if it must be.
     * @param {Field} field
     * @returns {{ risks: number[], ways: number }} The risks, and how many ways the mines can be placed
     */
    const solve = (field) => {
        const { parts, open } = split(field);
        const risks = field.squares.map(() => 0);
        let total = 0;

        /** @param {number} mined @param {number} clear */
        const risk = (mined, clear) => (mined === 0 ? 0 : clear === 0 ? 1 : mined / (mined + clear));

        parts.forEach((part, index) => {
            const others = parts.filter((_, i) => i !== index).reduce((ways, other) => combine(ways, other.ways), [1]);
            // The ways to place the rest of the mines, by how many this part uses
            const rest = part.ways.map((_, mines) => others.reduce(
                (sum, ways, used) => sum + ways * choose(open.length, field.mines - mines - used), 0));
            /** @param {number[]} [ways] */
            const weigh = (ways = []) => ways.reduce((sum, value, mines) => sum + value * (rest[mines] ?? 0), 0);
            part.groups.forEach((group, i) => {
                const value = risk(weigh(part.mined[i]), weigh(part.clear[i]));
                for (const square of group.squares) {
                    risks[square] = value;
                }
            });
        });

        let mined = 0;
        let clear = 0;
        parts.reduce((ways, part) => combine(ways, part.ways), [1]).forEach((ways, used) => {
            const left = field.mines - used;
            const all = ways * choose(open.length, left);
            total += all;
            mined += all * left;
            clear += all * (open.length - left);
        });
        for (const square of open) {
            risks[square] = risk(mined, clear);
        }
        return { risks, ways: parts.some((part) => part.estimated) ? Infinity : total };
    };

    /**
     * Lists every way the mines can be placed, each as its squares in order.
     * Only for a field with few ways, as solve() counts them.
     * @param {Field} field
     * @param {readonly number[]} risks From solve()
     * @returns {number[][]}
     */
    const list = (field, risks) => {
        const clues = cluesOf(field);
        const sure = risks.flatMap((risk, square) => (risk === 1 ? [square] : []));
        const unsure = risks.flatMap((risk, square) => (risk > 0 && risk < 1 ? [square] : []));
        const touching = unsure.map((square) => clues.flatMap((clue, i) => (clue.squares.includes(square) ? [i] : [])));
        const needed = clues.map((clue) => clue.mines - clue.squares.filter((square) => risks[square] === 1).length);
        const free = clues.map((clue) => clue.squares.filter((square) => unsure.includes(square)).length);
        /** @type {number[][]} */
        const found = [];

        /** @param {number} index @param {number[]} mines */
        const place = (index, mines) => {
            const left = field.mines - sure.length - mines.length;
            if (left < 0 || left > unsure.length - index) {
                return;
            }
            const square = unsure[index];
            if (square === undefined) {
                found.push([...sure, ...mines].sort((a, b) => a - b));
                return;
            }
            const touched = touching[index] ?? [];
            for (const mine of [1, 0]) {
                for (const clue of touched) {
                    needed[clue] = (needed[clue] ?? 0) - mine;
                    free[clue] = (free[clue] ?? 0) - 1;
                }
                if (touched.every((clue) => (needed[clue] ?? 0) >= 0 && (needed[clue] ?? 0) <= (free[clue] ?? 0))) {
                    place(index + 1, mine ? [...mines, square] : mines);
                }
                for (const clue of touched) {
                    needed[clue] = (needed[clue] ?? 0) + mine;
                    free[clue] = (free[clue] ?? 0) + 1;
                }
            }
        };
        place(0, []);
        return found;
    };

    return Object.freeze({ HIDDEN, neighbours, solve, list });
})();
