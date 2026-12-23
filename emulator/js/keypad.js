// @ts-check
"use strict";

/**
 * The calculator's keys: their codes, the on-screen keypad, the computer's
 * keyboard, and which keys are held down.
 */
const Keypad = (() => {
    /**
     * A key. Its code is the one Getkey returns: its column and row, counted
     * from the bottom right.
     * @typedef {object} Key
     * @property {number} code
     * @property {string} label
     * @property {string} [shift] What it does with SHIFT, shown above it
     * @property {string} [alpha] What it types with ALPHA, shown above it
     * @property {string} [name] Its name, for screen readers, if the label isn't enough
     * @property {string} [kind] A class for its look, such as "f" for the F keys
     */

    /** The keys, in the order they're laid out. @type {readonly Key[]} */
    const KEYS = Object.freeze([
        { code: 79, label: "F1", shift: "Trace", kind: "f" },
        { code: 69, label: "F2", shift: "Zoom", kind: "f" },
        { code: 59, label: "F3", shift: "V-Window", kind: "f" },
        { code: 49, label: "F4", shift: "Sketch", kind: "f" },
        { code: 39, label: "F5", shift: "G-Solv", kind: "f" },
        { code: 29, label: "F6", shift: "G↔T", kind: "f" },

        { code: 78, label: "SHIFT", kind: "shift-key" },
        { code: 68, label: "OPTN" },
        { code: 58, label: "VARS", shift: "PRGM" },
        { code: 48, label: "MENU", shift: "SET UP" },
        { code: 38, label: "◀\ufe0e", name: "Left", kind: "left" },
        { code: 28, label: "▲\ufe0e", name: "Up", kind: "up" },
        { code: 27, label: "▶\ufe0e", name: "Right", kind: "right" },
        { code: 77, label: "ALPHA", shift: "A-LOCK", kind: "alpha-key" },
        { code: 67, label: "x²", name: "x squared", shift: "√", alpha: "r" },
        { code: 57, label: "^", shift: "x√", alpha: "θ" },
        { code: 47, label: "EXIT", shift: "QUIT" },
        { code: 37, label: "▼\ufe0e", name: "Down", kind: "down" },

        { code: 76, label: "X,θ,T", alpha: "A" },
        { code: 66, label: "log", shift: "10ˣ", alpha: "B" },
        { code: 56, label: "ln", shift: "eˣ", alpha: "C" },
        { code: 46, label: "sin", shift: "sin⁻¹", alpha: "D" },
        { code: 36, label: "cos", shift: "cos⁻¹", alpha: "E" },
        { code: 26, label: "tan", shift: "tan⁻¹", alpha: "F" },
        { code: 75, label: "a b/c", shift: "d/c", alpha: "G" },
        { code: 65, label: "F↔D", alpha: "H" },
        { code: 55, label: "(", shift: "∛", alpha: "I" },
        { code: 45, label: ")", shift: "x⁻¹", alpha: "J" },
        { code: 35, label: ",", alpha: "K" },
        { code: 25, label: "→", name: "Store", alpha: "L" },

        { code: 74, label: "7", alpha: "M", kind: "n" },
        { code: 64, label: "8", alpha: "N", kind: "n" },
        { code: 54, label: "9", alpha: "O", kind: "n" },
        { code: 44, label: "DEL", shift: "INS", kind: "n del" },
        { code: 34, label: "AC/ON", shift: "OFF", kind: "n del" },
        { code: 73, label: "4", alpha: "P", kind: "n" },
        { code: 63, label: "5", alpha: "Q", kind: "n" },
        { code: 53, label: "6", alpha: "R", kind: "n" },
        { code: 43, label: "×", name: "Multiply", shift: "{", alpha: "S", kind: "n" },
        { code: 33, label: "÷", name: "Divide", shift: "}", alpha: "T", kind: "n" },
        { code: 72, label: "1", alpha: "U", kind: "n" },
        { code: 62, label: "2", alpha: "V", kind: "n" },
        { code: 52, label: "3", alpha: "W", kind: "n" },
        { code: 42, label: "+", shift: "[", alpha: "X", kind: "n" },
        { code: 32, label: "−", name: "Minus", shift: "]", alpha: "Y", kind: "n" },
        { code: 71, label: "0", alpha: "Z", kind: "n" },
        { code: 61, label: ".", name: "Point", shift: "=", alpha: "SPACE", kind: "n" },
        { code: 51, label: "EXP", shift: "π", kind: "n" },
        { code: 41, label: "(−)", name: "Negative", shift: "Ans", kind: "n" },
        { code: 31, label: "EXE", shift: "↵", kind: "n exe" },
    ]);

    /** The code of AC/ON, which stops the program. */
    const AC = 34;

    /** The code of EXE. */
    const EXE = 31;

    /**
     * The computer's keys, by KeyboardEvent.key, and the codes they press.
     * @type {ReadonlyMap<string, number>}
     */
    const KEYBOARD = new Map([
        ["ArrowUp", 28], ["ArrowDown", 37], ["ArrowLeft", 38], ["ArrowRight", 27],
        ["Enter", 31], ["Escape", 47], ["Backspace", 44], ["Delete", 34],
        ["0", 71], ["1", 72], ["2", 62], ["3", 52], ["4", 73],
        ["5", 63], ["6", 53], ["7", 74], ["8", 64], ["9", 54],
        [".", 61], [" ", 61], ["+", 42], ["-", 32], ["*", 43], ["/", 33],
        ["^", 57], ["(", 55], [")", 45], [",", 35],
        ["F1", 79], ["F2", 69], ["F3", 59], ["F4", 49], ["F5", 39], ["F6", 29],
        ["Shift", 78], ["Alt", 77],
        ["m", 48], ["o", 68], ["v", 58], ["e", 51],
    ]);

    /** The computer key shown on each calculator key's tooltip. @type {ReadonlyMap<number, string>} */
    const KEYBOARD_NAMES = new Map([
        [28, "↑"], [37, "↓"], [38, "←"], [27, "→"],
        [31, "Enter"], [47, "Esc"], [44, "Backspace"], [34, "Delete"],
        [61, ". or Space"], [79, "F1"], [69, "F2"], [59, "F3"], [49, "F4"], [39, "F5"], [29, "F6"],
        [78, "Shift"], [77, "Alt"], [48, "M"], [68, "O"], [58, "V"], [51, "E"],
        [71, "0"], [72, "1"], [62, "2"], [52, "3"], [73, "4"], [63, "5"], [53, "6"], [74, "7"], [64, "8"], [54, "9"],
        [42, "+"], [32, "-"], [43, "*"], [33, "/"], [57, "^"], [55, "("], [45, ")"], [35, ","],
    ]);

    /**
     * Which keys are held down. Getkey reads it.
     *
     * A key tapped and let go between two Getkeys would be missed, so each
     * press is kept until Getkey has read it once.
     * @implements {KeySource}
     */
    class KeyState {
        /** @type {Set<number>} */
        #down = new Set();
        /** Keys pressed and not yet read. @type {Set<number>} */
        #unread = new Set();
        /** The keys, most recently pressed last. @type {number[]} */
        #order = [];

        /** @param {number} code */
        press(code) {
            this.#down.add(code);
            this.#unread.add(code);
            this.#order = this.#order.filter((c) => c !== code);
            this.#order.push(code);
        }

        /** @param {number} code */
        release(code) {
            this.#down.delete(code);
        }

        releaseAll() {
            this.#down.clear();
            this.#unread.clear();
        }

        /** The most recently pressed key that is held down or not yet read, or 0. */
        getkey() {
            for (let i = this.#order.length - 1; i >= 0; i--) {
                const code = this.#order[i] ?? 0;
                if (this.#down.has(code) || this.#unread.has(code)) {
                    this.#unread.delete(code);
                    return code;
                }
            }
            return 0;
        }
    }

    /**
     * Builds the on-screen keypad in a list, one button per key.
     * @param {HTMLElement} list A <menu> or <ul>
     * @param {KeyState} state
     * @param {(code: number) => void} onPress Called when a key is pressed
     */
    const build = (list, state, onPress) => {
        for (const key of KEYS) {
            const item = document.createElement("li");
            const button = document.createElement("button");
            button.type = "button";
            button.dataset["key"] = String(key.code);
            if (key.kind) {
                item.className = key.kind;
            }
            // What the key does with SHIFT, in orange, and with ALPHA, in red, as printed above it on the calculator
            const above = document.createElement("span");
            above.className = "above";
            above.setAttribute("aria-hidden", "true");
            for (const [kind, text] of /** @type {const} */ ([["shift", key.shift], ["alpha", key.alpha]])) {
                if (text) {
                    const label = document.createElement("span");
                    label.className = kind;
                    label.textContent = text;
                    above.append(label);
                }
            }
            button.append(above);
            button.append(key.label);
            if (key.name) {
                button.setAttribute("aria-label", key.name);
            }
            const keyboard = KEYBOARD_NAMES.get(key.code);
            button.title = keyboard ? `${key.name ?? key.label} (${keyboard})` : key.name ?? key.label;
            item.append(button);
            list.append(item);

            button.addEventListener("pointerdown", (event) => {
                event.preventDefault();
                button.setPointerCapture(event.pointerId);
                button.classList.add("pressed");
                state.press(key.code);
                onPress(key.code);
            });
            const up = () => {
                button.classList.remove("pressed");
                state.release(key.code);
            };
            button.addEventListener("pointerup", up);
            button.addEventListener("pointercancel", up);
            button.addEventListener("lostpointercapture", up);
            button.addEventListener("click", (event) => {
                // A click from the keyboard, as Enter or Space on a focused key
                if (event.detail === 0) {
                    state.press(key.code);
                    onPress(key.code);
                    setTimeout(() => state.release(key.code), 100);
                }
            });
        }
    };

    /**
     * Presses calculator keys from the computer's keyboard, except while
     * the user types into a form field, or a dialog fills the page, or Enter
     * or Space is pressing the button or link that has the focus.
     * @param {KeyState} state
     * @param {(code: number) => void} onPress
     * @param {HTMLElement} list The keypad, to show keys as pressed
     */
    const listen = (state, onPress, list) => {
        /** @param {EventTarget | null} target */
        const typing = (target) => target instanceof HTMLInputElement
            || target instanceof HTMLSelectElement
            || target instanceof HTMLTextAreaElement;

        /** @param {KeyboardEvent} event */
        const pressing = (event) => (event.key === "Enter" || event.key === " ")
            && (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement);

        /** @param {number} code @param {boolean} down */
        const show = (code, down) => {
            list.querySelector(`[data-key="${code}"]`)?.classList.toggle("pressed", down);
        };

        /** @param {KeyboardEvent} event */
        const code = (event) => KEYBOARD.get(event.key) ?? KEYBOARD.get(event.key.toLowerCase());

        window.addEventListener("keydown", (event) => {
            const pressed = code(event);
            if (pressed === undefined || typing(event.target) || pressing(event) || event.metaKey || event.ctrlKey
                || document.querySelector("dialog:modal")) {
                return;
            }
            event.preventDefault();
            if (!event.repeat) {
                state.press(pressed);
                show(pressed, true);
                onPress(pressed);
            }
        });
        window.addEventListener("keyup", (event) => {
            const released = code(event);
            if (released !== undefined) {
                state.release(released);
                show(released, false);
            }
        });
        window.addEventListener("blur", () => {
            state.releaseAll();
            list.querySelectorAll(".pressed").forEach((button) => button.classList.remove("pressed"));
        });
    };

    return Object.freeze({ KEYS, AC, EXE, KEYBOARD, KeyState, build, listen });
})();
