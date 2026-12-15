import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = await mkdtemp(join(tmpdir(), "gridmind-test-"));
const port = 18861,
  url = "http://127.0.0.1:" + port;
const server = spawn(
  "python3",
  [
    "-m",
    "uvicorn",
    "playground:app",
    "--port",
    String(port),
    "--log-level",
    "warning",
  ],
  { env: { ...process.env, GRIDMIND_DATA: dir }, stdio: "inherit" },
);
const browser = await chromium.launch();
try {
  for (let i = 0; i < 50; i++) {
    if (server.exitCode != null) throw Error("test server unavailable");
    try {
      if ((await fetch(url)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => btn(name).click();
  const screen = async (name) => {
    await p.waitForTimeout(400);
    await p.screenshot({ path: "output/" + name + ".png", fullPage: true });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    );
  };
  const state = () =>
    p.evaluate(() => JSON.parse(window.render_game_to_text()));
  const move = async (name) => {
    await click(name);
    await p.waitForFunction(
      () => JSON.parse(window.render_game_to_text()).status !== "AI thinking…",
    );
    await p.waitForTimeout(50);
  };
  await p.goto(url);
  await p.waitForSelector(".board");
  await screen("start");
  await click("Sound");
  await click("Help");
  await click("Close");
  for (const n of ["Top left", "Top middle", "Center", "Bottom middle"])
    await move(n);
  await p.getByText("You win!").waitFor();
  await screen("lesson");
  assert.deepEqual((await state()).scores, [0, 1, 0]);
  await click("Rematch");
  for (const n of ["Top left", "Top middle", "Center"]) await move(n);
  assert.equal((await state()).moves.at(-1), 7);
  await screen("rematch");
  await click("New round");
  await p.getByRole("switch").click();
  assert.equal((await state()).op, "frozen:1");
  await p.getByLabel("Opponent", { exact: true }).selectOption("frozen:3");
  await move("Top left");
  assert.deepEqual((await state()).moves, [0, 4]);
  await p.getByLabel("Opponent", { exact: true }).selectOption("minimax");
  await move("Center");
  await click("Arena");
  await click("Step");
  await p.waitForFunction(
    () => JSON.parse(window.render_game_to_text()).moves.length === 1,
  );
  await click("Resume");
  await p.waitForTimeout(440);
  await click("Pause");
  await screen("arena");
  await click("Stop and reset");
  await p.getByLabel("Player X").selectOption("random");
  await click("Turbo");
  await click("Start");
  await p.getByText("Complete", { exact: true }).waitFor();
  assert.equal(
    (await state()).scores.reduce((a, b) => a + b),
    1000,
  );
  await click("View results");
  await p.getByText("Recent games").waitFor();
  await screen("stats");
  await p.getByLabel("Game type").selectOption("Play");
  await p.waitForFunction(
    () => document.querySelectorAll(".recent button").length === 1,
  );
  await p.locator(".recent button").first().click();
  await click("Previous move");
  await click("Next move");
  await screen("replay");
  await click("Close");
  await click("Lab");
  await p.getByPlaceholder("Name your AI").fill("Opening book");
  await click("Create and select");
  await p.waitForFunction(
    () => document.querySelector('[aria-label="Active model"]').value === "4",
  );
  await click("Curious");
  await click("Save settings");
  await btn("Saved").waitFor();
  await screen("lab");
  await click("Train in Arena");
  await click("Turbo");
  await click("Start");
  await p.getByText("Complete", { exact: true }).waitFor();
  await p.reload();
  await p.waitForFunction(
    () => document.querySelector(".metrics b")?.textContent === "1,000",
  );
  assert.equal((await state()).op, "learn:4");
  await p.setViewportSize({ width: 390, height: 844 });
  await move("Center");
  await screen("mobile");
  for (const page of ["Lab", "Arena", "Analytics"]) {
    await click(page);
    await screen("mobile-" + page);
  }
  assert.deepEqual(errors, []);
  console.log(
    "Browser play, learned block, arena, history, presets, persistence and mobile checks passed.",
  );
} finally {
  await browser.close();
  server.kill();
  await rm(dir, { force: true, recursive: true });
}
