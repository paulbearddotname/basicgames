# Basic Games

Basic Games is a set of Minesweeper and Snake games, written in Casio BASIC for the Casio fx-9750G PLUS calculator.

![A Casio fx-9750G PLUS calculator showing the Mines V7 title screen, the game files, and the emulator showing the Snake V3 title screen in a browser](illustration.svg)

## Website

https://paulbeard.name

## Requirements

- A Casio fx-9750G PLUS calculator
- A link cable, and CASIO Program-Link (FA-123)

## Install

Send a game's `.cat` or `.cas` file to the calculator with CASIO Program-Link (FA-123).
The game then appears in the calculator's program list, under the name shown below.

## Emulator

The `emulator` folder holds an emulator that plays the games in a browser, with an on-screen keypad and keyboard support.
Open `emulator/index.html` in a browser: it runs as a file, with no web server and nothing to install.
Pick a game, or load any `.cat` file, and the Code button shows the program the emulator read.
The Bot button lets a bot play the game, to win. It's off to start with, and can be turned on or off at any time, so that you can hand over a game or take it back.
To link to a game, add its file name after a `#`, such as `emulator/index.html#mines7`.

After adding or changing a game's `.cat` file, run `emulator/make-games` to update the copy the emulator's buttons load. It needs `jq`.

## Files

Each game comes in three files:

- `<game>.cat`: the program as a text listing
- `<game>.cas`: the program in binary form
- `<game>.gif`: a screenshot of the game

| Game | Program name | Files |
| --- | --- | --- |
| Minesweeper, version 1 | `Mines V1` | `mines1.cat`, `mines1.cas`, `mines1.gif` |
| Minesweeper, version 7 | `Mines V7` | `mines7.cat`, `mines7.cas`, `mines7.gif` |
| Minesweeper, version 10 | `Mines 10` | `mines10.cat`, `mines10.cas`, `mines10.gif` |
| Snake, version 3 | `Snake V3` | `snake3.cat`, `snake3.cas`, `snake3.gif` |

## Limitations

- The emulator runs the parts of Casio BASIC the games use, not the whole language.
- Its fonts are traced from the games' screenshots, so the screens match them pixel for pixel. Characters the screenshots don't show are the emulator's own drawings, and may not match the calculator.
- The bot plays only the games in this repository, not other programs. It can lose at Minesweeper, which sometimes needs a guess.
- The emulator's speed matches the screenshots' title animations, which show each frame for 0.2 seconds.

## Test

```bash
./test
```

The tests run `./lint` and then the emulator's tests on this machine.
They need Node, `shellcheck`, and TypeScript's `tsc`: set `TSC` to run it another way, such as `TSC="npx -p typescript tsc" ./test`.

## Licence

BSD 2-Clause licence. See [LICENSE](LICENSE).
