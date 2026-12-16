import { test, expect, type Page } from "@playwright/test";

const SAVE_KEY = "pokemon-verdant-v1";
const readSave = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), SAVE_KEY);

test("walking saves progress and restores the same adventure after reload", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Small steps. Big adventures." }),
  ).toBeVisible();
  await page.locator("#world").focus();
  await page.keyboard.press("ArrowUp");
  await expect.poll(async () => (await readSave(page)).player.y).toBe(12);
  await page.reload();
  expect((await readSave(page)).player).toMatchObject({
    x: 15,
    y: 12,
    steps: 1,
  });
  await expect(page.locator("#notice")).toContainText("Welcome back");
  expect(errors).toEqual([]);
});

test("the starter can be chosen before the first step and persists", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "View team" }).click();
  await page.locator('[data-starter="squirtle"]').click();
  await expect(page.locator(".full-party-member")).toContainText("Squirtle");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.keyboard.press("ArrowUp");
  await page.reload();
  await expect(page.locator("#party-list")).toContainText("Squirtle");
  await page.getByRole("button", { name: "View team" }).click();
  await expect(page.locator(".starter-choice")).toHaveCount(0);
});

test("guided exploration, combat, catching, team switching and Pokédex work together", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Explore the grass", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Wild Pokémon battle" }),
  ).toBeVisible();
  await expect(page.locator(".enemy-health")).toContainText("Pidgey");
  const before = await readSave(page);
  await page.keyboard.press("ArrowUp");
  expect((await readSave(page)).player).toEqual(before.player);
  await page.locator('[data-move="0"]').click();
  await expect(page.locator(".battle-log")).toContainText(
    "Bulbasaur used Tackle",
  );
  expect((await readSave(page)).battle.enemy.hp).toBeLessThan(
    before.battle.enemy.hp,
  );
  await page.getByRole("button", { name: "Throw Poké Ball" }).click();
  await expect(page.locator(".battle-log")).toContainText(
    "Gotcha! Pidgey was caught",
  );
  await page.getByRole("button", { name: "Back to the adventure" }).click();
  await expect(page.locator("#quest-caption")).toHaveText("1 of 3 new friends");
  await page
    .getByRole("button", { name: /Pidgey, level.*Make active partner/ })
    .click();
  await expect(page.locator(".party-member.partner")).toContainText("Pidgey");
  await page.getByRole("button", { name: "Pokédex", exact: true }).click();
  await page.getByRole("button", { name: "Caught", exact: true }).click();
  await expect(page.locator(".dex-card")).toHaveCount(2);
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.reload();
  expect((await readSave(page)).collection).toEqual(["bulbasaur", "pidgey"]);
  expect((await readSave(page)).inventory.pokeballs).toBe(11);
});

test("fleeing safely returns to exploration and completed battles cannot take more actions", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Explore the grass", exact: true })
    .click();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.locator(".battle-log")).toContainText("got away safely");
  await expect(page.locator("[data-move]")).toHaveCount(0);
  await page.getByRole("button", { name: "Back to the adventure" }).click();
  await expect(page.locator(".battle-panel")).toHaveCount(0);
});

test("the laboratory heals and replenishes depleted supplies", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key)!);
    state.player.x = 5;
    state.player.y = 8;
    state.player.steps = 9;
    state.party[0].hp = 8;
    state.inventory = { pokeballs: 0, potions: 0 };
    localStorage.setItem(key, JSON.stringify(state));
  }, SAVE_KEY);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "E Visit the Pokémon Lab" }),
  ).toBeVisible();
  await page.keyboard.press("e");
  const saved = await readSave(page);
  expect(saved.party[0].hp).toBe(saved.party[0].maxHp);
  expect(saved.inventory).toEqual({ pokeballs: 6, potions: 2 });
  await page.getByRole("button", { name: "Backpack", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("25 HP");
  await expect(page.getByRole("button", { name: "Use one" })).toBeDisabled();
});

test("click navigation reaches signs and supports interaction", async ({
  page,
}) => {
  await page.goto("/");
  const bounds = await page.locator("#world").boundingBox();
  await page
    .locator("#world")
    .click({
      position: {
        x: (bounds!.width * 11.5) / 30,
        y: (bounds!.height * 12.5) / 20,
      },
    });
  await expect.poll(async () => (await readSave(page)).player.x).toBe(11);
  await expect.poll(async () => (await readSave(page)).player.y).toBe(12);
  await page.getByRole("button", { name: "E Read the trail sign" }).click();
  await expect(page.locator("#notice")).toContainText("ROUTE 01");
});

test("corrupt saves and blocked saved coordinates recover without trapping the trainer", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(
    (key) => localStorage.setItem(key, "{invalid-json"),
    SAVE_KEY,
  );
  await page.reload();
  expect((await readSave(page)).party[0].speciesId).toBe("bulbasaur");
  await page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key)!);
    state.player.x = 5;
    state.player.y = 4;
    state.inventory.pokeballs = 9;
    localStorage.setItem(key, JSON.stringify(state));
  }, SAVE_KEY);
  await page.reload();
  expect((await readSave(page)).player).toMatchObject({ x: 15, y: 13 });
  expect((await readSave(page)).inventory.pokeballs).toBe(9);
});

test("reset requires confirmation and dialogs support keyboard dismissal", async ({
  page,
}) => {
  await page.goto("/");
  await page.keyboard.press("ArrowUp");
  await page.getByRole("button", { name: "How to play" }).click();
  await page.getByRole("button", { name: "Start a new adventure" }).click();
  await page.getByRole("button", { name: "Keep my adventure" }).click();
  await page.keyboard.press("Escape");
  expect((await readSave(page)).player.steps).toBe(1);
  await page.getByRole("button", { name: "How to play" }).click();
  await page.getByRole("button", { name: "Start a new adventure" }).click();
  await page.getByRole("button", { name: "Start fresh" }).click();
  expect((await readSave(page)).player.steps).toBe(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("mobile controls, navigation and battle actions fit without horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Move up", exact: true }).click();
  expect((await readSave(page)).player.y).toBe(12);
  await page.getByRole("button", { name: "Pokédex", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page
    .getByRole("button", { name: "Explore the grass", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Throw Poké Ball" }),
  ).toBeVisible();
  const actions = await page.locator(".battle-items").boundingBox();
  const viewport = await page.locator(".game-viewport").boundingBox();
  expect(actions!.y + actions!.height).toBeLessThanOrEqual(
    viewport!.y + viewport!.height,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await page.getByRole("button", { name: "Back to the adventure" }).click();
  await expect(page.locator(".battle-panel")).toHaveCount(0);
});

test("keyboard focus stays inside the backpack until the backdrop is dismissed", async ({ page }) => {
  await page.goto("/");
  await page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key)!);
    state.party[0].hp = 8;
    state.inventory.potions = 1;
    localStorage.setItem(key, JSON.stringify(state));
  }, SAVE_KEY);
  await page.reload();
  await page.getByRole("button", { name: "Backpack" }).click();
  const dialog = page.getByRole("dialog");
  const close = dialog.getByRole("button", { name: "Close dialog" });
  const potion = dialog.getByRole("button", { name: "Use one" });
  await close.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(potion).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();

  await potion.click();
  const saved = await readSave(page);
  expect(saved.party[0].hp).toBeGreaterThan(8);
  expect(saved.inventory.potions).toBe(0);
  await expect(potion).toBeDisabled();
  await page.locator(".modal-backdrop").dispatchEvent("click");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Backpack" })).toBeFocused();
});

test("sound toggles and unavailable fullscreen leaves the adventure usable", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Element.prototype, "requestFullscreen", {
      configurable: true,
      value: () => Promise.reject(new DOMException("Unavailable", "NotAllowedError")),
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Enable sound" }).click();
  await expect(page.getByRole("button", { name: "Mute sound" })).toBeVisible();
  await page.getByRole("button", { name: "Mute sound" }).click();
  await expect(page.getByRole("button", { name: "Enable sound" })).toBeVisible();

  await page.getByRole("button", { name: "Expand game" }).click();
  await expect(page.locator("#toast")).toContainText("Fullscreen isn’t available");
  await page.getByRole("button", { name: "Backpack" }).click();
  await page.getByRole("link", { name: "Pokémon Verdant home" }).focus();
  await page.getByRole("link", { name: "Pokémon Verdant home" }).press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Explore", exact: true }).click();
  await expect(page.locator("#world")).toBeFocused();
});

test("a decorated returning trainer can inspect a larger party and talk to Professor Fern", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(key => {
    const state = JSON.parse(localStorage.getItem(key)!);
    Object.assign(state.player, { x: 13, y: 11, steps: 18 });
    const leader = state.party[0];
    state.party = [
      { ...leader, hp: 1 },
      { ...leader, uid: "low", speciesId: "pidgey", hp: 12 },
      { ...leader, uid: "healthy", speciesId: "eevee", hp: leader.maxHp },
      { ...leader, uid: "fainted", speciesId: "pikachu", hp: 0 },
    ];
    state.collection = state.party.map((member: { speciesId: string }) => member.speciesId);
    state.seen = [...state.collection, "charmander"];
    localStorage.setItem(key, JSON.stringify(state));
  }, SAVE_KEY);
  await page.reload();
  await expect(page.getByText("You’re a Meadow Explorer!")).toBeVisible();
  await expect(page.locator(".hp-track .critical").first()).toBeVisible();
  await page.getByRole("button", { name: /more in your team/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Pikachu");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Talk to Professor Fern/ }).click();
  await expect(page.locator("#notice")).toContainText("A gentle approach");
});

test("disabled browser storage does not stop movement, and blocked terrain explains why it cannot be reached", async ({ page }) => {
  await page.addInitScript((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(name, value) {
      if (name === key) throw new DOMException("Unavailable", "SecurityError");
      return original.call(this, name, value);
    };
  }, SAVE_KEY);
  await page.goto("/");
  await expect(page.getByText("Playing without saving")).toBeVisible();
  await page.keyboard.press("e");
  await expect(page.locator("#toast")).toContainText("Get closer");
  const world = page.locator("#world");
  const bounds = await world.boundingBox();
  await world.click({ position: { x: bounds!.width / 60, y: bounds!.height / 40 } });
  await expect(page.locator("#toast")).toContainText("Try a patch of grass");
  await page.keyboard.press("Control+d");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByText("Playing without saving")).toBeVisible();
});

test("exploring from inside tall grass starts a battle immediately and closing it restores canvas focus", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(key => {
    const state = JSON.parse(localStorage.getItem(key)!);
    Object.assign(state.player, { x: 5, y: 15, steps: 16 });
    state.inventory = { pokeballs: 0, potions: 0 };
    localStorage.setItem(key, JSON.stringify(state));
  }, SAVE_KEY);
  await page.reload();
  await page.getByRole("button", { name: "Explore the grass" }).click();
  const panel = page.getByRole("region", { name: "Wild Pokémon battle" });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("button", { name: /Throw Poké Ball/ })).toBeDisabled();
  await expect(panel.getByRole("button", { name: /Potion/ })).toBeDisabled();
  await panel.getByRole("button", { name: "Switch" }).click();
  await expect(page.getByRole("dialog")).toContainText("Switching your partner uses a turn");
  await page.keyboard.press("Escape");
  await panel.getByRole("button", { name: "Run" }).click();
  await panel.getByRole("button", { name: "Back to the adventure" }).click();
  await expect(page.locator("#world")).toBeFocused();
});

test("a missing fullscreen API and unavailable audio leave exploration playable", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Element.prototype, "requestFullscreen", { configurable: true, value: undefined });
    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      value: class {
        state = "suspended";
        resume() {
          document.documentElement.dataset.audioResumed = "yes";
          return Promise.resolve();
        }
        createOscillator() { throw new Error("Audio output is unavailable"); }
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Enable sound" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-audio-resumed","yes");
  await page.getByRole("button", { name: "Expand game" }).click();
  await expect(page.locator("#toast")).toContainText("Fullscreen isn’t available");
  const { y } = (await readSave(page)).player;
  await page.keyboard.press("ArrowDown");
  await expect.poll(async () => (await readSave(page)).player.y).toBe(y + 1);
});
