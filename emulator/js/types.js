// @ts-check
// Shared types, for TypeScript only. The page doesn't load this file.

/**
 * One token of a program: a single character, such as "A" or "1", or a
 * named token, such as "\\Locate", written as a backslash and its id.
 * @typedef {string} Token
 */

/**
 * A program, as read from a .cat file.
 * @typedef {object} Program
 * @property {string} name The program's name, such as "Mines V7"
 * @property {number} capacity Its size in bytes, from the header
 * @property {Token[][]} lines Its tokens, line by line
 */

/**
 * A value a BASIC expression can have.
 * @typedef {number | string | number[]} Value
 */

/**
 * A matrix, indexed from 1.
 * @typedef {object} Matrix
 * @property {number} rows
 * @property {number} cols
 * @property {Float64Array} data
 */

/**
 * What stays between runs: the variables and the matrices.
 * @typedef {object} Memory
 * @property {Float64Array} vars A to Z, then r and θ
 * @property {Map<string, Matrix>} mats
 * @property {Value} ans
 */

/**
 * An expression, compiled to a function.
 * @typedef {(vm: VM) => Value} Expr
 */

/**
 * One instruction of a compiled program.
 * @typedef {object} Instruction
 * @property {string} op What it does
 * @property {number} line The program line it came from, counted from 1
 * @property {Expr} [f] The expression it evaluates
 * @property {(vm: VM, value: Value) => void} [set] Where it stores the value
 * @property {(vm: VM) => void} [run] The command it runs
 * @property {number} [to] Where it jumps
 * @property {number} [v] The variable a For loop counts with
 * @property {Expr} [limit] The For loop's end value
 * @property {Expr} [step] The For loop's step
 * @property {string} [kind] The error it raises
 * @property {string} [message] The error's message
 */

/**
 * What the interpreter needs from the running program's environment.
 * @typedef {object} VM
 * @property {Memory} memory
 * @property {ScreenLike} screen
 * @property {KeySource} keys
 */

/**
 * What the interpreter needs from the screen.
 * @typedef {object} ScreenLike
 * @property {() => void} clrText
 * @property {(col: number, row: number, text: string) => void} locate
 * @property {(text: string) => void} print
 * @property {(text: string) => void} printRight
 * @property {() => number} inputRow
 * @property {() => void} cls
 * @property {(y: number, x: number, text: string) => void} text
 * @property {() => void} viewWindow
 * @property {(n: number) => void} stoPict
 * @property {(n: number) => void} rclPict
 */

/**
 * What the interpreter needs from the keys.
 * @typedef {object} KeySource
 * @property {() => number} getkey The code of the key held down, or 0
 */
