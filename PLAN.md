# Emulator Plan

A plan for an HTML and JavaScript emulator that runs Casio fx-9750G PLUS BASIC programs, loaded from `.cat` files, with an on-screen keypad and keyboard support.

It emulates the BASIC language, the screen and the keys, not the calculator's hardware or ROM.
That keeps it small, and means it needs no Casio firmware.

## Progress

As of 2026-12-06:

- Milestones 1 to 4 are built: loading, the text and graphics screens, the keypad and the keyboard. All four games load and compile, and Mines V7 and Snake have been played in a browser.
- Milestone 5, the speed: 50 instructions a second, so that the title animations step every 0.2 seconds, as in the GIFs. That is 46 instructions a second for the Mines games and 61 for Snake, so one speed can't match both exactly.
- Milestone 6 is not done: the rest of the token table.
- The screen class is named `Display`, not `Screen`, because browsers already have a `Screen`. `CalcError` lives in its own script, `errors.js`.
- The fonts are traced from the GIFs where they show a character: 46 characters of the 5 by 7 font, and 38 of the small font, whose characters have their own widths. The text screens of Mines V1, Mines V7 and Snake match their GIFs pixel for pixel, and a test checks it. Mines 10 matches too, apart from the borders and commas its GIF's older version of the program didn't draw.
- The page is laid out as an emulator program that fills the window, with the code and the keyboard help in full-page dialogs.

## Goals

- Run the four games in this repository, `mines1`, `mines7`, `mines10` and `snake3`, as they run on the calculator.
- Load a game in this repository with one button per game, or any program from a `.cat` file, picked with a file input or dropped on the page.
- Show the 128 by 64 pixel screen, scaled up with `image-rendering: pixelated`.
- Show an on-screen keypad laid out like the calculator's, usable with a mouse or by touch.
- Map the computer's keyboard to the calculator's keys.
- Show the program's code, as read from the file, in a section that can be folded away.
- Run in any current browser as written, with no build step and no dependencies, opened as a file, with no web server.

## Not goals

- Emulating the CPU, the ROM, or the calculator's menus, such as RUN, STAT or GRAPH.
- Math beyond what programs need: no graphs of functions, statistics, or complex numbers.
- Editing programs in the emulator. Programs are edited in a text editor or on the calculator.
- Reading `.cas` files. The `.cat` format is text, names each command, and has no checksum to get right, so it is the easier of the two to read.
- Saving programs.

## Files

Put the emulator in its own folder, so that the games stay in the root:

| File | What it is |
| --- | --- |
| `emulator/index.html` | The page: the screen, the keypad, the program picker and the code |
| `emulator/style.css` | The page: layout, colours, dark mode and printing |
| `emulator/screen.css` | The screen and the controls next to it |
| `emulator/keypad.css` | The keypad |
| `emulator/favicon.svg` | The favicon |
| `emulator/og-image.svg` | The picture for link previews: the calculator showing the Snake V3 title screen, traced from its GIF |
| `emulator/og-image.png` | `og-image.svg` as a PNG, which link previews need. Write it again after changing the SVG, with `inkscape og-image.svg --export-filename=og-image.png` |
| `emulator/js/main.js` | Wires the page together |
| `emulator/js/types.js` | Shared types, as JSDoc `@typedef`s, with no code. Read by `tsc`, not loaded by the page |
| `emulator/js/games.js` | The games in this repository, embedded, written by `make-games` |
| `emulator/js/tokens.js` | The token table: `.cat` names and display text |
| `emulator/js/cat.js` | Reads `.cat` files |
| `emulator/js/listing.js` | Turns tokens back into readable, highlighted code, for the code dialog |
| `emulator/js/parser.js` | Compiles tokens into a flat list of instructions |
| `emulator/js/interpreter.js` | Runs the instructions |
| `emulator/js/solver.js` | Works out where the mines can be, for the Minesweeper bots |
| `emulator/js/bots.js` | The bots that play the games |
| `emulator/js/screen.js` | The text and graphics screens, drawn on a `<canvas>` |
| `emulator/js/font.js` | The pixel fonts |
| `emulator/js/keypad.js` | The on-screen keypad, the keyboard map and the key codes |
| `emulator/test/*.test.js` | Tests, run with `node --test` |
| `emulator/jsconfig.json` | Settings for type checking with `tsc` |
| `emulator/make-games` | Writes `js/games.js` from the `.cat` files in the root |
| `emulator/test/load.js` | Loads the scripts into Node for the tests |

- Follow the HTML and CSS Style Guide for `index.html` and the stylesheets: no `<style>` or `style` attributes, no `<div>`, a favicon, a description, Open Graph tags, dark mode, and a visible focus style.
- The guide asks for one stylesheet, `style.css`. The emulator splits its CSS into three, one for the page and one for each large part of it, because the keypad's rules alone would make one file hard to follow. Link them in the order above, so that `style.css` sets the colours the others use.
- Share colours between the stylesheets with custom properties, such as `--screen-ink`, set on `:root` in `style.css`, with the dark mode values in its `prefers-color-scheme` query. Use the guide's own colours, such as `--panel` and `--track`, by its names, and add one only for what the guide has no colour for, such as the screen, the coloured keys, and the code highlighting.

## JavaScript

The scripts run as written: no build step, no bundler, no transpiler and no dependencies.
The page must work when `emulator/index.html` is opened as a file, with no web server.

### Running from a file

A page opened from `file://` has no origin, so browsers block some things that work from a server:

| Works from `file://` | Blocked from `file://` |
| --- | --- |
| Classic scripts: `<script src="js/tokens.js" defer>` | ES modules: `<script type="module">` and `import` |
| Stylesheets and images, such as `../mines7.gif` | `fetch` and `XMLHttpRequest` of other files, such as `../mines7.cat` |
| Reading a picked or dropped file, with `File.text()` and `File.arrayBuffer()` | Reading pixels from a canvas that has drawn an image file |
| `<canvas>`, keyboard and pointer events | |

So:

- Load each script with its own `<script src="..." defer>` tag, in the order of the files table, with `main.js` last. `defer` runs them in order, after the page is parsed.
- Don't use `import`, `export` or `fetch`.
- Embed the games in the page's scripts, as described under Game buttons, because the buttons can't fetch the `.cat` files.
- Never draw an image file onto the screen's canvas, so that reading its pixels stays allowed. The screen's pixels live in a typed array anyway.

### Sharing code between scripts

Classic scripts share one global scope.
A top-level `const`, `let` or `class` in one script can be used by the scripts after it, without being a property of `window`.

- Start each script with `"use strict";`.
- Give each script one top-level name, an object or class named after the file, such as `Tokens`, `CatLoader`, `Listing`, `Parser`, `Interpreter`, `Screen`, `Font` and `Keypad`, and keep everything else inside it. That keeps the shared scope small, and a clash of names is an error when the page loads, not a silent overwrite.
- A script uses only the names of the scripts loaded before it, so that the load order is the dependency order.
- `main.js` adds no top-level names: wrap it in a block.

### Modern JavaScript

- Write for current browsers: `const` and `let`, classes with `#private` fields and `static` members, arrow functions, `async` and `await`, optional chaining, `??`, `Map` and `Set`, and typed arrays, such as a `Uint8Array` for the screen's pixels.
- Keep the parts apart: the loader, the listing, the parser and the interpreter don't touch the page, so that they run under Node for the tests. Only `main.js`, `screen.js` and `keypad.js` use the DOM, and the interpreter talks to the screen and the keys through small interfaces that the tests can fake.
- Make errors their own classes, such as `LoadError` and `CalcError`, each carrying the line number, so that the page can show where a problem is.
- Use `addEventListener` for every event, never `on...` attributes in the HTML.
- Freeze the token table and other constants with `Object.freeze`.

### Types

Add types with JSDoc comments, and check them with TypeScript, without compiling anything:

- Start each script with `// @ts-check`, and give each function, class and constant its `@param`, `@returns` and `@type` comments.
- Put the shared types in `types.js` as `@typedef`s, such as `Token`, `Program`, `Instruction` and `KeyCode`. TypeScript treats files with no `import` or `export` as scripts that share one global scope, as the browser does, so every script sees these types without importing them.
- `jsconfig.json` turns on `checkJs` and `strict`, with `noEmit`, lists the scripts, and adds the `DOM` library, so that `tsc -p emulator` checks the types across all the scripts and writes nothing.
- TypeScript is only needed to check the code, not to run it. The page runs without it, and `types.js` is not loaded by the page.

## Program files

The emulator reads `.cat` files only.
The loader turns a file into a program's name and its tokens, and everything after it works from those:

```js
{ name: "Mines V7", tokens: [ /* token ids */ ] }
```

### `.cat`

The `.cat` files are text, with CRLF line endings, written by CASIO Program-Link (FA-123).

- A `%Header Record` section of `Key:Value` lines, including `Data Type:PG` and `File Name:`.
- A `%Data Record` section: the program, one line per line.
- A `%End` line.
- Tokens that aren't plain characters are written with a backslash: `\Locate`, `\->` for the assignment arrow, `\=>` for the jump arrow, `\<>`, `\>=`, `\<=`, `\theta`, `\r`, `\Mat`, `\Getkey`.
- Tokens are escaped inside strings too, so `"f\or"` is the word `for`, stored as `f` followed by the `or` token. Strings hold tokens, not just characters.
- `\@` and two hex digits is the character with that code, such as `\@25` for `%`.
- Read a token by matching the longest name in the token table after each backslash. `\Goto1` is the `Goto` token followed by `1`, and `\!mark` is the `!` character.
- Treat a line break as the end of a statement.

### Token table

`tokens.js` holds one table, used by the loader, the listing and the screen:

```js
{ cat: "Locate", text: "Locate ", kind: "command" }
```

- Start with the tokens the four games use, then add the rest of the fx-9750G PLUS set.
- `text` is what the token shows as on the screen, when it appears inside a string.
- An unknown token is an error that names its `.cat` name and the line, rather than something silently skipped.

## Language

### Values

- Variables `A` to `Z`, `r` and `θ`, holding numbers. They start at 0 and keep their values between runs, as on the calculator, until the page reloads.
- Matrices `Mat A` to `Mat Z`, made with `{rows,cols}->Dim Mat P`, and indexed from 1 with `Mat P[row,col]`.
- Lists, `{1,2}`, only as far as `Dim` needs them.
- Numbers are JavaScript doubles. Round to 10 significant digits when showing or comparing them, as the calculator does, so that `0.1+0.2=0.3` is true.

### Statements

These are the statements the games use. Support them first, in this order:

| Group | Statements |
| --- | --- |
| Assignment | `expr->A`, `expr->Mat P[r,c]`, `{r,c}->Dim Mat P`, `Fill(value,Mat P)` |
| Jumps | `Lbl n`, `Goto n`, `cond=>statement`, `Stop`, `Return` |
| Blocks | `If`, `Then`, `Else`, `IfEnd`, `For`, `To`, `Step`, `Next`, `Do`, `LpWhile`, `While`, `WhileEnd` |
| Text screen | `ClrText`, `Locate x,y,value`, `"string"` on its own line, `?->A` for input, `◢` to pause |
| Graphics screen | `Cls`, `ViewWindow`, `Text y,x,value`, `StoPict n`, `RclPict n` |
| Functions | `Getkey`, `Ran#`, `Int`, `Abs`, `Frac` |
| Operators | `+`, `-`, `*`, `/`, `^`, unary minus, `=`, `<>`, `<`, `>`, `<=`, `>=`, `And`, `Or`, `Not` |

- Statements are separated by a line break or `:`.
- `=>` runs the one statement after it when the condition is not 0.
- Multiplication can be implied, as in `21Ran#+1` and `10Ran#`, and binds tighter than `*` and `/`. Get this right early: every game uses it.
- `Goto` and `Lbl` can jump into and out of blocks, as `mines7` does from inside a `Do` loop. Use a flat program with jump targets, rather than a strict tree, so that a jump never needs to unwind the JavaScript stack.
- A runtime error stops the program and shows the calculator's style of message, such as `Syntax ERROR` or `Dim ERROR`, with the line it happened on in the page, outside the screen.

### Running

- Compile the program to a flat list of instructions with jump targets, and run it in a loop that does a set number of instructions per animation frame. The page never freezes, and a program that never ends can be stopped.
- Run at about the calculator's speed by default, because the games' timing depends on it: Snake moves once per pass of its loop. Offer a speed control, from half the calculator's speed to as fast as possible. The default comes from the GIFs: their title animations show each frame for 0.2 seconds, which is about 50 instructions a second.
- `?` and `◢` pause the program until the user answers or presses EXE.
- AC/ON stops the program, as on the calculator.

## Screen

- One `<canvas>` of 128 by 64 pixels, drawn with dark pixels on a green-grey background, scaled up by CSS.
- Two screens, as on the calculator: a text screen of 21 by 7 characters, and a graphics screen of 128 by 64 pixels. The last command used picks which one shows. `Locate` and `ClrText` use the text screen. `Text`, `Cls`, `ViewWindow` and the `Pict` commands use the graphics screen.
- The text screen uses a 6 by 8 pixel cell, and `Text` uses a smaller font, about 4 by 6 pixels, at pixel coordinates.
- Draw an original pixel font for each size, covering ASCII and the characters the token table needs, such as `θ`, `→` and `◢`.
- Keep up to 6 pictures for `StoPict` and `RclPict`, for the session.
- Keep the screen's contents in arrays, and redraw the canvas once per frame, not once per command.

## Keys

`Getkey` returns the code of the key held down right now, or 0 if none is.
It doesn't read from a queue.
Snake depends on this: `Do:LpWhile Getkey=77` waits for ALPHA to be let go.
So keep a set of the keys held down, from both the keypad and the keyboard, and have `Getkey` return the one pressed most recently.
Hold a key that is pressed and let go within one frame until the program has had a chance to read it, so that quick taps aren't lost.

### Key codes

Each key's code is its column and row, counted from the bottom right.
These are the codes the games use:

| Key | Code | Used for |
| --- | --- | --- |
| EXE | 31 | Start, confirm |
| EXIT | 47 | Quit |
| MENU | 48 | Back to the title screen |
| Up | 28 | Move |
| Down | 37 | Move |
| Left | 38 | Move |
| Right | 27 | Move |
| `^` | 57 | Mark a mine, cheat |
| `.` (SPACE with ALPHA) | 61 | Mark a mine |
| EXP | 51 | Save and exit, in `mines10` |
| ALPHA | 77 | Pause in Snake |
| SHIFT | 78 | Clear the screen in Snake |
| OPTN | 68 | Snake |
| VARS | 58 | Snake |
| `x²` | 67 | Snake |
| DEL | 44 | Pause in Snake |
| F1 | 79 | `mines10` |
| F2 | 69 | `mines10` |

Fill in the rest of the keypad from the calculator's key code chart, and check each code on the calculator.

### On-screen keypad

- A grid of `<button>` elements, laid out like the calculator's keys: the six F keys, then SHIFT, OPTN, VARS, MENU and the arrows, then the rows of function, number and operator keys, ending with EXE.
- Each button carries its key code in a `data-key` attribute.
- Use `pointerdown` and `pointerup` (and `pointercancel` and `pointerleave`), so that a key can be held, by mouse or by touch.
- Show each key's SHIFT and ALPHA labels above it, as on the calculator, so that the keypad is the help.
- Use the page's own design for the keys, styled after the layout, not a picture of the calculator.

### Keyboard

| Computer key | Calculator key |
| --- | --- |
| Arrow keys | Arrows |
| Enter | EXE |
| Escape | EXIT |
| Backspace | DEL |
| `0` to `9`, `.`, `+`, `-`, `*`, `/`, `^`, `(`, `)`, `,` | The same keys |
| Space | `.`, for SPACE |
| F1 to F6 | F1 to F6 |
| Shift | SHIFT |
| Alt | ALPHA |
| `m` | MENU |
| `o` | OPTN |
| `v` | VARS |
| `e` | EXP |
| Delete | AC/ON |

- Listen on `keydown` and `keyup`, ignoring repeats, and call `preventDefault()` for mapped keys only, so that browser shortcuts still work.
- Let Enter and Space press the button or link that has the focus, rather than EXE and `.`, so that the page works with the keyboard alone.
- Let go of every key when the window loses focus, so that no key sticks.
- Show the computer key on each button's tooltip, and list the map in a full-page Keyboard dialog.

## Page

The page is laid out as an emulator program, not a document: it fills the window, and never scrolls.

- A `<header>` with:
  - the title, "Program emulator for Casio fx-9750G PLUS calculators", which is also the page's `<title>`;
  - a toolbar with Run, Stop, Bot, the speed, and buttons that open and close the Code and Keyboard dialogs, and stay filled while theirs is open;
  - the programs: a track that holds a tile for each game in this repository, as a choice of one of a few, and beside it a button that loads another program from a `.cat` file. A `.cat` file can also be dropped anywhere on the page.
- A `<main>` with the calculator, sized to fit the space left: the screen, with the keypad straight below it.
- No status bar. When a program ends, the screen shows Done, as on the calculator. When a program stops on an error, or a file can't be loaded, a banner over the bottom of the screen says why, with a button that shows the error's line in the code. The banner goes when a program runs or loads.
- The code and the keyboard help are `<dialog>` elements, closed with a Close button. On a small screen they fill the page, opened with `showModal()`, and the computer's keys don't press calculator keys. On a large screen they sit beside the calculator, opened with `show()`, and it keeps playing.
- The screen and the keypad are one column of the same width, as on the calculator. The F1 to F6 keys span exactly the width of the screen's pixels, so that each key sits under the sixth of the screen's bottom row that names it, as programs and menus expect.
- The calculator's sizes are all in `cqi`, hundredths of its width, so that its height is always 1.5 times its width. Its width is the smallest of the space's width, the space's height divided by 1.5, and 28rem.
- This differs from the HTML and CSS Style Guide, which lays a page out as a column of text at most 46rem wide.

### Phones

The page works on an iPhone, from the narrowest current one, 375 CSS pixels wide, up.

- Set the viewport tag, as the HTML and CSS Style Guide asks.
- Lay the page out for a phone first. From 48rem wide and 44rem high, the program tiles show their pictures too, and a dialog sits beside the calculator.
- Keep the title at 1rem on a phone, rather than the 2rem the HTML and CSS Style Guide asks for, to leave room for the calculator.
- On a short, wide screen, such as a phone on its side, the header becomes a side panel, so that the calculator gets the window's full height.
- The keys scale with the calculator, so on a phone they are smaller than Apple's 44-pixel touch target, so that the whole calculator fits without scrolling.
- Stop the page from zooming or scrolling when a key is tapped fast: `touch-action: manipulation` on the keypad, and `user-select: none` on the keys.
- Use `env(safe-area-inset-*)` padding, so that nothing sits under the notch or the home indicator.
- Test on Safari for iOS, in portrait and landscape.
- A link to the emulator from the README, in a new section, saying to open `emulator/index.html` in a browser.

### Game buttons

- One `<button>` per game, labelled with its program name, such as `Mines V7`, with the game's screenshot, `mines7.gif`, above the name.
- The URL's # names the program, such as `#mines7`, from the game's file name, so that a link opens a game. When the page opens, it loads the game the # names, ignoring case, or Snake V3 if it names none.
- Picking a game puts its name in the #, replacing the history entry rather than adding one. Typing a new # loads that game, and a # that names no game is put back. A file loaded from the computer clears the #, since a link can't load it.
- A page opened as a file can't fetch the `.cat` files, so the games' files are embedded in `js/games.js`, which `make-games` writes from the `.cat` files in the root:

```js
"use strict";
// @ts-check
// Written by make-games from the .cat files in the root. Don't edit it by hand.

/** @type {readonly Game[]} */
const Games = Object.freeze([
    {"name":"Mines V1","file":"mines1.cat","picture":"../mines1.gif","cat":"JUhlYWRlciBSZWNvcmQN..."},
    ...
]);
```

- `cat` is the file's bytes in Base64, so that the CRLF line endings and the backslashes survive exactly, and the loader reads them as it reads a picked file.
- `make-games` is a bash script in `emulator/`, following the Bash Style Guide. It builds each game's entry with jq, which quotes the values, so that a name with any characters makes a valid string. Run it after adding or changing a game, and commit `games.js` with the game. It is not a build step: the page runs from the committed `games.js`, with nothing to run first.
- A test checks that `games.js` matches the `.cat` files, so that a game changed without running `make-games` fails the tests.
- The screenshots load as `<img src="../mines7.gif">`, which works from a file.
- A button loads the game's embedded file and runs it, as if it had been picked with the file input.
- Mark the button of the game that is loaded with `aria-pressed="true"`.

### Bot

The toolbar's Bot button lets a bot play the game, to win. It is off when the page opens, and can be turned on or off at any time.

- A bot answers the program's `Getkey`s in place of the user, so it keeps in step with the game at any speed. At a `?`, `main.js` has it type a number, a key at a time.
- It works out which part of the program is asking from the line the `Getkey` is on, so it can start from any screen: the title, the instructions, the middle of a game, or the end. It lets go of each key before the next, and waits a while on the screens people read.
- It plays fairly. It presses only keys a player would, no cheat keys, and uses only the variables and matrices that the screen shows the player: never `Mat P`, which holds the mines. A test checks this.
- While it plays, the user's keys do nothing, apart from AC/ON, and the keys it presses show as pressed on the keypad. When a program finishes, it plays again.
- The button keeps its setting when another game is picked. It is disabled, and off, for a program with no bot, or a different version of a game.
- Minesweeper: `solver.js` counts the ways the mines can be placed. The bot clears what must be clear and marks what must be a mine, or else clears the square least likely to be a mine. When few ways are left it marks each in turn, because a wrong mark does no harm. It asks for about one mine to ten squares. In Mines 10, the program only hides mines in the first 21 of its 31 columns, and the bot knows it.
- Snake: the bot follows a loop through 146 of the 147 squares, and cuts across it to food until it fills half the loop. After the user's turn, when the snake may lie across the loop, it keeps to the open until it doesn't.

### Code dialog

- A full-page `<dialog>`, opened by the toolbar's Code button, holding the program's code in a `<pre><code>` block.
- Show the code as the calculator shows it, turned back from the tokens by `listing.js`: `→` for the assignment arrow, `⇒` for the jump arrow, `≠`, `≥`, `≤`, `θ` and `◢` as characters, and `Ran#` and `Locate` without backslashes. Write these characters into the page with `textContent`, not as HTML.
- Highlight keywords, strings, numbers, variables and operators in Vim's default colours, darkened to keep a contrast of 7:1.
- Number the lines, and show the program's name and its size, from the header's `Capacity` line, above the code.
- Show it for every program loaded, from a file or a button, so that it shows exactly what the emulator read. That makes it the first place to look when a file loads wrongly.
- Mark the line the program was running when it stops on an error or is stopped, and scroll to it when the dialog opens.

## Milestones

1. **Loading.** The script loading order and `jsconfig.json`, checked by opening the page as a file and by `tsc`, `make-games` and `games.js`, the token table for the four games, the `.cat` loader, `listing.js`, and a page with the game buttons, the file input and the code dialog. Each game's code shows on the page.
2. **Text programs.** The parser and interpreter for the statements in `mines1`, `mines7` and `snake3`, the text screen, and the keyboard. Snake and Mines V7 are playable.
3. **Keypad.** The on-screen keypad, aligned under the screen, held keys, and the layout for phones, checked on an iPhone.
4. **Graphics.** `Cls`, `ViewWindow`, `Text`, `StoPict`, `RclPict` and the small font. Mines 10 is playable.
5. **Speed.** The default speed, worked out from the GIFs' title animations, and the speed control.
6. **Finish.** Errors, the rest of the token table, the HTML and CSS Style Guide checklist, and the README section.

## Tests

- Run the tests with `node --test emulator/test`, from a `test` script in the root, following the Repository Style Guide. The `test` script runs a `lint` script first, which checks the types with `tsc -p emulator`.
- Node runs the scripts as they are, with no build step, because the loader, listing, parser and interpreter don't use the DOM. A helper, `test/load.js`, runs them in order in one `node:vm` context, as the browser does, and returns their top-level names, such as `CatLoader`, for the tests to use.
- A `games.js` test: each game's embedded file is the same, byte for byte, as its `.cat` file in the root.
- Check the page opened as a file, from `file://`, as well as from a web server, in Chrome, Firefox and Safari. Chrome is the strictest about `file://`.
- Listing tests: each `.cat` file, turned into tokens and back with `listing.js`, gives the same code as the file, apart from the characters the listing shows in place of backslash names.
- Loader tests: each game loads, has the right name, and has no unknown tokens. A file that isn't a `.cat` program, such as a `.cas` file, is a clear error.
- Parser tests: implied multiplication, operator precedence, `=>`, and nested blocks.
- Interpreter tests: small programs run against a fake screen and fake keys, checking the screen's text and the variables afterwards.
- Game tests: run each game with a script of key presses, and check the screen at set points, such as the title screen and the first move.
- Check the page by hand in a desktop browser and on a phone, with the keypad and the keyboard.
