// @ts-check
"use strict";

// Wires the page together: the program picker, the screen, the keypad, the
// controls and the code section.
{
    /**
     * Instructions a second at the Calculator speed. The games' GIFs show
     * each frame of their title animations for 0.2 seconds, which is 46
     * instructions a second for the Mines games and 61 for Snake.
     */
    const BASE_SPEED = 50;

    /** The game loaded when the page opens. */
    const DEFAULT_GAME = "snake3.cat";

    /** The most time one frame catches up on, in seconds. */
    const MAX_FRAME = 0.1;

    /**
     * Finds an element by id, or fails.
     * @template {HTMLElement} T
     * @param {string} id
     * @param {new () => T} type
     * @returns {T}
     */
    const element = (id, type) => {
        const found = document.getElementById(id);
        if (!(found instanceof type)) {
            throw new Error(`#${id} is missing`);
        }
        return found;
    };

    const canvas = element("screen", HTMLCanvasElement);
    const keypad = element("keypad", HTMLMenuElement);
    const gamesList = element("games", HTMLUListElement);
    const fileInput = element("file", HTMLInputElement);
    const runButton = element("run", HTMLButtonElement);
    const stopButton = element("stop", HTMLButtonElement);
    const speedSelect = element("speed", HTMLSelectElement);
    const statusOutput = element("status", HTMLOutputElement);
    const errorLine = element("error", HTMLParagraphElement);
    const codeDetails = element("code", HTMLDetailsElement);
    const codeInfo = element("code-info", HTMLParagraphElement);
    const listing = element("listing", HTMLElement);

    const context = canvas.getContext("2d");
    if (!context) {
        throw new Error("The browser can't draw on a canvas");
    }

    const screen = new Display();
    const keys = new Keypad.KeyState();
    const memory = Interpreter.memory();

    /** @type {Program | null} */
    let program = null;
    /** @type {Instruction[]} */
    let code = [];
    /** @type {ReturnType<typeof Listing.spans>} */
    let spans = [];
    /** @type {Interpreter | null} */
    let interpreter = null;
    /** @type {Interpreter["status"] | null} */
    let shownStatus = null;
    let lastFrame = 0;

    /**
     * The screen's colours, from the stylesheet's custom properties.
     * @returns {{ ink: number[], paper: number[] }}
     */
    const screenColours = () => {
        const style = getComputedStyle(canvas);
        /** @param {string} name @param {string} fallback */
        const rgb = (name, fallback) => {
            const hex = /^#([0-9a-f]{6})$/i.exec(style.getPropertyValue(name).trim())?.[1] ?? fallback;
            return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
        };
        return { ink: rgb("--screen-ink", "1d2a1d"), paper: rgb("--screen-paper", "c3cdb4") };
    };
    let colours = screenColours();
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
        colours = screenColours();
        screen.dirty = true;
    });

    /**
     * Shows an error below the screen, or hides the line.
     * @param {string} message
     */
    const showError = (message) => {
        errorLine.textContent = message;
        errorLine.hidden = message === "";
    };

    /**
     * Shows the program's code, highlighted, with one line marked, if any.
     * @param {number} marked The line to mark, counted from 1, or 0
     */
    const showCode = (marked) => {
        const width = String(spans.length).length;
        /** @type {(string | HTMLElement)[]} */
        const parts = [];
        spans.forEach((line, index) => {
            const number = document.createElement("span");
            number.className = "line-number";
            number.textContent = `${String(index + 1).padStart(width, " ")}  `;
            /** @type {(string | HTMLElement)[]} */
            const pieces = [number];
            for (const piece of line) {
                if (piece.kind === "text") {
                    pieces.push(piece.text);
                } else {
                    const span = document.createElement("span");
                    span.className = piece.kind;
                    span.textContent = piece.text;
                    pieces.push(span);
                }
            }
            pieces.push("\n");
            if (index + 1 === marked) {
                const mark = document.createElement("mark");
                mark.append(...pieces);
                parts.push(mark);
            } else {
                parts.push(...pieces);
            }
        });
        listing.replaceChildren(...parts);
        const mark = listing.querySelector("mark");
        if (mark && codeDetails.open) {
            mark.scrollIntoView({ block: "nearest" });
        }
    };

    /** Starts the loaded program from the top. */
    const run = () => {
        if (!program) {
            return;
        }
        keys.releaseAll();
        screen.reset();
        showError("");
        showCode(0);
        interpreter = new Interpreter(code, memory, screen, keys);
        shownStatus = null;
        canvas.focus({ preventScroll: true });
    };

    /**
     * Loads a program from a .cat file's bytes, and runs it.
     * @param {Uint8Array} bytes
     * @param {string} file The file's name, for the code section
     */
    const load = (bytes, file) => {
        try {
            program = CatLoader.fromBytes(bytes);
        } catch (error) {
            if (!(error instanceof CalcError)) {
                throw error;
            }
            showError(`${file}: ${error.line ? `line ${error.line}: ` : ""}${error.message}`);
            return;
        }
        code = Parser.compile(program);
        spans = Listing.spans(program);
        codeInfo.textContent = `${program.name} · ${file} · ${program.capacity} bytes`;
        for (const button of gamesList.querySelectorAll("button")) {
            button.setAttribute("aria-pressed", String(button.dataset["file"] === file));
        }
        run();
    };

    /**
     * Reads a picked or dropped file, and loads it.
     * @param {File} file
     */
    const loadFile = async (file) => {
        load(new Uint8Array(await file.arrayBuffer()), file.name);
    };

    /**
     * Handles a key pressed on the keypad or the keyboard.
     * @param {number} code
     */
    const press = (code) => {
        if (!interpreter) {
            return;
        }
        if (code === Keypad.AC) {
            interpreter.stop();
        } else if (interpreter.status === "input" || interpreter.status === "pause") {
            interpreter.press(code);
        } else if (code === Keypad.EXE && interpreter.status !== "running") {
            run();
        }
    };

    /** Shows what the program is doing, when that changes. */
    const showStatus = () => {
        const status = interpreter?.status ?? null;
        if (status === shownStatus) {
            return;
        }
        shownStatus = status;
        statusOutput.textContent = status === null ? "Choose a program" : {
            running: "Running",
            input: "Waiting for a number",
            pause: "Press EXE to go on",
            done: "Done. Press EXE to run it again",
            stopped: "Stopped. Press EXE to run it again",
            error: "Stopped on an error",
        }[status];

        if (!interpreter) {
            return;
        }
        if (status === "done") {
            screen.printRight("Done");
        } else if (status === "error" && interpreter.error) {
            showError(`Line ${interpreter.error.line}: ${interpreter.error.message}`);
            showCode(interpreter.error.line);
        } else if (status === "stopped") {
            showCode(interpreter.line);
        }
    };

    /**
     * Runs the program for one frame, and paints the screen.
     * @param {number} now
     */
    const frame = (now) => {
        const seconds = Math.min((now - lastFrame) / 1000, MAX_FRAME);
        lastFrame = now;
        if (interpreter?.status === "running") {
            interpreter.step(Math.max(1, Math.round(BASE_SPEED * Number(speedSelect.value) * seconds)));
        }
        showStatus();
        if (screen.dirty) {
            screen.paint(context, colours);
        }
        requestAnimationFrame(frame);
    };

    /**
     * Loads one of the games in this repository, and runs it.
     * @param {typeof Games[number]} game
     */
    const loadGame = (game) => {
        load(Uint8Array.from(atob(game.cat), (ch) => ch.charCodeAt(0)), game.file);
    };

    for (const game of Games) {
        const item = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.dataset["file"] = game.file;
        button.setAttribute("aria-pressed", "false");
        if (game.picture !== "-") {
            const picture = document.createElement("img");
            picture.src = game.picture;
            picture.width = 128;
            picture.height = 64;
            picture.alt = "";
            button.append(picture);
        }
        button.append(game.name);
        button.addEventListener("click", () => loadGame(game));
        item.append(button);
        gamesList.append(item);
    }

    fileInput.addEventListener("change", () => {
        const file = fileInput.files?.[0];
        if (file) {
            loadFile(file);
        }
        fileInput.value = "";
    });

    document.addEventListener("dragover", (event) => {
        event.preventDefault();
    });
    document.addEventListener("drop", (event) => {
        event.preventDefault();
        const file = event.dataTransfer?.files[0];
        if (file) {
            loadFile(file);
        }
    });

    runButton.addEventListener("click", run);
    stopButton.addEventListener("click", () => interpreter?.stop());
    speedSelect.addEventListener("change", () => canvas.focus({ preventScroll: true }));
    codeDetails.addEventListener("toggle", () => {
        listing.querySelector("mark")?.scrollIntoView({ block: "nearest" });
    });

    Keypad.build(keypad, keys, press);
    Keypad.listen(keys, press, keypad);

    const defaultGame = Games.find((game) => game.file === DEFAULT_GAME);
    if (defaultGame) {
        loadGame(defaultGame);
    }

    requestAnimationFrame((now) => {
        lastFrame = now;
        frame(now);
    });
}
