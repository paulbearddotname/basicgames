// @ts-check
"use strict";

/**
 * Compiles a program's tokens into a flat list of instructions, with jumps
 * for blocks and loops, so that Goto can jump into and out of them.
 *
 * A statement that can't be parsed becomes an instruction that raises a
 * Syntax ERROR when it runs, as on the calculator, so a program runs up to
 * its first mistake.
 */
const Parser = (() => {
    /**
     * @typedef {{ t: "num", v: number }
     *     | { t: "str", v: string }
     *     | { t: "var", v: number }
     *     | { t: "op", v: string }
     *     | { t: "kw", v: string }
     *     | { t: "sep" }
     *     | { t: "end" }
     *     | { t: "bad", v: string }} Lexeme
     */

    /**
     * An open block, waiting for its end.
     * @typedef {{ type: "if", jf: number, jmp: number }
     *     | { type: "do", start: number, breaks: number[] }
     *     | { type: "while", start: number, jf: number, breaks: number[] }
     *     | { type: "for", v: number, step: Expr, test: number, breaks: number[] }} Block
     */

    const VAR_R = 26;
    const VAR_THETA = 27;
    const SINGLE_OPS = "+-*/^=<>()[]{},?";
    const NAMED_OPS = new Set(["->", "=>", "<>", ">=", "<=", "And", "Or", "Xor"]);

    // Functions whose argument is the next implied product, as in Int 21Ran#
    const FUNCTIONS = Object.freeze({
        /** @param {number} x */
        Int: (x) => Math.trunc(x),
        /** @param {number} x */
        Intg: (x) => Math.floor(x),
        /** @param {number} x */
        Frac: (x) => x - Math.trunc(x),
        /** @param {number} x */
        Abs: (x) => Math.abs(x),
        /** @param {number} x */
        Not: (x) => (x === 0 ? 1 : 0),
    });

    /**
     * Turns a line's tokens into lexemes.
     * @param {Token[]} tokens
     * @returns {Lexeme[]}
     */
    const lex = (tokens) => {
        /** @type {Lexeme[]} */
        const out = [];
        let i = 0;
        while (i < tokens.length) {
            const token = tokens[i] ?? "";
            if (token === " ") {
                i++;
            } else if (/^[0-9.]$/.test(token)) {
                let digits = "";
                while (i < tokens.length && /^[0-9.]$/.test(tokens[i] ?? "")) {
                    digits += tokens[i];
                    i++;
                }
                const value = Number(digits);
                out.push(Number.isNaN(value) ? { t: "bad", v: digits } : { t: "num", v: value });
            } else if (token === '"') {
                let text = "";
                i++;
                while (i < tokens.length && tokens[i] !== '"') {
                    text += Tokens.text(tokens[i] ?? "");
                    i++;
                }
                i++;
                out.push({ t: "str", v: text });
            } else if (/^[A-Z]$/.test(token)) {
                out.push({ t: "var", v: token.charCodeAt(0) - 65 });
                i++;
            } else if (token === "\\r") {
                out.push({ t: "var", v: VAR_R });
                i++;
            } else if (token === "\\theta") {
                out.push({ t: "var", v: VAR_THETA });
                i++;
            } else if (token === ":") {
                out.push({ t: "sep" });
                i++;
            } else if (SINGLE_OPS.includes(token) && token.length === 1) {
                out.push({ t: "op", v: token });
                i++;
            } else if (Tokens.isNamed(token)) {
                const id = token.slice(1);
                out.push(NAMED_OPS.has(id) ? { t: "op", v: id } : { t: "kw", v: id });
                i++;
            } else {
                out.push({ t: "bad", v: token });
                i++;
            }
        }
        out.push({ t: "end" });
        return out;
    };

    /**
     * Turns a value into a number, or raises an error.
     * @param {Value} value
     * @returns {number}
     */
    const num = (value) => {
        if (typeof value !== "number") {
            throw new CalcError("Syntax", 0, "a number is needed here");
        }
        return value;
    };

    /**
     * Whether two numbers are equal, to the calculator's 10 digits.
     * @param {number} a
     * @param {number} b
     * @returns {boolean}
     */
    const equal = (a, b) => a === b || Math.abs(a - b) <= 1e-10 * Math.max(Math.abs(a), Math.abs(b));

    /**
     * Finds a matrix, or raises a Dim ERROR.
     * @param {VM} vm
     * @param {string} name
     * @returns {Matrix}
     */
    const matrix = (vm, name) => {
        const mat = vm.memory.mats.get(name);
        if (!mat) {
            throw new CalcError("Dim", 0, `Mat ${name} has no size`);
        }
        return mat;
    };

    /**
     * The position of a matrix element in its data, or raises a Dim ERROR.
     * @param {Matrix} mat
     * @param {number} row
     * @param {number} col
     * @returns {number}
     */
    const cell = (mat, row, col) => {
        if (!Number.isInteger(row) || !Number.isInteger(col) || row < 1 || col < 1 || row > mat.rows || col > mat.cols) {
            throw new CalcError("Dim", 0, `no element [${row},${col}] in a ${mat.rows}×${mat.cols} matrix`);
        }
        return (row - 1) * mat.cols + (col - 1);
    };

    /**
     * Parses the lexemes of one line.
     */
    class LineParser {
        /** @type {Lexeme[]} */
        #lexemes;
        #pos = 0;

        /** @param {Lexeme[]} lexemes */
        constructor(lexemes) {
            this.#lexemes = lexemes;
        }

        /** @returns {Lexeme} */
        peek() {
            return this.#lexemes[this.#pos] ?? { t: "end" };
        }

        /** @returns {Lexeme} */
        next() {
            const lexeme = this.peek();
            if (lexeme.t !== "end") {
                this.#pos++;
            }
            return lexeme;
        }

        /**
         * Whether the next lexeme is this operator, and if so, takes it.
         * @param {string} op
         * @returns {boolean}
         */
        takeOp(op) {
            const lexeme = this.peek();
            if (lexeme.t === "op" && lexeme.v === op) {
                this.#pos++;
                return true;
            }
            return false;
        }

        /**
         * Whether the next lexeme is this keyword, and if so, takes it.
         * @param {string} kw
         * @returns {boolean}
         */
        takeKw(kw) {
            const lexeme = this.peek();
            if (lexeme.t === "kw" && lexeme.v === kw) {
                this.#pos++;
                return true;
            }
            return false;
        }

        /** @param {string} op */
        expectOp(op) {
            if (!this.takeOp(op)) {
                throw new CalcError("Syntax", 0, `${op} expected`);
            }
        }

        /** Whether the statement has ended, at a colon or the end of the line. */
        atStatementEnd() {
            const t = this.peek().t;
            return t === "sep" || t === "end";
        }

        /** Skips to the end of the line, after an error. */
        skipLine() {
            this.#pos = this.#lexemes.length - 1;
        }

        /**
         * Parses a variable name.
         * @returns {number}
         */
        variable() {
            const lexeme = this.next();
            if (lexeme.t !== "var") {
                throw new CalcError("Syntax", 0, "a variable is needed here");
            }
            return lexeme.v;
        }

        /**
         * Parses a matrix name, after Mat.
         * @returns {string}
         */
        matrixName() {
            const lexeme = this.next();
            if (lexeme.t !== "var" || lexeme.v >= 26) {
                throw new CalcError("Syntax", 0, "a matrix name, A to Z, is needed after Mat");
            }
            return String.fromCharCode(65 + lexeme.v);
        }

        /**
         * Parses a label, after Lbl or Goto: a digit, a letter, r or θ.
         * @returns {string}
         */
        label() {
            const lexeme = this.next();
            if (lexeme.t === "num" && Number.isInteger(lexeme.v) && lexeme.v >= 0 && lexeme.v <= 9) {
                return String(lexeme.v);
            }
            if (lexeme.t === "var") {
                return `v${lexeme.v}`;
            }
            throw new CalcError("Syntax", 0, "a label, 0 to 9 or A to Z, is needed here");
        }

        /**
         * Parses a full expression.
         * @returns {Expr}
         */
        expr() {
            let left = this.and();
            for (;;) {
                if (this.takeOp("Or")) {
                    const a = left;
                    const b = this.and();
                    left = (vm) => (num(a(vm)) !== 0 || num(b(vm)) !== 0 ? 1 : 0);
                } else if (this.takeOp("Xor")) {
                    const a = left;
                    const b = this.and();
                    left = (vm) => ((num(a(vm)) !== 0) !== (num(b(vm)) !== 0) ? 1 : 0);
                } else {
                    return left;
                }
            }
        }

        /** @returns {Expr} */
        and() {
            let left = this.relation();
            while (this.takeOp("And")) {
                const a = left;
                const b = this.relation();
                left = (vm) => (num(a(vm)) !== 0 && num(b(vm)) !== 0 ? 1 : 0);
            }
            return left;
        }

        /** @returns {Expr} */
        relation() {
            let left = this.sum();
            for (;;) {
                const lexeme = this.peek();
                if (lexeme.t !== "op" || !["=", "<>", "<", ">", "<=", ">="].includes(lexeme.v)) {
                    return left;
                }
                this.next();
                const a = left;
                const b = this.sum();
                const compare = {
                    "=": (/** @type {number} */ x, /** @type {number} */ y) => equal(x, y),
                    "<>": (/** @type {number} */ x, /** @type {number} */ y) => !equal(x, y),
                    "<": (/** @type {number} */ x, /** @type {number} */ y) => x < y && !equal(x, y),
                    ">": (/** @type {number} */ x, /** @type {number} */ y) => x > y && !equal(x, y),
                    "<=": (/** @type {number} */ x, /** @type {number} */ y) => x < y || equal(x, y),
                    ">=": (/** @type {number} */ x, /** @type {number} */ y) => x > y || equal(x, y),
                }[lexeme.v] ?? (() => false);
                left = (vm) => (compare(num(a(vm)), num(b(vm))) ? 1 : 0);
            }
        }

        /** @returns {Expr} */
        sum() {
            let left = this.product();
            for (;;) {
                const a = left;
                if (this.takeOp("+")) {
                    const b = this.product();
                    left = (vm) => num(a(vm)) + num(b(vm));
                } else if (this.takeOp("-")) {
                    const b = this.product();
                    left = (vm) => num(a(vm)) - num(b(vm));
                } else {
                    return left;
                }
            }
        }

        /** @returns {Expr} */
        product() {
            let left = this.implied();
            for (;;) {
                const a = left;
                if (this.takeOp("*")) {
                    const b = this.implied();
                    left = (vm) => num(a(vm)) * num(b(vm));
                } else if (this.takeOp("/")) {
                    const b = this.implied();
                    left = (vm) => {
                        const divisor = num(b(vm));
                        if (divisor === 0) {
                            throw new CalcError("Ma", 0, "division by zero");
                        }
                        return num(a(vm)) / divisor;
                    };
                } else {
                    return left;
                }
            }
        }

        /**
         * Implied multiplication, as in 21Ran# or 2(A+1), which binds
         * tighter than * and /.
         * @returns {Expr}
         */
        implied() {
            let left = this.unary();
            while (this.startsValue()) {
                const a = left;
                const b = this.unary();
                left = (vm) => num(a(vm)) * num(b(vm));
            }
            return left;
        }

        /** Whether the next lexeme starts a value, for implied multiplication. */
        startsValue() {
            const lexeme = this.peek();
            return lexeme.t === "num"
                || lexeme.t === "var"
                || (lexeme.t === "op" && (lexeme.v === "(" || lexeme.v === "{"))
                || (lexeme.t === "kw" && ["Mat", "Dim", "Ran#", "Getkey", "Int", "Intg", "Frac", "Abs", "Not"].includes(lexeme.v));
        }

        /** @returns {Expr} */
        unary() {
            if (this.takeOp("-")) {
                const a = this.unary();
                return (vm) => -num(a(vm));
            }
            if (this.takeOp("+")) {
                return this.unary();
            }
            return this.power();
        }

        /** @returns {Expr} */
        power() {
            const base = this.primary();
            if (this.takeOp("^")) {
                const exponent = this.unary();
                return (vm) => {
                    const result = num(base(vm)) ** num(exponent(vm));
                    if (!Number.isFinite(result)) {
                        throw new CalcError("Ma", 0, "the result is out of range");
                    }
                    return result;
                };
            }
            return base;
        }

        /** @returns {Expr} */
        primary() {
            const lexeme = this.next();
            switch (lexeme.t) {
                case "num": {
                    const value = lexeme.v;
                    return () => value;
                }
                case "str": {
                    const value = lexeme.v;
                    return () => value;
                }
                case "var": {
                    const index = lexeme.v;
                    return (vm) => vm.memory.vars[index] ?? 0;
                }
                case "op":
                    if (lexeme.v === "(") {
                        const inner = this.expr();
                        this.takeOp(")");
                        return inner;
                    }
                    if (lexeme.v === "{") {
                        return this.list();
                    }
                    break;
                case "kw":
                    return this.keywordValue(lexeme.v);
                default:
                    break;
            }
            throw new CalcError("Syntax", 0, "a value is needed here");
        }

        /**
         * A list, such as {7,21}, after the {.
         * @returns {Expr}
         */
        list() {
            /** @type {Expr[]} */
            const items = [];
            if (!this.takeOp("}")) {
                do {
                    items.push(this.expr());
                } while (this.takeOp(","));
                this.takeOp("}");
            }
            return (vm) => items.map((item) => num(item(vm)));
        }

        /**
         * A value that starts with a keyword, such as Ran# or Mat A[1,2].
         * @param {string} kw
         * @returns {Expr}
         */
        keywordValue(kw) {
            if (kw === "Ran#") {
                return () => Math.random();
            }
            if (kw === "Getkey") {
                return (vm) => vm.keys.getkey();
            }
            if (kw === "Mat") {
                const name = this.matrixName();
                this.expectOp("[");
                const row = this.expr();
                this.expectOp(",");
                const col = this.expr();
                this.takeOp("]");
                return (vm) => {
                    const mat = matrix(vm, name);
                    return mat.data[cell(mat, num(row(vm)), num(col(vm)))] ?? 0;
                };
            }
            if (kw === "Dim") {
                if (!this.takeKw("Mat")) {
                    throw new CalcError("Syntax", 0, "Mat is needed after Dim");
                }
                const name = this.matrixName();
                return (vm) => {
                    const mat = matrix(vm, name);
                    return [mat.rows, mat.cols];
                };
            }
            const fn = FUNCTIONS[/** @type {keyof typeof FUNCTIONS} */ (kw)];
            if (fn) {
                const arg = this.implied();
                return (vm) => fn(num(arg(vm)));
            }
            throw new CalcError("Syntax", 0, `${Tokens.text(`\\${kw}`).trim()} can't be used in an expression`);
        }

        /**
         * Parses where a -> stores its value.
         * @returns {(vm: VM, value: Value) => void}
         */
        target() {
            if (this.takeKw("Mat")) {
                const name = this.matrixName();
                this.expectOp("[");
                const row = this.expr();
                this.expectOp(",");
                const col = this.expr();
                this.takeOp("]");
                return (vm, value) => {
                    const mat = matrix(vm, name);
                    mat.data[cell(mat, num(row(vm)), num(col(vm)))] = num(value);
                };
            }
            if (this.takeKw("Dim")) {
                if (!this.takeKw("Mat")) {
                    throw new CalcError("Syntax", 0, "Mat is needed after Dim");
                }
                const name = this.matrixName();
                return (vm, value) => {
                    const [rows, cols] = Array.isArray(value) ? value : [];
                    if (Array.isArray(value) && value.length === 2 && rows !== undefined && cols !== undefined
                        && Number.isInteger(rows) && Number.isInteger(cols)
                        && rows >= 1 && cols >= 1 && rows <= 255 && cols <= 255) {
                        vm.memory.mats.set(name, { rows, cols, data: new Float64Array(rows * cols) });
                    } else {
                        throw new CalcError("Dim", 0, "a matrix's size must be {rows,columns}, each 1 to 255");
                    }
                };
            }
            const index = this.variable();
            return (vm, value) => {
                vm.memory.vars[index] = num(value);
            };
        }
    }

    /**
     * Compiles a whole program.
     */
    class Compiler {
        /** @type {Instruction[]} */
        code = [];
        /** @type {Block[]} */
        blocks = [];
        /** @type {Map<string, number>} */
        labels = new Map();
        /** @type {{ at: number, label: string }[]} */
        gotos = [];
        line = 0;

        /**
         * Adds an instruction, and returns its index.
         * @param {Omit<Instruction, "line">} instruction
         * @returns {number}
         */
        emit(instruction) {
            this.code.push({ ...instruction, line: this.line });
            return this.code.length - 1;
        }

        /** The index of the next instruction. */
        get here() {
            return this.code.length;
        }

        /**
         * Points a jump at an index.
         * @param {number} at
         * @param {number} to
         */
        patch(at, to) {
            const instruction = this.code[at];
            if (instruction) {
                instruction.to = to;
            }
        }

        /**
         * The innermost open block, if it's of this type.
         * @template {Block["type"]} T
         * @param {T} type
         * @returns {Extract<Block, { type: T }>}
         */
        top(type) {
            const block = this.blocks[this.blocks.length - 1];
            if (!block || block.type !== type) {
                throw new CalcError("Syntax", 0, `no ${type === "if" ? "If" : type === "do" ? "Do" : type === "while" ? "While" : "For"} to match`);
            }
            return /** @type {Extract<Block, { type: T }>} */ (block);
        }

        /**
         * Compiles one line.
         * @param {Token[]} tokens
         * @param {number} line
         */
        compileLine(tokens, line) {
            this.line = line;
            const parser = new LineParser(lex(tokens));
            while (parser.peek().t !== "end") {
                try {
                    this.statement(parser);
                    if (!parser.atStatementEnd()) {
                        throw new CalcError("Syntax", 0, "unexpected text after the statement");
                    }
                } catch (error) {
                    if (!(error instanceof CalcError)) {
                        throw error;
                    }
                    this.emit({ op: "error", kind: error.kind, message: error.message });
                    parser.skipLine();
                }
                if (parser.peek().t === "sep") {
                    parser.next();
                }
            }
        }

        /**
         * Compiles one statement.
         * @param {LineParser} p
         */
        statement(p) {
            const lexeme = p.peek();
            if (lexeme.t === "sep" || lexeme.t === "end") {
                return;
            }
            if (lexeme.t === "bad") {
                throw new CalcError("Syntax", 0, `unexpected ${lexeme.v}`);
            }
            if (lexeme.t === "kw" && this.keyword(p, lexeme.v)) {
                return;
            }
            if (lexeme.t === "op" && lexeme.v === "?") {
                p.next();
                p.expectOp("->");
                this.emit({ op: "input", set: p.target() });
                return;
            }

            const value = p.expr();
            if (p.takeOp("?")) {
                // "Prompt"?->A shows the prompt, then asks for a number
                this.emit({ op: "eval", f: value });
                p.expectOp("->");
                this.emit({ op: "input", set: p.target() });
            } else if (p.takeOp("->")) {
                this.emit({ op: "store", f: value, set: p.target() });
            } else if (p.takeOp("=>")) {
                const jf = this.emit({ op: "jf", f: value, to: -1 });
                this.statement(p);
                this.patch(jf, this.here);
            } else {
                this.emit({ op: "eval", f: value });
            }
            if (p.takeKw("Disps")) {
                this.emit({ op: "disps" });
            }
        }

        /**
         * Compiles a statement that starts with a keyword. Returns false if
         * the keyword starts an expression instead, such as Mat or Int.
         * @param {LineParser} p
         * @param {string} kw
         * @returns {boolean}
         */
        keyword(p, kw) {
            switch (kw) {
                case "If": {
                    p.next();
                    const jf = this.emit({ op: "jf", f: p.expr(), to: -1 });
                    this.blocks.push({ type: "if", jf, jmp: -1 });
                    return true;
                }
                case "Then":
                    p.next();
                    this.top("if");
                    this.statement(p);
                    return true;
                case "Else": {
                    p.next();
                    const block = this.top("if");
                    block.jmp = this.emit({ op: "jmp", to: -1 });
                    this.patch(block.jf, this.here);
                    block.jf = -1;
                    this.statement(p);
                    return true;
                }
                case "IfEnd": {
                    p.next();
                    const block = this.top("if");
                    this.blocks.pop();
                    this.patch(block.jf, this.here);
                    this.patch(block.jmp, this.here);
                    return true;
                }
                case "Do":
                    p.next();
                    this.blocks.push({ type: "do", start: this.here, breaks: [] });
                    this.statement(p);
                    return true;
                case "LpWhile": {
                    p.next();
                    const block = this.top("do");
                    this.blocks.pop();
                    this.emit({ op: "jt", f: p.expr(), to: block.start });
                    this.patchBreaks(block.breaks);
                    return true;
                }
                case "While": {
                    p.next();
                    const start = this.here;
                    const jf = this.emit({ op: "jf", f: p.expr(), to: -1 });
                    this.blocks.push({ type: "while", start, jf, breaks: [] });
                    return true;
                }
                case "WhileEnd": {
                    p.next();
                    const block = this.top("while");
                    this.blocks.pop();
                    this.emit({ op: "jmp", to: block.start });
                    this.patch(block.jf, this.here);
                    this.patchBreaks(block.breaks);
                    return true;
                }
                case "For": {
                    p.next();
                    const start = p.expr();
                    p.expectOp("->");
                    const v = p.variable();
                    if (!p.takeKw("To")) {
                        throw new CalcError("Syntax", 0, "To is needed in a For");
                    }
                    const limit = p.expr();
                    const step = p.takeKw("Step") ? p.expr() : () => 1;
                    this.emit({ op: "store", f: start, set: (vm, value) => { vm.memory.vars[v] = num(value); } });
                    const test = this.emit({ op: "forTest", v, limit, step, to: -1 });
                    this.blocks.push({ type: "for", v, step, test, breaks: [] });
                    return true;
                }
                case "Next": {
                    p.next();
                    const block = this.top("for");
                    this.blocks.pop();
                    this.emit({ op: "forNext", v: block.v, step: block.step, to: block.test });
                    this.patch(block.test, this.here);
                    this.patchBreaks(block.breaks);
                    return true;
                }
                case "Break": {
                    p.next();
                    const loop = /** @type {Exclude<Block, { type: "if" }> | undefined} */ (
                        [...this.blocks].reverse().find((block) => block.type !== "if"));
                    if (!loop) {
                        throw new CalcError("Syntax", 0, "Break is only allowed in a loop");
                    }
                    loop.breaks.push(this.emit({ op: "jmp", to: -1 }));
                    return true;
                }
                case "Lbl":
                    p.next();
                    this.labels.set(p.label(), this.here);
                    return true;
                case "Goto": {
                    p.next();
                    const label = p.label();
                    this.gotos.push({ at: this.emit({ op: "jmp", to: -1 }), label });
                    return true;
                }
                case "Stop":
                case "Return":
                    p.next();
                    this.emit({ op: "stop" });
                    return true;
                case "ClrText":
                    p.next();
                    this.emit({ op: "run", run: (vm) => vm.screen.clrText() });
                    return true;
                case "Cls":
                    p.next();
                    this.emit({ op: "run", run: (vm) => vm.screen.cls() });
                    return true;
                case "Locate":
                case "Text": {
                    p.next();
                    const a = p.expr();
                    p.expectOp(",");
                    const b = p.expr();
                    p.expectOp(",");
                    const value = p.expr();
                    this.emit({
                        op: "run",
                        run: kw === "Locate"
                            ? (vm) => vm.screen.locate(num(a(vm)), num(b(vm)), Interpreter.format(value(vm)))
                            : (vm) => vm.screen.text(num(a(vm)), num(b(vm)), Interpreter.format(value(vm))),
                    });
                    return true;
                }
                case "ViewWindow": {
                    p.next();
                    /** @type {Expr[]} */
                    const args = [];
                    do {
                        args.push(p.expr());
                    } while (p.takeOp(","));
                    this.emit({
                        op: "run",
                        run: (vm) => {
                            args.forEach((arg) => num(arg(vm)));
                            vm.screen.viewWindow();
                        },
                    });
                    return true;
                }
                case "StoPict":
                case "RclPict": {
                    p.next();
                    const n = p.expr();
                    this.emit({
                        op: "run",
                        run: (vm) => {
                            const picture = num(n(vm));
                            if (!Number.isInteger(picture) || picture < 1 || picture > 6) {
                                throw new CalcError("Arg", 0, "pictures are numbered 1 to 6");
                            }
                            if (kw === "StoPict") {
                                vm.screen.stoPict(picture);
                            } else {
                                vm.screen.rclPict(picture);
                            }
                        },
                    });
                    return true;
                }
                case "Fill": {
                    p.next();
                    const value = p.expr();
                    p.expectOp(",");
                    if (!p.takeKw("Mat")) {
                        throw new CalcError("Syntax", 0, "Fill( needs a matrix");
                    }
                    const name = p.matrixName();
                    p.takeOp(")");
                    this.emit({ op: "run", run: (vm) => matrix(vm, name).data.fill(num(value(vm))) });
                    return true;
                }
                default:
                    return false;
            }
        }

        /** @param {number[]} breaks */
        patchBreaks(breaks) {
            for (const at of breaks) {
                this.patch(at, this.here);
            }
        }

        /**
         * Finishes the program: points each Goto at its Lbl, and any block
         * left open at the end.
         * @returns {Instruction[]}
         */
        finish() {
            this.line = this.line + 1;
            const end = this.emit({ op: "stop" });
            for (const { at, label } of this.gotos) {
                const to = this.labels.get(label);
                const instruction = this.code[at];
                if (to === undefined && instruction) {
                    this.code[at] = { op: "error", kind: "Go", line: instruction.line, message: `Go ERROR: no Lbl ${label.replace(/^v/, "")} for this Goto` };
                } else {
                    this.patch(at, to ?? end);
                }
            }
            for (const instruction of this.code) {
                if (instruction.to === -1) {
                    instruction.to = end;
                }
            }
            return this.code;
        }
    }

    /**
     * Compiles a program into instructions.
     * @param {Program} program
     * @returns {Instruction[]}
     */
    const compile = (program) => {
        const compiler = new Compiler();
        program.lines.forEach((tokens, index) => compiler.compileLine(tokens, index + 1));
        return compiler.finish();
    };

    return Object.freeze({ compile, lex, num, equal });
})();
