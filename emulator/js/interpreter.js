// @ts-check
"use strict";

/**
 * Runs a compiled program, a few instructions at a time, so that the page
 * never freezes and a program that never ends can be stopped.
 * @implements {VM}
 */
class Interpreter {
    /** Key codes the interpreter reads while asking for a number. */
    static #INPUT_KEYS = Object.freeze(new Map([
        [71, "0"], [72, "1"], [62, "2"], [52, "3"], [73, "4"],
        [63, "5"], [53, "6"], [74, "7"], [64, "8"], [54, "9"],
        [61, "."], [51, "E"], [41, "-"], [32, "-"],
    ]));
    static #EXE = 31;
    static #DEL = 44;

    /** @type {Instruction[]} */
    #code;
    #pc = 0;
    #input = "";
    #inputRow = 1;

    /**
     * What the program is doing: running, waiting for a number or for EXE,
     * or finished.
     * @type {"running" | "input" | "pause" | "done" | "stopped" | "error"}
     */
    status = "running";

    /** The error that stopped the program, if any. @type {CalcError | null} */
    error = null;

    /**
     * @param {Instruction[]} code
     * @param {Memory} memory
     * @param {ScreenLike} screen
     * @param {KeySource} keys
     */
    constructor(code, memory, screen, keys) {
        this.#code = code;
        this.memory = memory;
        this.screen = screen;
        this.keys = keys;
    }

    /** A new, empty memory. @returns {Memory} */
    static memory() {
        return { vars: new Float64Array(28), mats: new Map(), ans: 0 };
    }

    /**
     * Formats a value for the screen, as the calculator does: up to 10
     * significant digits, and E for powers of 10.
     * @param {Value} value
     * @returns {string}
     */
    static format(value) {
        if (typeof value === "string") {
            return value;
        }
        if (Array.isArray(value)) {
            return `{${value.map((item) => Interpreter.format(item)).join(",")}}`;
        }
        if (Object.is(value, -0) || value === 0) {
            return "0";
        }
        const magnitude = Math.abs(value);
        if (magnitude >= 1e10 || magnitude < 1e-2) {
            const [mantissa = "0", exponent = "0"] = value.toExponential(9).split("e");
            const digits = mantissa.replace(/\.?0+$/, "");
            const power = Number(exponent);
            return `${digits}E${power < 0 ? "-" : "+"}${String(Math.abs(power)).padStart(2, "0")}`;
        }
        return String(Number(value.toPrecision(10)));
    }

    /** The program line that ran last, counted from 1. */
    get line() {
        return this.#code[Math.min(this.#pc, this.#code.length - 1)]?.line ?? 0;
    }

    /**
     * Runs up to a number of instructions. Stops early if the program
     * finishes, or waits for a key.
     * @param {number} budget
     * @returns {number} The number of instructions run
     */
    step(budget) {
        let count = 0;
        while (this.status === "running" && count < budget) {
            count++;
            const instruction = this.#code[this.#pc];
            if (!instruction) {
                this.status = "done";
                break;
            }
            try {
                this.#execute(instruction);
            } catch (error) {
                if (!(error instanceof CalcError)) {
                    throw error;
                }
                this.error = new CalcError(error.kind, instruction.line);
                this.error.message = error.message;
                this.status = "error";
            }
        }
        return count;
    }

    /**
     * Runs one instruction.
     * @param {Instruction} instruction
     */
    #execute(instruction) {
        const next = this.#pc + 1;
        switch (instruction.op) {
            case "eval": {
                const value = this.#value(instruction);
                if (typeof value === "string") {
                    this.screen.print(value);
                } else {
                    this.memory.ans = value;
                }
                this.#pc = next;
                break;
            }
            case "store": {
                const value = this.#value(instruction);
                instruction.set?.(this, value);
                this.memory.ans = value;
                this.#pc = next;
                break;
            }
            case "jf":
                this.#pc = Parser.num(this.#value(instruction)) === 0 ? instruction.to ?? next : next;
                break;
            case "jt":
                this.#pc = Parser.num(this.#value(instruction)) !== 0 ? instruction.to ?? next : next;
                break;
            case "jmp":
                this.#pc = instruction.to ?? next;
                break;
            case "forTest": {
                const value = this.memory.vars[instruction.v ?? 0] ?? 0;
                const limit = Parser.num(instruction.limit?.(this) ?? 0);
                const step = Parser.num(instruction.step?.(this) ?? 1);
                const past = step >= 0 ? value > limit && !Parser.equal(value, limit) : value < limit && !Parser.equal(value, limit);
                this.#pc = past ? instruction.to ?? next : next;
                break;
            }
            case "forNext": {
                const v = instruction.v ?? 0;
                this.memory.vars[v] = (this.memory.vars[v] ?? 0) + Parser.num(instruction.step?.(this) ?? 1);
                this.#pc = instruction.to ?? next;
                break;
            }
            case "run":
                instruction.run?.(this);
                this.#pc = next;
                break;
            case "input":
                this.screen.print("?");
                this.#inputRow = this.screen.inputRow();
                this.#input = "";
                this.status = "input";
                break;
            case "disps":
                this.screen.printRight("- Disp -");
                this.status = "pause";
                this.#pc = next;
                break;
            case "stop":
                this.status = "done";
                break;
            case "error":
                throw new CalcError(instruction.kind ?? "Syntax", instruction.line, instruction.message?.replace(/^\w+ ERROR: /, ""));
            default:
                throw new CalcError("Syntax", instruction.line, `unknown instruction ${instruction.op}`);
        }
    }

    /**
     * Evaluates an instruction's expression.
     * @param {Instruction} instruction
     * @returns {Value}
     */
    #value(instruction) {
        if (!instruction.f) {
            throw new CalcError("Syntax", instruction.line);
        }
        return instruction.f(this);
    }

    /**
     * Handles a key pressed while the program waits for a number or for EXE.
     * @param {number} code
     */
    press(code) {
        if (this.status === "pause" && code === Interpreter.#EXE) {
            this.status = "running";
            return;
        }
        if (this.status !== "input") {
            return;
        }
        if (code === Interpreter.#EXE) {
            const value = Number(this.#input.replace(/E-?/, (e) => (e === "E-" ? "e-" : "e")));
            if (this.#input === "" || Number.isNaN(value)) {
                this.#input = "";
                this.#echo();
                return;
            }
            const instruction = this.#code[this.#pc];
            try {
                instruction?.set?.(this, value);
                this.memory.ans = value;
                this.#pc++;
                this.status = "running";
            } catch (error) {
                if (!(error instanceof CalcError)) {
                    throw error;
                }
                this.error = new CalcError(error.kind, instruction?.line ?? 0);
                this.error.message = error.message;
                this.status = "error";
            }
            return;
        }
        if (code === Interpreter.#DEL) {
            this.#input = this.#input.slice(0, -1);
        } else {
            const ch = Interpreter.#INPUT_KEYS.get(code);
            if (ch && this.#input.length < 19) {
                this.#input += ch;
            }
        }
        this.#echo();
    }

    /** Shows the number typed so far, after the ?. */
    #echo() {
        this.screen.locate(2, this.#inputRow, this.#input.padEnd(20, " "));
    }

    /** Stops the program, as AC/ON does. */
    stop() {
        if (this.status === "running" || this.status === "input" || this.status === "pause") {
            this.status = "stopped";
        }
    }
}
