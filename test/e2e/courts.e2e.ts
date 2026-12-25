import assert from "node:assert/strict";
import { test } from "node:test";
import { freshProfile, launch } from "./game.ts";

const RULES = {
  target: 21,
  winByTwo: true,
  shotClock: 20,
  makeItTakeIt: false,
  lightsOut: true,
  houseRule: true,
  difficulty: 1,
  practice: false,
};

test("all ten courts load and play", { timeout: 120_000 }, async (t) => {
  const { problems, read, until } = await launch(t, await freshProfile(t));
  const courts = await read<string[]>("app.courts.map((court) => court.id)");
  assert.equal(courts.length, 10);
  assert.equal(await read("app.roster.length"), 30);

  for (const [index, court] of courts.entries()) {
    const setup = { mode: "pickup", court, rules: RULES, humans: [{ device: "kbm", team: 0, name: "P1" }] };
    // Rotating the crews puts every one of the thirty athletes on a court.
    await read(`app.startLocal({
      ...${JSON.stringify(setup)},
      home: app.crews[${index}].members,
      away: app.crews[${(index + 1) % 10}].members,
    })`);
    await until(`app.live?.setup.court === ${JSON.stringify(court)} && app.live.session.view.tick > 60`, 20_000);
    assert.equal(await read("app.live.session.view.athletes.length"), 6, court);
    assert.deepEqual(problems, [], court);
  }
});
