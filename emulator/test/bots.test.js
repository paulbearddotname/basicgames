import assert from "node:assert/strict";
import { test } from "node:test";
import { GAME_FILES, load, readRoot } from "./load.js";

const E = load();

/**
 * Starts a game with its bot, which plays until setOn(false). The bot's
 * memory has no Mat P, so that looking where the mines are fails.
 * @param {string} file
 * @param {(line: number) => number} [user] The keys pressed before the bot plays
 */
const start = (file, user = () => 0) => {
    const program = E.CatLoader.fromBytes(readRoot(file));
    const bot = E.Bots.forProgram(program);
    const memory = E.Interpreter.memory();
    const fair = {
        vars: memory.vars,
        mats: { get: (/** @type {string} */ name) => {
            assert.notEqual(name, "P", "the bot looked where the mines are");
            return memory.mats.get(name);
        } },
    };
    const display = new E.Display();
    const game = { bot, memory, display, on: true, vm: /** @type {any} */ (null) };
    // Keep what's written, as the graphics screen holds only pixels
    for (const name of ["text", "locate"]) {
        const write = display[name].bind(display);
        display[name] = (/** @type {number} */ a, /** @type {number} */ b, /** @type {string} */ text) => {
            seen.push(text);
            write(a, b, text);
        };
    }
    /** @type {string[]} */
    const seen = [];
    const keys = { getkey: () => (game.on ? bot.getkey(game.vm.line, fair) : user(game.vm.line)) };
    game.vm = new E.Interpreter(E.Parser.compile(program), memory, display, keys);
    return {
        ...game,
        /**
         * Runs until some text is written, and returns it, or null after a number of steps.
         * @param {RegExp} pattern
         * @param {number} steps
         * @returns {string | null}
         */
        until: (pattern, steps) => {
            for (let i = 0; i < steps; i += 20) {
                if (game.vm.status === "input") {
                    game.vm.press(bot.answer());
                }
                game.vm.step(20);
                const found = seen.find((text) => pattern.test(text));
                seen.length = 0;
                if (found !== undefined) {
                    return found;
                }
            }
            return null;
        },
        /** @param {boolean} on */
        setOn: (on) => {
            game.on = on;
        },
    };
};

test("each game has a bot, and other programs have none", () => {
    for (const file of GAME_FILES) {
        const program = E.CatLoader.fromBytes(readRoot(file));
        assert.ok(E.Bots.forProgram(program), file);
        assert.equal(E.Bots.forProgram({ ...program, name: "Other" }), null);
        assert.equal(E.Bots.forProgram({ ...program, lines: program.lines.slice(0, 5) }), null, "a different version of the game");
    }
});

for (const [file, games, wins] of /** @type {const} */ ([["mines1.cat", 20, 8], ["mines7.cat", 20, 8], ["mines10.cat", 20, 15]])) {
    test(`the bot wins most games of ${file}, and starts the next one itself`, () => {
        const game = start(file);
        let won = 0;
        for (let i = 0; i < games; i++) {
            const result = game.until(/WON|won this|DEAD|dead/, 500000);
            assert.ok(result, `game ${i + 1} ended, with status ${game.vm.status}`);
            won += /won/i.test(result) ? 1 : 0;
        }
        assert.ok(won >= wins, `won ${won} of ${games}`);
    });
}

test("the Snake bot stays alive, and scores", () => {
    const game = start("snake3.cat");
    assert.equal(game.until(/you're dead/, 300000), null);
    assert.ok(game.memory.vars[22] + 5 * game.memory.vars[21] > 300);
});

test("the Snake bot stays alive as the snake fills most of the screen", () => {
    const program = E.CatLoader.fromBytes(readRoot("snake3.cat"));
    const bot = E.Bots.forProgram(program);
    const memory = E.Interpreter.memory();
    // VARS makes the snake grow
    const grows = E.Listing.lines(program).findIndex((/** @type {string} */ line) => line.includes("Getkey=58")) + 1;
    /** @type {any} */
    let vm = null;
    const keys = { getkey: () => (vm.line === grows && Math.random() < 0.04 ? 58 : bot.getkey(vm.line, memory)) };
    vm = new E.Interpreter(E.Parser.compile(program), memory, new E.Display(), keys);
    // V counts the times it has grown. The loop has room for 146 squares of snake.
    const grown = () => memory.vars[21];
    for (let i = 0; i < 10000 && grown() < 140; i++) {
        vm.step(100);
    }
    assert.ok(grown() >= 140, `grew ${grown()} times`);
});

test("the bot can take over a game, and give it back", () => {
    const keys = [31, 0, 27, 0, 37, 0];
    let next = 0;
    const game = start("mines10.cat", () => keys[next++ % keys.length] ?? 0);
    game.until(/^H{31}$/, 100000);
    game.vm.step(2000);
    const { mats } = game.memory;
    const cleared = () => [...mats.get("C").data].filter((value) => value < 9).length;
    game.setOn(false);
    const [before, column] = [cleared(), game.memory.vars[13]];
    next = 1;
    game.vm.step(100);
    assert.ok(cleared() > before || game.memory.vars[13] !== column, "the user's keys play");
    if (game.vm.status === "running" && mats.get("C").cols === 31) {
        game.setOn(true);
        assert.ok(game.until(/won this|dead/, 500000));
    }
});

test("the solver counts every way to place the mines", () => {
    const [rows, cols, mines] = [3, 4, 3];
    for (let round = 0; round < 40; round++) {
        /** @type {number[]} */
        const places = [];
        while (places.length < mines) {
            const square = Math.floor(Math.random() * rows * cols);
            if (!places.includes(square)) {
                places.push(square);
            }
        }
        const field = { rows, cols, mines, mineCols: cols, squares: /** @type {number[]} */ ([]) };
        /** @param {number[]} at @param {number} square */
        const touching = (at, square) => E.Solver.neighbours(field, square).filter((/** @type {number} */ near) => at.includes(near)).length;
        field.squares = Array.from({ length: rows * cols }, (_, square) => (
            !places.includes(square) && Math.random() < 0.4 ? touching(places, square) : E.Solver.HIDDEN));

        // Every set of 3 squares that agrees with the numbers
        const ways = [];
        for (let bits = 0; bits < 1 << (rows * cols); bits++) {
            const at = field.squares.flatMap((_, square) => ((bits >> square) & 1 ? [square] : []));
            if (at.length === mines && field.squares.every((value, square) => (
                value === E.Solver.HIDDEN || (!at.includes(square) && touching(at, square) === value)))) {
                ways.push(at);
            }
        }
        const solved = E.Solver.solve(field);
        assert.equal(solved.ways, ways.length);
        field.squares.forEach((_, square) => {
            const expected = ways.filter((way) => way.includes(square)).length / ways.length;
            assert.ok(Math.abs(solved.risks[square] - expected) < 1e-9);
        });
        const listed = [...E.Solver.list(field, solved.risks)].map((/** @type {number[]} */ way) => way.join()).sort();
        assert.deepEqual(listed, ways.map((way) => way.join()).sort());
    }
});
