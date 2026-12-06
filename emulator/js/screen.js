// @ts-check
"use strict";

/**
 * The calculator's two screens: a text screen of 21 by 7 characters, and a
 * graphics screen of 128 by 64 pixels. The last command used picks which one
 * shows. The screens live in arrays, and are painted onto a canvas once a
 * frame.
 * @implements {ScreenLike}
 */
class Display {
    static WIDTH = 128;
    static HEIGHT = 64;
    static COLS = 21;
    static ROWS = 7;
    static #CELL_WIDTH = 6;
    static #CELL_HEIGHT = 8;
    static #TEXT_LEFT = 1;

    /** The text screen, one array of characters per row. @type {string[][]} */
    #text = [];
    #cursor = 0;
    #graph = new Uint8Array(Display.WIDTH * Display.HEIGHT);
    /** @type {Map<number, Uint8Array>} */
    #pictures = new Map();

    /** Which screen shows. @type {"text" | "graph"} */
    mode = "text";

    /** Whether the screen has changed since it was last painted. */
    dirty = true;

    /** The pixels that show, 1 for dark, after render(). */
    pixels = new Uint8Array(Display.WIDTH * Display.HEIGHT);

    constructor() {
        this.#clearText();
    }

    /** Clears both screens, and shows the text screen. */
    reset() {
        this.#clearText();
        this.#graph.fill(0);
        this.mode = "text";
        this.dirty = true;
    }

    #clearText() {
        this.#text = Array.from({ length: Display.ROWS }, () => new Array(Display.COLS).fill(" "));
        this.#cursor = 0;
    }

    /** The text screen's rows, as strings, for the tests. @returns {string[]} */
    textLines() {
        return this.#text.map((row) => row.join(""));
    }

    /** Clears the text screen, and shows it. */
    clrText() {
        this.#clearText();
        this.#show("text");
    }

    /**
     * Writes text at a column and row of the text screen, counted from 1.
     * @param {number} col
     * @param {number} row
     * @param {string} text
     */
    locate(col, row, text) {
        if (!Number.isInteger(col) || !Number.isInteger(row) || col < 1 || col > Display.COLS || row < 1 || row > Display.ROWS) {
            throw new CalcError("Arg", 0, `Locate's column must be 1 to ${Display.COLS}, and its row 1 to ${Display.ROWS}`);
        }
        this.#write(row - 1, col - 1, text);
        this.#show("text");
    }

    /**
     * Writes a line of text at the text screen's cursor, then moves the
     * cursor down, scrolling the screen up at the bottom.
     * @param {string} text
     */
    print(text) {
        this.#newLine();
        this.#write(this.#cursor, 0, text);
        this.#cursor++;
        this.#show("text");
    }

    /**
     * Writes a line of text at the right of the cursor's line, as the
     * calculator writes Done.
     * @param {string} text
     */
    printRight(text) {
        this.#newLine();
        this.#write(this.#cursor, Math.max(0, Display.COLS - [...text].length), text);
        this.#cursor++;
        this.#show("text");
    }

    /** The row, counted from 1, of the line printed last. */
    inputRow() {
        return this.#cursor;
    }

    /** Scrolls the text screen up if the cursor is past its last row. */
    #newLine() {
        if (this.#cursor >= Display.ROWS) {
            this.#text.shift();
            this.#text.push(new Array(Display.COLS).fill(" "));
            this.#cursor = Display.ROWS - 1;
        }
    }

    /**
     * @param {number} row Counted from 0
     * @param {number} col Counted from 0
     * @param {string} text
     */
    #write(row, col, text) {
        const line = this.#text[row];
        if (!line) {
            return;
        }
        for (const ch of text) {
            if (col >= Display.COLS) {
                break;
            }
            line[col] = ch;
            col++;
        }
    }

    /** Clears the graphics screen, and shows it. */
    cls() {
        this.#graph.fill(0);
        this.#show("graph");
    }

    /** Sets the graphics screen's coordinates. They don't affect Text, the only drawing command. */
    viewWindow() {
        this.#show("graph");
    }

    /**
     * Writes text on the graphics screen in the small font, with its top
     * left at a pixel row and column. Each character takes its own width,
     * plus one blank column.
     * @param {number} y
     * @param {number} x
     * @param {string} text
     */
    text(y, x, text) {
        if (!Number.isInteger(y) || !Number.isInteger(x) || y < 1 || y > Display.HEIGHT - 1 || x < 1 || x > Display.WIDTH - 1) {
            throw new CalcError("Arg", 0, `Text's row must be 1 to ${Display.HEIGHT - 1}, and its column 1 to ${Display.WIDTH - 1}`);
        }
        let left = x;
        for (const ch of text) {
            if (left >= Display.WIDTH) {
                break;
            }
            const glyph = Font.small(ch);
            const advance = glyph ? glyph.width + 1 : Font.SMALL_SPACE;
            this.#fillGraph(left, y, advance, Font.SMALL_HEIGHT, 0);
            if (glyph) {
                this.#glyph(this.#graph, left, y, glyph);
            }
            left += advance;
        }
        this.#show("graph");
    }

    /** @param {number} n */
    stoPict(n) {
        this.#pictures.set(n, this.#graph.slice());
    }

    /** @param {number} n */
    rclPict(n) {
        const picture = this.#pictures.get(n);
        if (picture) {
            for (let i = 0; i < picture.length; i++) {
                this.#graph[i] = (this.#graph[i] ?? 0) | (picture[i] ?? 0);
            }
        }
        this.#show("graph");
    }

    /** @param {"text" | "graph"} mode */
    #show(mode) {
        this.mode = mode;
        this.dirty = true;
    }

    /**
     * @param {number} left
     * @param {number} top
     * @param {number} width
     * @param {number} height
     * @param {number} value
     */
    #fillGraph(left, top, width, height, value) {
        for (let y = top; y < top + height && y < Display.HEIGHT; y++) {
            for (let x = left; x < left + width && x < Display.WIDTH; x++) {
                this.#graph[y * Display.WIDTH + x] = value;
            }
        }
    }

    /**
     * Draws a glyph into a bitmap.
     * @param {Uint8Array} bitmap
     * @param {number} left
     * @param {number} top
     * @param {{ width: number, rows: readonly number[] }} glyph
     */
    #glyph(bitmap, left, top, glyph) {
        const width = glyph.width;
        glyph.rows.forEach((bits, row) => {
            const y = top + row;
            for (let col = 0; col < width; col++) {
                const x = left + col;
                if (y < Display.HEIGHT && x < Display.WIDTH && (bits >> (width - 1 - col)) & 1) {
                    bitmap[y * Display.WIDTH + x] = 1;
                }
            }
        });
    }

    /** Works out the pixels that show, into pixels. */
    render() {
        if (this.mode === "graph") {
            this.pixels.set(this.#graph);
            return;
        }
        this.pixels.fill(0);
        this.#text.forEach((line, row) => {
            line.forEach((ch, col) => {
                if (ch !== " ") {
                    this.#glyph(this.pixels, Display.#TEXT_LEFT + col * Display.#CELL_WIDTH, row * Display.#CELL_HEIGHT, Font.large(ch));
                }
            });
        });
    }

    /**
     * Paints the screen onto a canvas of 128 by 64 pixels.
     * @param {CanvasRenderingContext2D} context
     * @param {{ ink: readonly number[], paper: readonly number[] }} colours Each as red, green, blue
     */
    paint(context, colours) {
        this.render();
        const image = context.createImageData(Display.WIDTH, Display.HEIGHT);
        this.pixels.forEach((pixel, i) => {
            const [red = 0, green = 0, blue = 0] = pixel ? colours.ink : colours.paper;
            image.data[i * 4] = red;
            image.data[i * 4 + 1] = green;
            image.data[i * 4 + 2] = blue;
            image.data[i * 4 + 3] = 255;
        });
        context.putImageData(image, 0, 0);
        this.dirty = false;
    }
}
