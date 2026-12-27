# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Language

Always respond to the user in Mexican Spanish (español de México).

## Project

Tetris in vanilla JavaScript with HTML5 Canvas and CSS. No dependencies, no `package.json`, no bundler or transpiler. UI text and `README.md` are in Spanish.

## Commands

```bash
open index.html                # run directly
python3 -m http.server 8000    # or serve at http://localhost:8000
```

There is no build step, linter or test suite. Verify changes by playing the game in a browser.

## Architecture

`index.html` loads `game.js` as a single classic script. All game state is in module-level `let` variables (`board`, `current`, `next`, `score`, `dropInterval`, `animId`, ...), and `init()` is what resets it, both on load and from the restart button. New state needs to be reset there.

- **Piece type is the color index.** Values 1–8 are pieces, 9–13 are 1×1 power-ups (`POWERUPS`) and 14 is the wildcard (`WILD`, only in `board`/`COLORS`). They are used in `PIECES` cells, `board` cells (0 = empty), `COLORS` and `ICONS`. A new piece needs matching entries in `PIECES` and `COLORS`, plus an update to `randomPiece()`, which picks the nut (8) with probability `NUT_CHANCE`, a random power-up with `POWERUP_CHANCE`, and otherwise one of the 7 standard pieces.
- **Skins.** `skins.js` (loaded in `<head>`, before `game.js`, sharing its global scope) holds `SKINS`, each with `colors` (indices 1–14), `grid` (per theme), `iconColor` and `drawBlock`. `drawBlock()`/`drawGrid()` in `game.js` delegate to the active one (`data-skin` on `<html>`, saved in `localStorage['skin']`). A new piece type also needs a color in every skin (`retro` reads `COLORS`). Page and panel colors are CSS variables under `[data-skin="…"]`.
- **Loop and locking.** `loop()` (`requestAnimationFrame`) accumulates time and applies gravity every `dropInterval` ms. Gravity, `softDrop` and `hardDrop` all end in `lockPiece()` → `merge()` (or `applyPowerup()` for power-ups, which are never written to `board`) → `clearLines()` → `spawn()`. `clearLines()` also clears a row with a wildcard and exactly one gap. Freeze is the `freezeMs` countdown in `loop()`. A collision inside `spawn()` calls `endGame()`.
- **HUD updates are manual.** Call `updateHUD()` after changing `score`, `lines` or `level`.
- **Speed.** `dropInterval` is runtime state, not a constant: it starts at 1000 in `init()` and is recalculated in `clearLines()`.

## HTML/JS coupling

- `game.js` looks up elements by ID at the top of the file, so renaming an ID in `index.html` breaks it.
- The `#board` canvas `width`/`height` must equal `COLS × BLOCK` and `ROWS × BLOCK`.
- `drawNext()` assumes a 4×4 grid of 30px cells, matching the 120×120 `#next-canvas`.
- The single `#overlay` element serves both pause and game over, toggled with the `hidden` class.
