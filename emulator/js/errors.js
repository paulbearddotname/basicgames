// @ts-check
"use strict";

/**
 * An error in a program, named as the calculator names it, such as
 * "Syntax" for a Syntax ERROR, or "Load" for a file that can't be read.
 */
class CalcError extends Error {
    /**
     * @param {string} kind The kind of error, such as "Syntax" or "Dim"
     * @param {number} line The program line, counted from 1, or 0 for none
     * @param {string} [detail] What went wrong, for the page
     */
    constructor(kind, line, detail) {
        super(detail ? `${kind} ERROR: ${detail}` : `${kind} ERROR`);
        this.name = "CalcError";
        this.kind = kind;
        this.line = line;
    }
}
