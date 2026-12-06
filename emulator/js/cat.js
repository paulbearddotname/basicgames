// @ts-check
"use strict";

/**
 * Reads programs from .cat files, the text files that CASIO Program-Link
 * (FA-123) writes.
 */
const CatLoader = (() => {
    /**
     * Reads a .cat file's text.
     * @param {string} text
     * @returns {Program}
     */
    const parse = (text) => {
        const lines = text.split(/\r?\n/);
        if (lines[0]?.trim() !== "%Header Record") {
            throw new CalcError("Load", 0, "not a .cat file: it doesn't start with %Header Record");
        }

        /** @type {Map<string, string>} */
        const header = new Map();
        let i = 1;
        for (; i < lines.length && lines[i]?.trim() !== "%Data Record"; i++) {
            const line = lines[i] ?? "";
            const colon = line.indexOf(":");
            if (colon > 0) {
                header.set(line.slice(0, colon), line.slice(colon + 1));
            }
        }
        if (i === lines.length) {
            throw new CalcError("Load", 0, "the file has no %Data Record");
        }
        if (header.get("Data Type") !== "PG") {
            throw new CalcError("Load", 0, "the file holds no program: its Data Type isn't PG");
        }

        /** @type {Token[][]} */
        const program = [];
        let ended = false;
        for (i++; i < lines.length; i++) {
            const line = lines[i] ?? "";
            if (line.trim() === "%End") {
                ended = true;
                break;
            }
            program.push(tokenize(line, program.length + 1));
        }
        if (!ended) {
            throw new CalcError("Load", 0, "the file has no %End line");
        }

        return {
            name: header.get("File Name") ?? "",
            capacity: Number(header.get("Capacity") ?? 0),
            lines: program,
        };
    };

    /**
     * Splits one line of a program into tokens.
     * @param {string} line
     * @param {number} number The line's number, for errors
     * @returns {Token[]}
     */
    const tokenize = (line, number) => {
        /** @type {Token[]} */
        const tokens = [];
        let pos = 0;
        while (pos < line.length) {
            const ch = line.charAt(pos);
            if (ch !== "\\") {
                tokens.push(ch);
                pos++;
                continue;
            }

            // \@25 is the character with the code 0x25
            const hex = /^@([0-9A-Fa-f]{2})/.exec(line.slice(pos + 1));
            if (hex) {
                tokens.push(String.fromCharCode(parseInt(hex[1] ?? "", 16)));
                pos += 4;
                continue;
            }

            const found = Tokens.match(line, pos + 1);
            if (!found) {
                const name = /^\S{0,12}/.exec(line.slice(pos))?.[0] ?? "\\";
                throw new CalcError("Load", number, `unknown token ${name}`);
            }
            tokens.push(found.def.char ? found.def.id : `\\${found.def.id}`);
            pos += 1 + found.length;
        }
        return tokens;
    };

    /**
     * Reads a .cat file's bytes.
     * @param {Uint8Array} bytes
     * @returns {Program}
     */
    const fromBytes = (bytes) => parse(new TextDecoder("latin1").decode(bytes));

    return Object.freeze({ parse, fromBytes });
})();
