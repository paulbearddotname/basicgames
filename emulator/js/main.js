// @ts-check
"use strict";

// Wires the page together: the program picker, the screen, the keypad, the
// controls, and the code section.
{
    /**
     * Instructions a second at the Calculator speed. The games' GIFs show
     * each frame of their title animations for 0.2 seconds, which is 46
     * instructions a second for the Mines games and 61 for Snake.
     */
    const BASE_SPEED = 50;

    /** The game loaded when the page opens, unless the URL's # names another. */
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
    const gamesList = element("games", HTMLParagraphElement);
    const fileInput = element("file", HTMLInputElement);
    const runButton = element("run", HTMLButtonElement);
    const stopButton = element("stop", HTMLButtonElement);
    const speedSelect = element("speed", HTMLSelectElement);
    const errorBar = element("error", HTMLParagraphElement);
    const errorMessage = element("error-message", HTMLSpanElement);
    const errorLineButton = element("error-line", HTMLButtonElement);
    const errorLineLabel = element("error-line-label", HTMLSpanElement);
    const codeDialog = element("code-dialog", HTMLDialogElement);
    const keyboardDialog = element("keyboard-dialog", HTMLDialogElement);
    const showCodeButton = element("show-code", HTMLButtonElement);
    const showKeyboardButton = element("show-keyboard", HTMLButtonElement);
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
    /** The URL's # for the loaded program, or "" for a file from the computer. */
    let currentHash = "";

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
     * Shows an error in a banner over the screen, or hides it.
     * @param {string} message
     * @param {number} [line] The program line it's on, to offer to show it
     */
    const showError = (message, line = 0) => {
        errorMessage.textContent = message;
        errorBar.hidden = message === "";
        errorLineButton.hidden = line === 0;
        errorLineLabel.textContent = `Show line ${line}`;
    };

    /** The listing's lines, one element each, in order. @type {HTMLElement[]} */
    let lineElements = [];
    /** The line that's highlighted, counted from 1, or 0. */
    let markedLine = 0;

    /** Writes the program's code into the listing, highlighted. */
    const showCode = () => {
        const width = String(spans.length).length;
        lineElements = spans.map((line, index) => {
            const element = document.createElement("span");
            element.className = "line";
            const number = document.createElement("span");
            number.className = "line-number";
            number.textContent = `${String(index + 1).padStart(width, " ")}  `;
            element.append(number);
            for (const piece of line) {
                if (piece.kind === "text") {
                    element.append(piece.text);
                } else {
                    const span = document.createElement("span");
                    span.className = piece.kind;
                    span.textContent = piece.text;
                    element.append(span);
                }
            }
            element.append("\n");
            return element;
        });
        listing.replaceChildren(...lineElements);
        markedLine = 0;
    };

    /**
     * Whether a line of the listing is in view.
     * @param {HTMLElement} element
     */
    const inView = (element) => {
        const scroller = listing.parentElement;
        if (!scroller) {
            return false;
        }
        const line = element.getBoundingClientRect();
        const view = scroller.getBoundingClientRect();
        return line.bottom > view.top && line.top < view.bottom;
    };

    /**
     * Highlights one line of the listing, the one running or the one the
     * program stopped on. While the code is open, the listing follows the
     * highlight, unless it was scrolled away from it.
     * @param {number} line Counted from 1, or 0 for none
     */
    const markLine = (line) => {
        if (line === markedLine) {
            return;
        }
        const old = lineElements[markedLine - 1];
        const following = !old || inView(old);
        old?.classList.remove("current");
        markedLine = line;
        const current = lineElements[line - 1];
        if (!current) {
            return;
        }
        current.classList.add("current");
        if (codeDialog.open && following) {
            current.scrollIntoView({ block: "nearest" });
        }
    };

    /**
     * The large-screen layout, as in the stylesheet. There a dialog sits beside
     * the calculator, which keeps playing; elsewhere it fills the page.
     */
    const largeScreen = matchMedia("screen and (width >= 48rem) and (height >= 44rem)");

    /**
     * Opens a dialog, in place of the other one, as the layout has it.
     * @param {HTMLDialogElement} dialog
     */
    const openDialog = (dialog) => {
        for (const other of [codeDialog, keyboardDialog]) {
            if (other !== dialog) {
                other.close();
            }
        }
        if (dialog.open) {
            dialog.close();
        }
        if (largeScreen.matches) {
            dialog.show();
            // The keys still play the calculator, beside the dialog
            canvas.focus({ preventScroll: true });
        } else {
            dialog.showModal();
        }
    };

    /** Opens the code, at the highlighted line if there is one. */
    const openCode = () => {
        openDialog(codeDialog);
        const current = lineElements[markedLine - 1];
        if (current) {
            current.scrollIntoView({ block: "center" });
        } else {
            listing.parentElement?.scrollTo(0, 0);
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
        markLine(0);
        interpreter = new Interpreter(code, memory, screen, keys);
        shownStatus = null;
        canvas.focus({ preventScroll: true });
    };

    /**
     * Loads a program from a .cat file's bytes, and runs it.
     * @param {Uint8Array} bytes
     * @param {string} file The file's name, for the code dialog
     * @returns {boolean} Whether the file loaded
     */
    const load = (bytes, file) => {
        try {
            program = CatLoader.fromBytes(bytes);
        } catch (error) {
            if (!(error instanceof CalcError)) {
                throw error;
            }
            showError(`${file}: ${error.line ? `line ${error.line}: ` : ""}${error.message}`);
            return false;
        }
        code = Parser.compile(program);
        spans = Listing.spans(program);
        showCode();
        codeInfo.textContent = `${program.name} · ${file} · ${program.capacity} bytes`;
        for (const button of gamesList.querySelectorAll("button")) {
            button.setAttribute("aria-pressed", String(button.dataset["file"] === file));
        }
        run();
        return true;
    };

    /**
     * Reads a picked or dropped file, and loads it.
     * @param {File} file
     */
    const loadFile = async (file) => {
        if (load(new Uint8Array(await file.arrayBuffer()), file.name)) {
            // A file from the computer can't be loaded again from the URL
            currentHash = "";
            history.replaceState(null, "", location.pathname + location.search);
        }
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

    /** Acts on what the program is doing, when that changes. */
    const showStatus = () => {
        const status = interpreter?.status ?? null;
        if (status === shownStatus) {
            return;
        }
        shownStatus = status;
        if (!interpreter) {
            return;
        }
        if (status === "done") {
            screen.printRight("Done");
        } else if (status === "error" && interpreter.error) {
            showError(`Line ${interpreter.error.line}: ${interpreter.error.message}`, interpreter.error.line);
        }
    };

    /**
     * The line to highlight: the one running, or waiting for a key, or the
     * one the program stopped on, or 0 once it's done.
     * @returns {number}
     */
    const runningLine = () => {
        if (!interpreter || interpreter.status === "done") {
            return 0;
        }
        if (interpreter.status === "error") {
            return interpreter.error?.line ?? 0;
        }
        return interpreter.line;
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
        markLine(runningLine());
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
        if (load(Uint8Array.from(atob(game.cat), (ch) => ch.charCodeAt(0)), game.file)) {
            currentHash = hashOf(game);
            history.replaceState(null, "", `#${currentHash}`);
        }
    };

    /**
     * A game's name in the URL's #, such as snake3 for snake3.cat.
     * @param {typeof Games[number]} game
     * @returns {string}
     */
    const hashOf = (game) => game.file.replace(/\.cat$/, "");

    /**
     * The game the URL's # names, if any, ignoring case.
     * @returns {typeof Games[number] | undefined}
     */
    const gameFromHash = () => {
        const name = decodeURIComponent(location.hash.slice(1)).toLowerCase();
        return Games.find((game) => hashOf(game).toLowerCase() === name);
    };

    for (const game of Games) {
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
        gamesList.append(button);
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
    stopButton.addEventListener("click", () => {
        interpreter?.stop();
        // Enter is EXE again, rather than pressing Stop
        canvas.focus({ preventScroll: true });
    });
    speedSelect.addEventListener("change", () => canvas.focus({ preventScroll: true }));
    showCodeButton.addEventListener("click", openCode);
    errorLineButton.addEventListener("click", openCode);
    showKeyboardButton.addEventListener("click", () => openDialog(keyboardDialog));
    for (const dialog of [codeDialog, keyboardDialog]) {
        dialog.addEventListener("close", () => canvas.focus({ preventScroll: true }));
    }
    // An open dialog opens again in the new layout's way when the window changes size
    largeScreen.addEventListener("change", () => {
        if (codeDialog.open) {
            openCode();
        } else if (keyboardDialog.open) {
            openDialog(keyboardDialog);
        }
    });

    Keypad.build(keypad, keys, press);
    Keypad.listen(keys, press, keypad);

    // Load the game the URL's # names, such as #mines7, or else the default
    const firstGame = gameFromHash() ?? Games.find((game) => game.file === DEFAULT_GAME);
    if (firstGame) {
        loadGame(firstGame);
    }

    // A # typed into the address bar loads that game. One that names no game puts back the current one.
    window.addEventListener("hashchange", () => {
        const game = gameFromHash();
        if (game) {
            loadGame(game);
        } else {
            history.replaceState(null, "", currentHash ? `#${currentHash}` : location.pathname + location.search);
        }
    });

    requestAnimationFrame((now) => {
        lastFrame = now;
        frame(now);
    });
}
