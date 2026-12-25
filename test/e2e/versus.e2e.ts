import assert from "node:assert/strict";
import { test } from "node:test";
import { freshProfile, launch, SCREEN, type Game } from "./game.ts";

interface SecondPlayer {
  /** What the team screen calls the device. */
  label: RegExp;
  confirm(): Promise<void>;
  right(): Promise<void>;
  holdUp(on: boolean): Promise<void>;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function keyboard({ page }: Game): Promise<SecondPlayer> {
  return {
    label: /Arrows \+ numpad/,
    confirm: () => page.keyboard.press("Period"),
    right: () => page.keyboard.press("ArrowRight"),
    holdUp: (on) => (on ? page.keyboard.down("ArrowUp") : page.keyboard.up("ArrowUp")),
  };
}

/** A standard-mapping gamepad fed to the game through the browser's own API. */
async function controller({ read }: Game): Promise<SecondPlayer> {
  assert.equal(await read("navigator.getGamepads().filter(Boolean).length"), 0, "unplug real controllers first");
  await read(`(() => {
    const pad = {
      id: "Simulated pad (STANDARD GAMEPAD Vendor: 045e Product: 02ea)",
      index: 0, connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    };
    globalThis.pad = pad;
    Object.defineProperty(navigator, "getGamepads", { value: () => [pad, null, null, null] });
    dispatchEvent(Object.assign(new Event("gamepadconnected"), { gamepad: pad }));
  })()`);
  const button = (index: number, on: boolean) =>
    read(`Object.assign(pad.buttons[${index}], { pressed: ${on}, touched: ${on}, value: ${Number(on)} }), pad.timestamp++`);
  const tap = async (index: number) => {
    await button(index, true);
    await pause(100);
    await button(index, false);
    await pause(100);
  };
  return {
    label: /CONTROLLER|PAD/i,
    confirm: () => tap(0),
    right: () => tap(15),
    holdUp: (on) => read(`pad.axes[1] = ${on ? -1 : 0}, pad.timestamp++`),
  };
}

const athlete = (player: number) => `app.live.session.view.athletes.find((a) => a.slot === ${player})`;
const speed = (player: number) => `Math.hypot(${athlete(player)}.vx, ${athlete(player)}.vz)`;

for (const connect of [keyboard, controller]) {
  test(`two people play against each other, the second on a ${connect.name}`, { timeout: 60_000 }, async (t) => {
    const game = await launch(t, await freshProfile(t));
    const { page, problems, press, read, until } = game;
    await until(`/any key/i.test(${SCREEN})`);
    await press("Enter", `/PICK-UP/.test(${SCREEN}) && /SETTINGS/.test(${SCREEN})`);
    await press("Enter", `/SECOND PLAYER/.test(${SCREEN})`);
    await page.getByRole("button", { name: /second player/i }).click();
    await until(`/PICK YOUR TEAM/.test(${SCREEN})`);

    const second = await connect(game);
    await press(second.confirm, `document.querySelectorAll('.sides-strip').length === 2 && ${second.label}.test(${SCREEN})`);
    await press(second.right, "document.querySelector('.sides-strip.cold')");
    await press(second.confirm, "document.querySelector('.sides-strip.cold.ready')");
    await press("Enter", `/PICKS/.test(${SCREEN})`);

    const turns = new Set<string>();
    for (const deadline = Date.now() + 30_000; !(await read("!!app.live")); ) {
      assert.ok(Date.now() < deadline, "the match never started");
      const turn = /^(PLAYER 1|P2) PICKS/.exec(await read<string>(SCREEN))?.[1];
      if (turn) turns.add(turn);
      await (turn === "P2" ? second.confirm() : page.keyboard.press("Enter"));
      await pause(250);
    }
    assert.deepEqual([...turns].sort(), ["P2", "PLAYER 1"], "each player drafts a team");

    const slots = await read<{ team: number; name: string }[]>("app.live.session.cfg.slots");
    assert.deepEqual(slots.map(({ team, name }) => ({ team, name })), [
      { team: 0, name: "PLAYER 1" },
      { team: 1, name: "P2" },
    ]);

    // The clock only runs once the tip-off is over and both players can move.
    await until("app.live.session.view.shotClock > 0 && app.live.session.view.shotClock < 20", 20_000);
    const holdDown = (on: boolean) => (on ? page.keyboard.down("KeyS") : page.keyboard.up("KeyS"));
    for (const [player, other, hold] of [
      [0, 1, holdDown],
      [1, 0, second.holdUp],
    ] as const) {
      await until(`${speed(0)} < 0.2 && ${speed(1)} < 0.2`);
      await hold(true);
      await until(`${speed(player)} > 1.5`);
      const idle = await read<number>(speed(other));
      await hold(false);
      assert.ok(idle < 0.5, `player ${player + 1} also moved player ${other + 1}`);
    }
    assert.deepEqual(problems, []);
  });
}
