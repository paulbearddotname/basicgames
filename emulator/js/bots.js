// @ts-check
"use strict";

/**
 * Bots that play the games, to win. A bot answers the program's Getkeys in
 * place of the player, so it keeps in step with the game at any speed, and
 * uses only the keys and the parts of the program's memory that the screen
 * shows the player. It never looks where the mines are.
 */
const Bots = (() => {
    const EXE = 31;
    const EXIT = 47;
    const MENU = 48;
    const DEL = 44;
    const F1 = 79;
    const F6 = 29;
    const ALPHA = 77;
    const MARK = 61;
    const UP = 28;
    const DOWN = 37;
    const LEFT = 38;
    const RIGHT = 27;

    /** The codes of the keys 0 to 9. */
    const DIGITS = Object.freeze([71, 72, 62, 52, 73, 63, 53, 74, 64, 54]);

    /**
     * A variable's value.
     * @param {Memory} memory
     * @param {string} name A to Z
     */
    const variable = (memory, name) => memory.vars[name.charCodeAt(0) - 65] ?? 0;

    /**
     * A matrix, or an empty one if the program hasn't made it.
     * @param {Memory} memory
     * @param {string} name
     * @returns {Matrix}
     */
    const matrix = (memory, name) => memory.mats.get(name) ?? { rows: 0, cols: 0, data: new Float64Array() };

    /**
     * The next key to type a number, given what's typed so far.
     * @param {number} typed
     * @param {number} wanted
     * @param {number} clear The key that starts again
     * @param {number} enter The key that finishes
     */
    const typeNumber = (typed, wanted, clear, enter) => {
        if (typed === wanted) {
            return enter;
        }
        const [have, want] = [typed === 0 ? "" : String(typed), String(wanted)];
        return want.startsWith(have) ? DIGITS[Number(want[have.length])] ?? clear : clear;
    };

    /**
     * What a bot does when the program reads the keys, in one part of the program.
     * @typedef {object} Part
     * @property {string} from Text in the part's first line. Parts are in the program's order.
     * @property {number} [wait] How many Getkeys to let pass first, so that people can read the screen
     * @property {(memory: Memory) => number} key The key to press, or 0 for none
     */

    /** Plays one run of a program. */
    class Bot {
        /** @type {{ line: number, part: Part }[]} */
        #parts;
        /** What to type when the program asks for a number. */
        #answer;
        #typed = 0;
        /** @type {Part | null} */
        #current = null;
        #waited = 0;
        #letGo = false;

        /** The key pressed last, until the page has shown it, or 0. */
        pressed = 0;

        /**
         * @param {{ line: number, part: Part }[]} parts Each part, and the line it starts on
         * @param {number} answer
         */
        constructor(parts, answer) {
            this.#parts = parts;
            this.#answer = [...String(answer)].map((digit) => DIGITS[Number(digit)] ?? 0).concat(EXE);
        }

        /**
         * The key the bot holds down as the program reads the keys, or 0.
         * @param {number} line The line with the Getkey, counted from 1
         * @param {Memory} memory
         * @returns {number}
         */
        getkey(line, memory) {
            const part = this.#parts.findLast((candidate) => candidate.line <= line)?.part ?? null;
            if (part !== this.#current) {
                this.#current = part;
                this.#waited = 0;
            }
            // Let go of each key before the next, as some programs wait for that
            if (!part || this.#letGo) {
                this.#letGo = false;
                return 0;
            }
            if (this.#waited < (part.wait ?? 0)) {
                this.#waited++;
                return 0;
            }
            const key = part.key(memory);
            this.#letGo = key !== 0;
            this.pressed = key || this.pressed;
            return key;
        }

        /** The next key to press while the program asks for a number with ?. */
        answer() {
            const key = this.#answer[this.#typed] ?? EXE;
            this.#typed = (this.#typed + 1) % this.#answer.length;
            this.pressed = key;
            return key;
        }
    }

    /**
     * Plays Minesweeper: clears every square that must be clear, and marks
     * every one that must be a mine. When neither is left, it clears the
     * square least likely to be a mine. Once only a few ways to place the
     * mines are left, it marks each in turn instead, because a wrong mark
     * does no harm, and the game says at once when every mine is marked.
     * @param {string} unmarked The variable that counts the mines not marked yet
     * @param {number} mineCols How many columns the game hides mines in
     * @returns {(memory: Memory) => number}
     */
    const minesweeper = (unmarked, mineCols) => {
        const MAX_TRIES = 30;
        /** Sets of marks that turned out not to be all the mines. @type {Set<string>} */
        const tried = new Set();
        /** The marked squares and numbers the target was chosen for. */
        let chosenFor = "";
        /** @type {{ square: number, key: number }} */
        let target = { square: 0, key: 0 };

        /**
         * Picks the next square to act on, and the key to press there.
         * @param {readonly number[]} squares
         * @param {Matrix} shown
         * @param {number} cursor
         * @param {number} mines
         * @param {number} marksLeft
         */
        const pick = (squares, shown, cursor, mines, marksLeft) => {
            const field = { rows: shown.rows, cols: shown.cols, mines, mineCols: Math.min(mineCols, shown.cols), squares };
            const { risks, ways } = Solver.solve(field);
            const all = squares.map((_, square) => square);
            const hidden = all.filter((square) => (squares[square] ?? 0) >= Solver.HIDDEN);
            /** @param {number} square */
            const marked = (square) => (squares[square] ?? 0) > Solver.HIDDEN;
            /** @param {number} square */
            const risk = (square) => risks[square] ?? 0;
            /** @param {number} square */
            const unsure = (square) => hidden.includes(square) && risk(square) > 0 && risk(square) < 1;
            /** @param {number} square */
            const distance = (square) => Math.abs(Math.floor(square / shown.cols) - Math.floor(cursor / shown.cols))
                + Math.abs(square % shown.cols - cursor % shown.cols);
            /** @param {number[]} candidates */
            const nearest = (candidates) => candidates.reduce((a, b) => (distance(b) < distance(a) ? b : a));
            /** @param {number} square */
            const mark = (square) => ({ square, key: MARK });
            // A marked square can't be cleared until it's unmarked
            /** @param {number} square */
            const clear = (square) => ({ square, key: marked(square) ? MARK : EXE });

            const certain = hidden.filter((square) => {
                if (risk(square) === 1) {
                    return !marked(square) && marksLeft > 0;
                }
                // Clearing a square is only worth it for what its number says about the squares around it
                return risk(square) === 0 && (marked(square) || Solver.neighbours(field, square).some(unsure));
            });
            if (certain.length > 0) {
                const square = nearest(certain);
                return risk(square) === 1 ? mark(square) : clear(square);
            }
            const guessed = hidden.filter((square) => marked(square) && risk(square) < 1);
            if (guessed.length > 0 && hidden.some((square) => risk(square) === 1 && !marked(square))) {
                return mark(nearest(guessed));
            }

            if (ways <= MAX_TRIES) {
                const marks = hidden.filter(marked);
                if (marks.length === mines) {
                    tried.add(marks.join());
                }
                const [first, ...others] = Solver.list(field, risks)
                    .filter((way) => !tried.has(way.join()))
                    .map((way) => ({
                        wrong: marks.filter((square) => !way.includes(square)),
                        missing: way.filter((square) => !marks.includes(square)),
                    }));
                if (first) {
                    const { wrong, missing } = others.reduce((a, b) => (
                        b.wrong.length + b.missing.length < a.wrong.length + a.missing.length ? b : a), first);
                    if (wrong.length + missing.length > 0) {
                        return mark(nearest(wrong.length > 0 ? wrong : missing));
                    }
                }
            }

            const lowest = Math.min(...hidden.map((square) => risk(square) || 1));
            const safest = hidden.filter((square) => (risk(square) || 1) === lowest);
            // Corners, then edges, are the likeliest to have no mines around them
            const fewest = Math.min(...safest.map((square) => Solver.neighbours(field, square).length));
            const best = safest.filter((square) => Solver.neighbours(field, square).length === fewest);
            return best.length > 0 ? clear(nearest(best)) : { square: cursor, key: 0 };
        };

        return (memory) => {
            const shown = matrix(memory, "C");
            const [row, col] = [variable(memory, "M") - 1, variable(memory, "N") - 1];
            const squares = [...shown.data];
            const state = squares.join();
            if (state !== chosenFor) {
                chosenFor = state;
                target = pick(squares, shown, row * shown.cols + col, variable(memory, "J"), variable(memory, unmarked));
            }
            const down = Math.floor(target.square / shown.cols) - row;
            const right = target.square % shown.cols - col;
            if (down === 0 && right === 0) {
                return target.key;
            }
            if (Math.abs(right) >= Math.abs(down)) {
                return right > 0 ? RIGHT : LEFT;
            }
            return down > 0 ? DOWN : UP;
        };
    };

    /**
     * Plays Snake: follows a loop through every square but one, which the
     * snake can go round for ever without meeting itself, and cuts across the
     * loop to food when there's room to.
     * @returns {(memory: Memory) => number}
     */
    const snake = () => {
        const [COLS, ROWS] = [21, 7];
        /** The keys, by the direction in the program's variable G. */
        const KEYS = [UP, RIGHT, DOWN, LEFT];
        const MOVES = [[0, -1], [1, 0], [0, 1], [-1, 0]];

        /** @param {number} col @param {number} row Both counted from 1 */
        const at = (col, row) => (col - 1) * ROWS + row - 1;

        // Down and up the first 18 columns, down the 19th, zigzag up the last
        // two, then back along the top. No loop can have an odd number of
        // squares, so it leaves out one, at column 20 and row 2.
        /** @type {number[]} */
        const loop = [];
        for (let col = 1; col <= 19; col++) {
            for (let i = 0; i < 6; i++) {
                loop.push(at(col, col % 2 === 1 ? 2 + i : 7 - i));
            }
        }
        for (let row = 7; row >= 3; row--) {
            loop.push(...(row % 2 === 1 ? [at(20, row), at(21, row)] : [at(21, row), at(20, row)]));
        }
        loop.push(at(21, 2));
        for (let col = COLS; col >= 1; col--) {
            loop.push(at(col, 1));
        }
        /** Each square's place in the loop, or undefined. @type {Map<number, number>} */
        const places = new Map(loop.map((square, place) => [square, place]));

        /**
         * How far along the loop one square is from another, or -1 if either is off it.
         * @param {number} from
         * @param {number} to
         */
        const ahead = (from, to) => {
            const [a, b] = [places.get(from), places.get(to)];
            return a === undefined || b === undefined ? -1 : (b - a + loop.length) % loop.length;
        };

        /**
         * The squares a snake can move to from a square.
         * @param {number} square
         * @returns {{ square: number, direction: number }[]}
         */
        const exits = (square) => {
            const [col, row] = [Math.floor(square / ROWS) + 1, square % ROWS + 1];
            return MOVES.flatMap(([x = 0, y = 0], direction) => {
                const [c, r] = [col + x, row + y];
                return c >= 1 && c <= COLS && r >= 1 && r <= ROWS ? [{ square: at(c, r), direction }] : [];
            });
        };

        /**
         * How many squares the snake could reach after a move, given that its
         * body moves out of the way as it goes.
         * @param {number} start
         * @param {readonly number[]} body From tail to head
         */
        const room = (start, body) => {
            const clearAt = new Map(body.map((square, i) => [square, i + 1]));
            const seen = new Set([start]);
            let edge = [start];
            for (let time = 2; edge.length > 0; time++) {
                /** @type {number[]} */
                const next = [];
                for (const { square } of edge.flatMap(exits)) {
                    if (!seen.has(square) && (clearAt.get(square) ?? 0) < time) {
                        seen.add(square);
                        next.push(square);
                    }
                }
                edge = next;
            }
            return seen.size;
        };

        /**
         * The snake's squares, from its tail to its head. Mats X and Y hold,
         * for each square of its body, the next one towards the head.
         * @param {Memory} memory
         * @param {number} head
         */
        const bodyOf = (memory, head) => {
            const [xs, ys] = [matrix(memory, "X"), matrix(memory, "Y")];
            const body = [];
            let square = at(variable(memory, "A"), variable(memory, "B"));
            while (square !== head && body.length < COLS * ROWS) {
                body.push(square);
                square = at(xs.data[square] ?? 0, ys.data[square] ?? 0);
            }
            body.push(head);
            return body;
        };

        return (memory) => {
            // ALPHA turns on the game's own way of driving, which the arrows can't steer
            if (variable(memory, "L") === 1) {
                return ALPHA;
            }
            const head = at(variable(memory, "C"), variable(memory, "D"));
            const body = bodyOf(memory, head);
            const food = matrix(memory, "S").data;
            const taken = new Set(body);
            const open = exits(head).filter(({ square }) => !taken.has(square));

            // The snake is in the loop's order if going from square to square never laps the tail
            const tail = body[0] ?? head;
            const steps = body.slice(1).map((square, i) => ahead(body[i] ?? 0, square));
            const inOrder = !steps.includes(-1) && steps.reduce((sum, step) => sum + step, 0) < loop.length;

            /** @type {{ square: number, direction: number } | undefined} */
            let move;
            if (inOrder) {
                // Leave space for the snake to grow by what it might eat before its tail catches
                // up with the shortcut. A long snake takes too long for that, so it takes none.
                const foods = food.reduce((sum, value) => sum + value, 0);
                const limit = body.length > loop.length / 2 ? 0
                    : ahead(head, tail) - 4 - Math.ceil(foods / 5) - Math.ceil(body.length / 25);
                const nearest = Math.min(...loop.flatMap((square) => (food[square] && square !== head ? [ahead(head, square)] : [])));
                const reach = Math.min(limit, nearest);
                /** @param {{ square: number }} option */
                const along = ({ square }) => ahead(head, square);
                move = open.filter((option) => along(option) === 1 || (along(option) > 1 && along(option) <= reach))
                    .reduce((/** @type {typeof move} */ a, b) => (a && along(a) > along(b) ? a : b), undefined);
            }
            if (!move) {
                // After the player's turn, the snake may cross the loop: keep to the open until it doesn't
                const options = open.map((option) => ({ ...option, room: room(option.square, body), along: ahead(head, option.square) }));
                const enough = options.filter((option) => option.room > body.length);
                move = (enough.length > 0 ? enough : options).reduce((/** @type {typeof options[number] | undefined} */ a, b) => {
                    if (!a) {
                        return b;
                    }
                    if ((a.along === 1) !== (b.along === 1) && enough.length > 0) {
                        return a.along === 1 ? a : b;
                    }
                    return b.room > a.room ? b : a;
                }, undefined);
            }
            if (!move || move.direction + 1 === variable(memory, "G")) {
                return 0;
            }
            return KEYS[move.direction] ?? 0;
        };
    };

    /** @param {number} code @returns {() => number} */
    const press = (code) => () => code;

    /**
     * Each game's bot, by the program's name: the parts of the program that
     * read the keys, and how many mines to answer a ? with. The number of
     * mines makes about one square in ten a mine.
     * @type {Readonly<Record<string, () => { parts: Part[], answer: number }>>}
     */
    const GAMES = Object.freeze({
        "Mines V1": () => ({
            answer: 0,
            parts: [
                { from: "Lbl 2", wait: 30, key: press(MENU) },
                { from: "Lbl 4", wait: 10, key: (memory) => typeNumber(variable(memory, "J"), 10, F1, F6) },
                { from: "Lbl 7", key: minesweeper("X", 13) },
                { from: "Lbl 8", wait: 60, key: press(MENU) },
                { from: "Lbl 1", wait: 30, key: press(F6) },
            ],
        }),
        "Mines V7": () => ({
            answer: 15,
            parts: [
                { from: "Lbl 1", wait: 8, key: press(EXE) },
                { from: "Lbl 7", key: minesweeper("X", 21) },
                { from: "Lbl 8", wait: 20, key: press(MENU) },
            ],
        }),
        "Mines 10": () => ({
            answer: 0,
            parts: [
                { from: "Lbl 1", wait: 8, key: press(EXE) },
                { from: "Sweeper Instructions", wait: 30, key: press(EXE) },
                {
                    from: "How many mines",
                    wait: 10,
                    // Q counts the digits after a decimal point
                    key: (memory) => (variable(memory, "Q") > 0 ? DEL : typeNumber(variable(memory, "Z"), 20, DEL, EXE)),
                },
                { from: "Please wait", key: press(0) },
                // The field has 31 columns, but the program only hides mines in the first 21
                { from: "Lbl 7", key: minesweeper("P", 21) },
                { from: "Game Saved", wait: 30, key: press(EXIT) },
                { from: "Lbl 8", wait: 20, key: press(MENU) },
            ],
        }),
        "Snake V3": () => ({
            answer: 0,
            parts: [
                { from: "Snake", wait: 8, key: press(EXE) },
                { from: "Getkey→H", key: snake() },
                { from: "If H=77", key: press(0) },
                // DEL pauses the game, and starts it again
                { from: "Getkey→θ", key: press(DEL) },
                { from: "If θ=47", key: press(0) },
                { from: "you're dead", wait: 60, key: press(EXE) },
            ],
        }),
    });

    /**
     * Makes a new bot for a program.
     * @param {Program} program
     * @returns {Bot | null} Or null if there's none for it, or it isn't the version the bot knows
     */
    const forProgram = (program) => {
        const game = Object.hasOwn(GAMES, program.name) ? GAMES[program.name]?.() : undefined;
        if (!game) {
            return null;
        }
        const lines = Listing.lines(program);
        const parts = [];
        let line = 0;
        for (const part of game.parts) {
            const index = lines.findIndex((text, i) => i >= line && text.includes(part.from));
            if (index === -1) {
                return null;
            }
            line = index + 1;
            parts.push({ line, part });
        }
        return new Bot(parts, game.answer);
    };

    return Object.freeze({ forProgram });
})();
