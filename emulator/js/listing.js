// @ts-check
"use strict";

/**
 * Turns a program's tokens back into code, as the calculator shows it, with
 * each piece labelled for syntax highlighting.
 */
const Listing = (() => {
    /**
     * A piece of a line, and what it is.
     * @typedef {{ kind: "keyword" | "string" | "number" | "variable" | "operator" | "text", text: string }} Span
     */

    const OPERATORS = new Set(["\\->", "\\=>", "\\<>", "\\>=", "\\<=", "\\And", "\\Or", "\\Xor", "\\Not", "+", "-", "*", "/", "^", "=", "<", ">"]);
    const VARIABLES = new Set(["\\theta", "\\r"]);

    /**
     * What kind of piece a token outside a string is.
     * @param {Token} token
     * @returns {Span["kind"]}
     */
    const kind = (token) => {
        if (OPERATORS.has(token)) {
            return "operator";
        }
        if (VARIABLES.has(token) || /^[A-Z]$/.test(token)) {
            return "variable";
        }
        if (Tokens.isNamed(token)) {
            return "keyword";
        }
        if (/^[0-9.]$/.test(token)) {
            return "number";
        }
        return "text";
    };

    /**
     * One line's pieces, with neighbouring pieces of the same kind joined.
     * @param {Token[]} tokens
     * @returns {Span[]}
     */
    const lineSpans = (tokens) => {
        /** @type {Span[]} */
        const spans = [];
        let inString = false;
        for (const token of tokens) {
            /** @type {Span["kind"]} */
            let tokenKind;
            if (token === '"') {
                tokenKind = "string";
                inString = !inString;
            } else {
                tokenKind = inString ? "string" : kind(token);
            }
            const text = Tokens.text(token);
            const last = spans[spans.length - 1];
            // A keyword stays one piece of its own, so that Then Locate shows as two keywords
            if (last && last.kind === tokenKind && tokenKind !== "keyword") {
                last.text += text;
            } else {
                spans.push({ kind: tokenKind, text });
            }
        }
        return spans;
    };

    /**
     * The program's code, one array of pieces per line.
     * @param {Program} program
     * @returns {Span[][]}
     */
    const spans = (program) => program.lines.map(lineSpans);

    /**
     * The program's code, one string per line.
     * @param {Program} program
     * @returns {string[]}
     */
    const lines = (program) => program.lines.map((tokens) => tokens.map(Tokens.text).join(""));

    return Object.freeze({ spans, lines });
})();
