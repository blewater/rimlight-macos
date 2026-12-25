# RIMLIGHT for macOS

3-on-3 streetball after dark: thirty ballers, ten courts, up to six people on
one screen. This project turns the web game RIMLIGHT into a Mac app that runs
offline.

## Thank you, Matthew Berman and team

**RIMLIGHT was created by Matthew Berman and his team. All credit for the game is
theirs.**

- Play the original: https://claude.ai/artifact/2thuyLYPwWowLF42xUBX9o
- Matthew Berman on YouTube: https://www.youtube.com/@matthew_berman

The game design, the courts, the ballers, the art and the feel of every dunk are
their work. This project only puts a Mac window around it. Thank you for making
something this good and for letting everybody play it. If you enjoy it, please
share their link first and subscribe to the channel.

This is an unofficial fan project. Matthew Berman and his team have not reviewed
or endorsed it. If you are one of them and want anything here changed or taken
down, please open an issue.

## Run it

Needs macOS 13 or later and Node 24.2 or later.

```sh
make start
```

The first run installs the packages and Electron, and downloads the original game
(34 MB) from its authors' page. `make dist` produces
`release/RIMLIGHT-<version>-<arch>.dmg` for the kind of Mac it runs on, and
`make` alone lists every command.

The app is signed for local use only. On another Mac, the first launch is
blocked until you choose Open Anyway in System Settings, Privacy & Security.

## Two or more players

1. Choose Pick-up, then Second player.
2. The second player presses `.` on the keyboard, or any button on a controller.
3. Left and right choose a team. Pick opposite teams to play against each other.
4. Everybody confirms: Enter for player 1, `.` for player 2, or the controller's
   confirm button.

| Action | Player 1 | Player 2 on the same keyboard |
| --- | --- | --- |
| Move | W A S D | Arrow keys |
| Sprint | Left Shift | Right Shift |
| Shoot, jump | J or left click | `.` or Num 1 |
| Pass | F, K or right click | `,` or Num 2 |
| Trick | Space or L | `/` or Num 3 |

Settings, Controls lists and remaps everything.

## How it is put together

- `scripts/fetch.ts` downloads the published game, unmodified, into
  `vendor/rimlight`. The game is not stored in this repository. `SHA256SUMS` pins
  every file, so the download fails if the authors take that version down.
- `scripts/edits.ts` lists every difference between that game and the app. Each
  edit must match exactly once, or the build stops.
- `scripts/build.ts` compiles `src` and applies the edits into `build/app`.
- `src/main.ts` opens the window and serves the game from `app://rimlight`. The
  content security policy in `src/assets.ts` blocks all network access.

To change the game, add an edit to `scripts/edits.ts`. The game code is the
published, minified build. Its original source is not available, so changes to
gameplay are hard to make.

Online play is left out. The web version relies on claude.ai to connect players.

## Test

`make check` runs the type check, the unit and integration tests, and the
end-to-end tests. `make test-app` runs the end-to-end tests on the packaged app.

The end-to-end tests open real, muted game windows. Leave controllers alone
while they run, because one test simulates its own.

## Licence

| What | Who decides | Terms |
| --- | --- | --- |
| The code in this repository | blewater | [PolyForm Noncommercial 1.0.0](LICENSE.md): use, change and share it for any noncommercial purpose |
| The game it downloads | Matthew Berman and his team | No licence was published, so all rights stay with them |
| The music in the game | Its composers | CC0 1.0 and CC BY 4.0, credited in the game under Settings, Credits |

Commercial use is up to Matthew Berman and his team alone. [NOTICE.md](NOTICE.md)
gives them, and anybody they choose, the right to use this code commercially.

The licence here cannot cover the game itself. An app you build contains the
game, so ask them before you pass that app on, and keep the credits in it.
