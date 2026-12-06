// @ts-check
"use strict";

/**
 * The token table: each named token's name in .cat files, its id, and the
 * text it shows as, on the screen and in the code section.
 *
 * In a .cat file, a named token is a backslash followed by its name, such as
 * \Locate. Some names end with a space, which is part of the token.
 */
const Tokens = (() => {
    /**
     * @typedef {object} TokenDef
     * @property {string} cat The name after the backslash in a .cat file
     * @property {string} id The token's id, which the parser uses
     * @property {string} text What it shows as
     * @property {boolean} [char] Whether it's a plain character, written with a name
     */

    /** @type {readonly TokenDef[]} */
    const DEFS = Object.freeze([
        // Operators and arrows
        { cat: "->", id: "->", text: "→" },
        { cat: "=>", id: "=>", text: "⇒" },
        { cat: "<>", id: "<>", text: "≠" },
        { cat: ">=", id: ">=", text: "≥" },
        { cat: "<=", id: "<=", text: "≤" },
        { cat: " And ", id: "And", text: " And " },
        { cat: " Or ", id: "Or", text: " Or " },
        { cat: " Xor ", id: "Xor", text: " Xor " },
        { cat: "Not ", id: "Not", text: "Not " },
        { cat: "Disps", id: "Disps", text: "◢" },

        // Characters written with a name
        { cat: "!mark", id: "!", text: "!", char: true },
        { cat: "theta", id: "theta", text: "θ" },
        { cat: "r", id: "r", text: "r" },

        // Words that appear inside strings
        { cat: "and", id: "and", text: "and" },
        { cat: "or", id: "or", text: "or" },

        // Program control
        { cat: "If ", id: "If", text: "If " },
        { cat: "Then ", id: "Then", text: "Then " },
        { cat: "Else ", id: "Else", text: "Else " },
        { cat: "IfEnd", id: "IfEnd", text: "IfEnd" },
        { cat: "For ", id: "For", text: "For " },
        { cat: "To ", id: "To", text: "To " },
        { cat: "Step ", id: "Step", text: "Step " },
        { cat: "Next ", id: "Next", text: "Next" },
        { cat: "While ", id: "While", text: "While " },
        { cat: "WhileEnd", id: "WhileEnd", text: "WhileEnd" },
        { cat: "Do", id: "Do", text: "Do" },
        { cat: "LpWhile ", id: "LpWhile", text: "LpWhile " },
        { cat: "Break", id: "Break", text: "Break" },
        { cat: "Lbl ", id: "Lbl", text: "Lbl " },
        { cat: "Goto", id: "Goto", text: "Goto " },
        { cat: "Stop", id: "Stop", text: "Stop" },
        { cat: "Return ", id: "Return", text: "Return " },

        // Screens
        { cat: "ClrText", id: "ClrText", text: "ClrText" },
        { cat: "Locate ", id: "Locate", text: "Locate " },
        { cat: "Cls", id: "Cls", text: "Cls" },
        { cat: "Text ", id: "Text", text: "Text " },
        { cat: "ViewWindow ", id: "ViewWindow", text: "ViewWindow " },
        { cat: "StoPict ", id: "StoPict", text: "StoPict " },
        { cat: "RclPict ", id: "RclPict", text: "RclPict " },

        // Matrices
        { cat: "Mat ", id: "Mat", text: "Mat " },
        { cat: "Dim ", id: "Dim", text: "Dim " },
        { cat: "Fill(", id: "Fill", text: "Fill(" },

        // Functions
        { cat: "Getkey", id: "Getkey", text: "Getkey" },
        { cat: "Ran#", id: "Ran#", text: "Ran# " },
        { cat: "Int ", id: "Int", text: "Int " },
        { cat: "Intg ", id: "Intg", text: "Intg " },
        { cat: "Frac ", id: "Frac", text: "Frac " },
        { cat: "Abs ", id: "Abs", text: "Abs " },
    ]);

    /** @type {ReadonlyMap<string, TokenDef>} */
    const BY_ID = new Map(DEFS.map((def) => [def.id, def]));

    /**
     * Finds the named token that starts at a position in a line of a .cat
     * file, just after a backslash. Takes the longest name that matches. A
     * name that ends with a space also matches without it, at the end of a
     * line or before another backslash.
     * @param {string} line
     * @param {number} pos
     * @returns {{ def: TokenDef, length: number } | null}
     */
    const match = (line, pos) => {
        /** @type {{ def: TokenDef, length: number } | null} */
        let best = null;
        for (const def of DEFS) {
            let length = 0;
            if (line.startsWith(def.cat, pos)) {
                length = def.cat.length;
            } else if (def.cat.endsWith(" ") && line.startsWith(def.cat.trimEnd(), pos)) {
                length = def.cat.trimEnd().length;
            }
            if (length > 0 && (best === null || length > best.length)) {
                best = { def, length };
            }
        }
        return best;
    };

    /**
     * Whether a token is a named token rather than a single character.
     * @param {Token} token
     * @returns {boolean}
     */
    const isNamed = (token) => token.length > 1 && token.startsWith("\\");

    /**
     * The text a token shows as.
     * @param {Token} token
     * @returns {string}
     */
    const text = (token) => {
        if (!isNamed(token)) {
            return token;
        }
        return BY_ID.get(token.slice(1))?.text ?? token;
    };

    return Object.freeze({ DEFS, match, isNamed, text });
})();
