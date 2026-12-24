// Loads the emulator's scripts into Node for the tests, as the page does:
// classic scripts, run in order in one shared global scope.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const JS = new URL("../js/", import.meta.url);
const ROOT = new URL("../../", import.meta.url);

// The scripts that don't use the DOM, in the order the page loads them
const SCRIPTS = [
    "errors.js",
    "tokens.js",
    "cat.js",
    "listing.js",
    "parser.js",
    "interpreter.js",
    "font.js",
    "screen.js",
    "keypad.js",
    "games.js",
    "solver.js",
    "bots.js",
];

/**
 * Runs the scripts in a new context and returns their top-level names.
 * @returns {Record<string, any>}
 */
export const load = () => {
    const context = vm.createContext({ TextDecoder, atob, console });
    for (const name of SCRIPTS) {
        const url = new URL(name, JS);
        vm.runInContext(readFileSync(url, "utf8"), context, { filename: fileURLToPath(url) });
    }
    return vm.runInContext(
        "({ CalcError, Tokens, CatLoader, Listing, Parser, Interpreter, Font, Display, Keypad, Games, Solver, Bots })",
        context,
    );
};

/**
 * Reads a file in the repository's root, such as a game's .cat file.
 * @param {string} name
 * @returns {Buffer}
 */
export const readRoot = (name) => readFileSync(new URL(name, ROOT));

/** The games in the repository's root. */
export const GAME_FILES = ["mines1.cat", "mines7.cat", "mines10.cat", "snake3.cat"];
