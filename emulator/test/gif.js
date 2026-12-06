// A small GIF decoder, for comparing the emulator's screen with the games'
// screenshots. It reads every frame, and returns each pixel as 1 for dark
// and 0 for light.

import { readFileSync } from "node:fs";

/**
 * Decodes the LZW-compressed pixels of one frame.
 * @param {Buffer} data
 * @param {number} minCodeSize
 * @returns {number[]}
 */
const lzw = (data, minCodeSize) => {
    const clear = 1 << minCodeSize;
    const end = clear + 1;
    /** @type {number[][]} */
    let table = [];
    let size = minCodeSize + 1;
    /** @type {number[] | null} */
    let previous = null;
    const reset = () => {
        table = Array.from({ length: clear + 2 }, (_, i) => [i]);
        size = minCodeSize + 1;
        previous = null;
    };
    reset();

    /** @type {number[]} */
    const out = [];
    let bit = 0;
    while (bit + size <= data.length * 8) {
        let code = 0;
        for (let i = 0; i < size; i++) {
            code |= (((data[(bit + i) >> 3] ?? 0) >> ((bit + i) & 7)) & 1) << i;
        }
        bit += size;
        if (code === clear) {
            reset();
            continue;
        }
        if (code === end) {
            break;
        }
        const entry = table[code] ?? (previous ? [...previous, previous[0] ?? 0] : null);
        if (!entry) {
            break;
        }
        out.push(...entry);
        if (previous) {
            table.push([...previous, entry[0] ?? 0]);
        }
        previous = entry;
        if (table.length === 1 << size && size < 12) {
            size++;
        }
    }
    return out;
};

/**
 * Reads a GIF file.
 * @param {string | URL} path
 * @returns {{ width: number, height: number, frames: Uint8Array[], delays: number[] }}
 */
export const decodeGif = (path) => {
    const bytes = readFileSync(path);
    let p = 6;
    const width = bytes.readUInt16LE(p);
    const height = bytes.readUInt16LE(p + 2);
    const flags = bytes[p + 4] ?? 0;
    p += 7;

    /** @type {Buffer | null} */
    let globalColours = null;
    if (flags & 0x80) {
        const count = 2 << (flags & 7);
        globalColours = bytes.subarray(p, p + 3 * count);
        p += 3 * count;
    }

    const canvas = new Uint8Array(width * height);
    /** @type {Uint8Array[]} */
    const frames = [];
    /** @type {number[]} */
    const delays = [];
    let transparent = -1;
    let delay = 0;

    while (p < bytes.length) {
        const block = bytes[p++];
        if (block === 0x3b) {
            break;
        }
        if (block === 0x21) {
            const label = bytes[p++];
            if (label === 0xf9) {
                transparent = (bytes[p + 1] ?? 0) & 1 ? bytes[p + 4] ?? -1 : -1;
                delay = bytes.readUInt16LE(p + 2);
            }
            while (bytes[p]) {
                p += (bytes[p] ?? 0) + 1;
            }
            p++;
            continue;
        }
        if (block !== 0x2c) {
            throw new Error(`Unknown GIF block 0x${block?.toString(16)}`);
        }

        const left = bytes.readUInt16LE(p);
        const top = bytes.readUInt16LE(p + 2);
        const frameWidth = bytes.readUInt16LE(p + 4);
        const frameHeight = bytes.readUInt16LE(p + 6);
        const frameFlags = bytes[p + 8] ?? 0;
        p += 9;
        let colours = globalColours;
        if (frameFlags & 0x80) {
            const count = 2 << (frameFlags & 7);
            colours = bytes.subarray(p, p + 3 * count);
            p += 3 * count;
        }

        const minCodeSize = bytes[p++] ?? 2;
        /** @type {Buffer[]} */
        const chunks = [];
        while (bytes[p]) {
            const length = bytes[p] ?? 0;
            chunks.push(bytes.subarray(p + 1, p + 1 + length));
            p += length + 1;
        }
        p++;
        const indexes = lzw(Buffer.concat(chunks), minCodeSize);

        let rows = Array.from({ length: frameHeight }, (_, y) => y);
        if (frameFlags & 0x40) {
            rows = [];
            for (const [start, step] of [[0, 8], [4, 8], [2, 4], [1, 2]]) {
                for (let y = start ?? 0; y < frameHeight; y += step ?? 1) {
                    rows.push(y);
                }
            }
        }
        rows.forEach((y, i) => {
            for (let x = 0; x < frameWidth; x++) {
                const index = indexes[i * frameWidth + x];
                if (index === undefined || index === transparent || !colours) {
                    continue;
                }
                const lightness = (colours[index * 3] ?? 0) + (colours[index * 3 + 1] ?? 0) + (colours[index * 3 + 2] ?? 0);
                canvas[(top + y) * width + left + x] = lightness < 384 ? 1 : 0;
            }
        });
        frames.push(canvas.slice());
        delays.push(delay);
    }
    return { width, height, frames, delays };
};
