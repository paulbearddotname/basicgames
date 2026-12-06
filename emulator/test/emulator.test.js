import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeGif } from "./gif.js";
import { GAME_FILES, load, readRoot } from "./load.js";

const E = load();

/**
 * Turns a value from the scripts' context into a plain value, so that
 * assert.deepEqual can compare it with one made here.
 * @param {unknown} value
 */
const plain = (value) => JSON.parse(JSON.stringify(value));

/**
 * Compiles and runs a program, given as lines of .cat text, with a fake
 * screen and keys. -> may be written without its backslash.
 * @param {string[]} source
 * @param {{ steps?: number, keys?: number[] }} [options]
 */
const run = (source, options = {}) => {
    const lines = source.map((line) => line.replace(/(?<!\\)->/g, "\\->"));
    const text = ["%Header Record", "Data Type:PG", "File Name:TEST", "%Data Record", ...lines, "%End"].join("\r\n");
    const program = E.CatLoader.parse(text);
    const display = new E.Display();
    const pressed = [...(options.keys ?? [])];
    const keys = { getkey: () => pressed.shift() ?? 0 };
    const memory = E.Interpreter.memory();
    const vm = new E.Interpreter(E.Parser.compile(program), memory, display, keys);
    vm.step(options.steps ?? 10000);
    return { vm, display, memory, program };
};

/**
 * The value of a variable after a run.
 * @param {Float64Array} vars
 * @param {string} name
 */
const variable = (vars, name) => vars[name.charCodeAt(0) - 65];

test("each game loads, with its name and no unknown tokens", () => {
    const names = GAME_FILES.map((file) => E.CatLoader.fromBytes(readRoot(file)).name);
    assert.deepEqual(names, ["Mines V1", "Mines V7", "Mines 10", "Snake V3"]);
});

test("each game compiles with no Syntax ERRORs", () => {
    for (const file of GAME_FILES) {
        const code = E.Parser.compile(E.CatLoader.fromBytes(readRoot(file)));
        assert.deepEqual(plain(code.filter((instruction) => instruction.op === "error").map((i) => `${file}:${i.line} ${i.message}`)), []);
    }
});

test("games.js holds each game's .cat file, byte for byte", () => {
    assert.deepEqual(plain(E.Games.map((game) => game.file)), GAME_FILES);
    for (const game of E.Games) {
        assert.ok(Buffer.from(game.cat, "base64").equals(readRoot(game.file)), `${game.file} has changed: run emulator/make-games`);
    }
});

test("the listing gives back each file's code, with characters for the arrows", () => {
    for (const file of GAME_FILES) {
        const text = readRoot(file).toString("latin1");
        const data = text.slice(text.indexOf("%Data Record") + 14, text.indexOf("%End")).split("\r\n").slice(0, -1);
        const listing = E.Listing.lines(E.CatLoader.fromBytes(readRoot(file)));
        const back = listing.map((line) => line
            .replaceAll("\u2192", "\\->").replaceAll("\u21d2", "\\=>").replaceAll("\u2260", "\\<>")
            .replaceAll("\u2265", "\\>=").replaceAll("\u2264", "\\<="));
        assert.equal(back.length, data.length);
        back.forEach((line, i) => {
            const expected = (data[i] ?? "").replace(/\\(?:@([0-9A-F]{2})|!mark|theta|r(?![a-z])|[A-Za-z#( ]+)/g, (match, hex) => {
                if (hex) {
                    return String.fromCharCode(parseInt(hex, 16));
                }
                return match === "\\!mark" ? "!" : match === "\\theta" ? "\u03b8" : match.slice(1);
            });
            assert.equal(line.replace(/\s+/g, ""), expected.replace(/\s+/g, ""), `${file} line ${i + 1}`);
        });
    }
});

test("a file that isn't a .cat program is an error", () => {
    assert.throws(() => E.CatLoader.fromBytes(readRoot("mines7.cas")), (error) => error.kind === "Load");
    assert.throws(() => E.CatLoader.parse("%Header Record\r\nData Type:PG\r\n%Data Record\r\n\\Nonsense\r\n%End"), /unknown token/);
});

test("implied multiplication binds tighter than * and /", () => {
    const { memory } = run(["3->A", "12/2A->B", "2A*3->C", "-2^2->D"]);
    assert.equal(variable(memory.vars, "B"), 2);
    assert.equal(variable(memory.vars, "C"), 18);
    assert.equal(variable(memory.vars, "D"), -4);
});

test("Int takes the implied product after it, as in Int 21Ran#+1", () => {
    for (let i = 0; i < 50; i++) {
        const { memory } = run(["\\Int 21\\Ran#+1\\->B"]);
        const value = variable(memory.vars, "B");
        assert.ok(Number.isInteger(value) && value >= 1 && value <= 21, `B is ${value}`);
    }
});

test("comparisons, And, Or and => work", () => {
    const { memory } = run([
        "1=1\\ And 2\\<>3\\=>5->A",
        "1>2\\ Or 2\\>=2\\=>6->B",
        "0.1+0.2=0.3\\=>7->C",
        "1=2\\=>8->D",
    ]);
    assert.deepEqual(["A", "B", "C", "D"].map((name) => variable(memory.vars, name)), [5, 6, 7, 0]);
});

test("If, Then, Else and IfEnd pick a branch", () => {
    const { memory } = run([
        "\\If 1=2",
        "\\Then 1->A",
        "\\Else 2->A",
        "\\IfEnd",
        "\\If 1=1:\\Then 3->B:\\IfEnd",
    ]);
    assert.equal(variable(memory.vars, "A"), 2);
    assert.equal(variable(memory.vars, "B"), 3);
});

test("For, Do and While loops count", () => {
    const { memory } = run([
        "0->S",
        "\\For 1->I \\To 10",
        "S+I->S",
        "\\Next ",
        "0->C",
        "\\Do",
        "C+1->C",
        "\\LpWhile C<5",
        "0->W",
        "\\While W<3",
        "W+1->W",
        "\\WhileEnd",
        "\\For 5->J \\To 1 \\Step -2",
        "\\Next ",
    ]);
    assert.equal(variable(memory.vars, "S"), 55);
    assert.equal(variable(memory.vars, "C"), 5);
    assert.equal(variable(memory.vars, "W"), 3);
    assert.equal(variable(memory.vars, "J"), -1);
});

test("Goto jumps out of a loop to its Lbl", () => {
    const { memory, vm } = run([
        "0->A",
        "\\Do",
        "A+1->A",
        "A=4\\=>\\Goto9",
        "\\LpWhile 1",
        "\\Lbl 9",
    ]);
    assert.equal(variable(memory.vars, "A"), 4);
    assert.equal(vm.status, "done");
});

test("a Goto with no Lbl raises a Go ERROR on its line", () => {
    const { vm } = run(["1->A", "\\Goto3"]);
    assert.equal(vm.status, "error");
    assert.equal(vm.error?.kind, "Go");
    assert.equal(vm.error?.line, 2);
});

test("matrices have a size, can be filled, and check their indexes", () => {
    const { memory } = run(["{2,3}\\->\\Dim \\Mat P", "\\Fill(7,\\Mat P)", "5->\\Mat P[2,3]", "\\Mat P[1,1]+\\Mat P[2,3]->A"]);
    assert.equal(variable(memory.vars, "A"), 12);
    const { vm } = run(["{2,3}\\->\\Dim \\Mat P", "\\Mat P[3,1]->A"]);
    assert.equal(vm.error?.kind, "Dim");
});

test("Locate and strings write to the text screen", () => {
    const { display } = run(['"HELLO"', '"F\\or\\ And"', '\\Locate 3,4,"AB"', "\\Locate 1,5,12.5"]);
    const lines = display.textLines();
    assert.equal(lines[0], "HELLO".padEnd(21));
    assert.equal(lines[1], "For And".padEnd(21));
    assert.equal(lines[3], "  AB".padEnd(21));
    assert.equal(lines[4], "12.5".padEnd(21));
    assert.equal(display.mode, "text");
});

test("?->A asks for a number, typed on the keypad", () => {
    const { vm, memory, display } = run(["?->A", "A*2->B"]);
    assert.equal(vm.status, "input");
    vm.press(72);
    vm.press(71);
    vm.press(31);
    vm.step(100);
    assert.equal(variable(memory.vars, "B"), 20);
    assert.equal(display.textLines()[0]?.trimEnd(), "?10");
});

test("Getkey reads the keys", () => {
    const { memory } = run(["\\Getkey\\->A", "\\Getkey\\->B"], { keys: [31, 0] });
    assert.equal(variable(memory.vars, "A"), 31);
    assert.equal(variable(memory.vars, "B"), 0);
});

test("a key tapped between two Getkeys is still read once", () => {
    const keys = new E.Keypad.KeyState();
    keys.press(28);
    keys.release(28);
    assert.equal(keys.getkey(), 28);
    assert.equal(keys.getkey(), 0);
    keys.press(77);
    assert.equal(keys.getkey(), 77);
    assert.equal(keys.getkey(), 77);
    keys.release(77);
    assert.equal(keys.getkey(), 0);
});

test("Text draws on the graphics screen, and Cls clears it", () => {
    const { display } = run(['\\Text 1,1,"A"']);
    display.render();
    assert.equal(display.mode, "graph");
    assert.ok(display.pixels.some((pixel) => pixel === 1));
    const cleared = run(['\\Text 1,1,"A"', "\\Cls"]).display;
    cleared.render();
    assert.ok(cleared.pixels.every((pixel) => pixel === 0));
});

test("numbers show as the calculator shows them", () => {
    assert.equal(E.Interpreter.format(5), "5");
    assert.equal(E.Interpreter.format(-2.5), "-2.5");
    assert.equal(E.Interpreter.format(1 / 3), "0.3333333333");
    assert.equal(E.Interpreter.format(12345678901), "1.23456789E+10");
});

test("Mines V7 shows its title, then asks how many mines", () => {
    const program = E.CatLoader.fromBytes(readRoot("mines7.cat"));
    const display = new E.Display();
    const keys = new E.Keypad.KeyState();
    const vm = new E.Interpreter(E.Parser.compile(program), E.Interpreter.memory(), display, keys);
    vm.step(500);
    assert.equal(display.textLines()[1], "#   Mine Sweeper    #");
    keys.press(31);
    vm.step(200);
    keys.release(31);
    vm.step(500);
    assert.equal(vm.status, "input");
    assert.equal(display.textLines()[3], "#(between 1 and 147)#");
});

test("Snake starts, and the snake moves", () => {
    const program = E.CatLoader.fromBytes(readRoot("snake3.cat"));
    const display = new E.Display();
    const keys = new E.Keypad.KeyState();
    const vm = new E.Interpreter(E.Parser.compile(program), E.Interpreter.memory(), display, keys);
    vm.step(300);
    keys.press(31);
    vm.step(50);
    keys.release(31);
    vm.step(400);
    assert.equal(vm.status, "running");
    assert.match(display.textLines()[3] ?? "", /\*\*/);
});

test("each instruction keeps its line", () => {
    const { program } = run(["1->A", "2->B"]);
    const code = E.Parser.compile(program);
    assert.deepEqual(plain(code.map((instruction) => instruction.line)), [1, 2, 3]);
});

/**
 * Runs a game with no keys pressed, and returns every screen it shows
 * along the way, as pixels.
 * @param {string} file
 * @param {number} steps
 * @returns {Uint8Array[]}
 */
const screens = (file, steps) => {
    const display = new E.Display();
    const vm = new E.Interpreter(E.Parser.compile(E.CatLoader.fromBytes(readRoot(file))), E.Interpreter.memory(), display, new E.Keypad.KeyState());
    /** @type {Uint8Array[]} */
    const seen = [];
    for (let i = 0; i < steps; i++) {
        vm.step(1);
        if (display.dirty) {
            display.render();
            display.dirty = false;
            seen.push(display.pixels.slice());
        }
    }
    return seen;
};

/**
 * The fewest pixels by which a screenshot differs from any screen shown.
 * @param {Uint8Array} frame
 * @param {Uint8Array[]} shown
 */
const fewestDifferences = (frame, shown) => Math.min(...shown.map((pixels) => {
    let differences = 0;
    for (let i = 0; i < frame.length; i++) {
        if (frame[i] !== pixels[i]) {
            differences++;
        }
    }
    return differences;
}));

test("the text screen matches each text game's screenshots, pixel for pixel", () => {
    for (const game of ["mines1", "mines7", "snake3"]) {
        const shown = screens(`${game}.cat`, 1500);
        const gif = decodeGif(new URL(`../../${game}.gif`, import.meta.url));
        gif.frames.forEach((frame, i) => {
            assert.equal(fewestDifferences(frame, shown), 0, `${game}.gif frame ${i + 1}`);
        });
    }
});

test("Text matches Mines 10's screenshot, apart from what its older version didn't draw", () => {
    // The screenshot's version of the game had no borders of # on rows 1 and 55, and no commas
    const shown = screens("mines10.cat", 1500);
    const gif = decodeGif(new URL("../../mines10.gif", import.meta.url));
    const frame = gif.frames[1] ?? new Uint8Array();
    const unchanged = (/** @type {Uint8Array} */ pixels) => pixels.map((pixel, i) => {
        const y = Math.floor(i / 128);
        return (y >= 1 && y <= 5) || (y >= 55 && y <= 59) ? 0 : pixel;
    });
    assert.ok(fewestDifferences(unchanged(frame), shown.map(unchanged)) <= 10);
});

test("the listing labels keywords, strings, numbers, variables and operators", () => {
    const { program } = run(['\\Locate 1,2,"A\\ And B":3->\\theta']);
    const spans = plain(E.Listing.spans(program)[0]);
    assert.deepEqual(spans, [
        { kind: "keyword", text: "Locate " },
        { kind: "number", text: "1" },
        { kind: "text", text: "," },
        { kind: "number", text: "2" },
        { kind: "text", text: "," },
        { kind: "string", text: '"A And B"' },
        { kind: "text", text: ":" },
        { kind: "number", text: "3" },
        { kind: "operator", text: "\u2192" },
        { kind: "variable", text: "\u03b8" },
    ]);
});

test("the small font's characters have their own widths, and a space is 4 pixels", () => {
    assert.equal(E.Font.small("M")?.width, 5);
    assert.equal(E.Font.small("i")?.width, 2);
    assert.equal(E.Font.small(" "), null);
    assert.equal(E.Font.SMALL_SPACE, 4);
});
