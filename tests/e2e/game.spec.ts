import { test, expect } from "@playwright/test";
import { colorHex } from "@byaidan/sdk/visuals";
import { createSquareArena } from "@byaidan/sdk/board";
import {
  boardCellCenter,
  chooseColor,
  command,
  devices,
  forfeitAndConfirm,
  forfeitButton,
  joinedPlayer,
  mouseDragCells,
  mouseDragFromColor,
  openTokenPicker,
  session,
  setupArena,
  snapshot,
  start,
  touchDragCells,
  touchDragFromColor,
  turnTool,
} from "./helpers";

async function expectCellInactive(
  page: import("@playwright/test").Page,
  x: number,
  y: number,
  inactive: boolean,
) {
  await expect
    .poll(() =>
      page
        .getByTestId(`board-cell-${x}-${y}`)
        .evaluate((cell) => cell.classList.contains("inactive")),
    )
    .toBe(inactive);
}

test("two separate devices play live, reconnect, challenge and forfeit", async ({
  browser,
}) => {
  const { host, guest, close } = await devices(browser, true);
  try {
    await start(host, guest);
    await host.getByTestId("skip-arena").click();
    await guest.getByTestId("skip-arena").click();
    const hostId = (await session(host)).playerId;
    await expect
      .poll(async () => (await snapshot(host)).phase)
      .toBe("order_choice");
    const selected = await snapshot(host);
    const chooser = selected.chooserId === hostId ? host : guest;
    await chooser.getByTestId(`choose-first-${hostId}`).click();

    await chooseColor(host, "A");
    await host.getByTestId("board-cell-0-0").click();
    await host.getByTestId("commit-turn").click();
    await expect(
      guest.getByTestId("board-cell-0-0").locator('[data-color="A"]'),
    ).toBeVisible();

    await chooseColor(guest, "A");
    await guest.getByTestId("board-cell-5-0").click();
    await chooseColor(guest, "B");
    await guest.getByTestId("board-cell-0-1").click();
    await guest.getByTestId("commit-turn").click();
    await expect(
      host.getByTestId("board-cell-0-1").locator('[data-color="B"]'),
    ).toBeVisible();
    await guest.reload();
    await expect(
      guest.getByTestId("board-cell-5-0").locator('[data-color="A"]'),
    ).toBeVisible();

    await turnTool(host, "challenge");
    await expect(guest.getByTestId("submit-proof")).toBeVisible();
    await forfeitAndConfirm(guest);
    await expect(host.getByTestId("winner")).toHaveText("Ada");
    await expect(guest.getByTestId("winner")).toHaveText("Ada");
    expect((await snapshot(host)).phase).toBe("finished");
  } finally {
    await close();
  }
});

test("shape editor is 16 by 16, piece-free, and paints deduplicated add/remove strokes", async ({
  browser,
}) => {
  const { host, guest, close } = await devices(browser, true, true);
  try {
    await start(host, guest);
    const size = host.getByTestId("arena-size");
    await expect(size).toHaveValue("16");
    const options = await size
      .locator("option")
      .evaluateAll((items) =>
        items.map((item) => Number((item as HTMLOptionElement).value)),
      );
    expect(options.every((value) => value <= 16)).toBeTruthy();
    await expect(host.getByTestId("board-stage")).toBeVisible();
    await expect(size).toBeInViewport({ ratio: 1 });
    await expect(host.getByTestId("undo-shape-stroke")).toBeInViewport({
      ratio: 1,
    });
    await expect(host.getByTestId("submit-arena")).toBeInViewport({ ratio: 1 });
    await expect(
      host.getByRole("button", {
        name: /place color|erase piece|add tile|remove tile/i,
      }),
    ).toHaveCount(0);
    await expect(host.getByTestId("open-token-picker")).toHaveCount(0);

    // Cancel an in-progress mouse stroke and confirm the uncommitted gesture rolls back.
    await host.evaluate(() => {
      const target = window as Window & { lastTestPointerId?: number };
      target.lastTestPointerId = undefined;
      document.addEventListener(
        "pointerdown",
        (event) => {
          target.lastTestPointerId = event.pointerId;
        },
        { once: true },
      );
    });
    const cancelStart = await boardCellCenter(host, 4, 7);
    await host.mouse.move(cancelStart.x, cancelStart.y);
    await host.mouse.down();
    const cancelNext = await boardCellCenter(host, 6, 7);
    await host.mouse.move(cancelNext.x, cancelNext.y, { steps: 1 });
    const pointerId = await host.evaluate(
      () =>
        (window as Window & { lastTestPointerId?: number }).lastTestPointerId,
    );
    expect(pointerId).toBeDefined();
    await host.getByTestId("board-stage").evaluate((stage, id) => {
      stage.dispatchEvent(
        new PointerEvent("pointercancel", {
          pointerId: id as number,
          pointerType: "mouse",
          bubbles: true,
        }),
      );
    }, pointerId);
    await host.mouse.up();
    for (let x = 4; x <= 6; x++) await expectCellInactive(host, x, 7, false);

    // A single touch move skips over cells and then retraces. All five remain erased once.
    await touchDragCells(host, [
      { x: 6, y: 8 },
      { x: 10, y: 8 },
      { x: 8, y: 8 },
    ]);
    for (let x = 6; x <= 10; x++) await expectCellInactive(host, x, 8, true);
    await host.getByTestId("undo-shape-stroke").click();
    for (let x = 6; x <= 10; x++) await expectCellInactive(host, x, 8, false);

    // Mouse removal makes a hole, then an empty-cell-started touch stroke adds it back.
    await mouseDragCells(host, [
      { x: 7, y: 9 },
      { x: 9, y: 9 },
    ]);
    for (let x = 7; x <= 9; x++) await expectCellInactive(host, x, 9, true);
    await touchDragCells(host, [
      { x: 7, y: 9 },
      { x: 9, y: 9 },
      { x: 8, y: 9 },
    ]);
    for (let x = 7; x <= 9; x++) await expectCellInactive(host, x, 9, false);
    await host.getByTestId("undo-shape-stroke").click();
    for (let x = 7; x <= 9; x++) await expectCellInactive(host, x, 9, true);

    await host.getByTestId("submit-arena").click();
    await guest.getByTestId("skip-arena").click();
    const hostId = (await session(host)).playerId;
    await guest.getByTestId(`choose-first-${hostId}`).click();
    const room = await snapshot(host);
    expect(room.arena?.width).toBe(16);
    expect(room.arena?.height).toBe(16);
    expect(room.arena?.cells).toHaveLength(253);
    expect(room.arena?.pieces).toEqual([]);
  } finally {
    await close();
  }
});

test("new arenas accept independently playable regions and reject a component without a six-cell path", async ({
  browser,
}) => {
  const { host, guest, close } = await devices(browser);
  try {
    await start(host, guest);
    const invalid = createSquareArena(4, "Too branched");
    invalid.cells = [
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 1, y: 2 },
      { x: 1, y: 3 },
    ];
    const credentials = await session(host);
    let room = await snapshot(host);
    const response = await host.request.post(
      `/api/rooms/${credentials.code}/commands`,
      {
        headers: { authorization: `Bearer ${credentials.token}` },
        data: {
          commandId: crypto.randomUUID(),
          expectedRevision: room.revision,
          action: { type: "submit_arena", arena: invalid },
        },
      },
    );
    expect(response.status()).toBe(400);
    expect((await snapshot(host)).revision).toBe(room.revision);

    const twoRegions = createSquareArena(8, "Two playable regions");
    twoRegions.cells = [
      ...Array.from({ length: 9 }, (_, i) => ({
        x: i % 3,
        y: Math.floor(i / 3),
      })),
      ...Array.from({ length: 9 }, (_, i) => ({
        x: 5 + (i % 3),
        y: Math.floor(i / 3),
      })),
    ];
    await setupArena(host, guest, twoRegions);
    expect((await snapshot(host)).arena?.cells).toHaveLength(18);
  } finally {
    await close();
  }
});

test("draws a valid proof through normal gameplay using continuous touch strokes", async ({
  browser,
}) => {
  const { host, guest, close } = await devices(browser, true, true);
  try {
    await start(host, guest);
    await setupArena(host, guest, createSquareArena(6, "Proof practice"));
    await chooseColor(host, "A");
    await host.getByTestId("board-cell-0-0").click();
    await host.getByTestId("commit-turn").click();
    await chooseColor(guest, "A");
    await guest.getByTestId("board-cell-5-0").click();
    await chooseColor(guest, "B");
    await guest.getByTestId("board-cell-0-1").click();
    await guest.getByTestId("commit-turn").click();
    await turnTool(host, "challenge");
    await expect(guest.getByTestId("submit-proof")).toBeVisible();

    await chooseColor(guest, "B");
    await guest.getByTestId("board-cell-5-1").click();
    await touchDragCells(guest, [
      { x: 0, y: 0 },
      { x: 5, y: 0 },
    ]);
    await touchDragCells(guest, [
      { x: 0, y: 1 },
      { x: 5, y: 1 },
    ]);
    await expect(guest.locator(".path-overlay .path-rail")).toHaveCount(2);
    await expect(
      host.getByTestId("board-cell-5-1").locator('[data-color="B"]'),
    ).toBeVisible();
    // The final valid connection submits the proof.
    await expect(host.getByTestId("winner")).toHaveText("Lin");
    await expect(guest.getByTestId("winner")).toHaveText("Lin");
    await host.getByTestId("open-replay").click();
    await expect(
      host.locator('[aria-label="Game replay"] .path-overlay .path-rail'),
    ).toHaveCount(2);
  } finally {
    await close();
  }
});

test("crossing a saved path removes the whole older path and the new path continues", async ({
  browser,
}) => {
  const { host, guest, close } = await devices(browser);
  try {
    await start(host, guest);
    await setupArena(host, guest, createSquareArena(8, "Crossing practice"));
    await chooseColor(host, "A");
    await host.getByTestId("board-cell-0-1").click();
    await host.getByTestId("commit-turn").click();
    await chooseColor(guest, "A");
    await guest.getByTestId("board-cell-5-1").click();
    await chooseColor(guest, "B");
    await guest.getByTestId("board-cell-0-3").click();
    await guest.getByTestId("commit-turn").click();
    await turnTool(host, "challenge");

    await chooseColor(guest, "B");
    await guest.getByTestId("board-cell-5-3").click();
    await mouseDragCells(guest, [
      { x: 0, y: 1 },
      { x: 5, y: 1 },
    ]);
    await expect(guest.locator(".path-overlay .path-rail")).toHaveCount(1);
    expect(await guest.locator(".path-overlay .path-rail").evaluate((line) => (line as SVGPolylineElement).points.length)).toBe(6);

    await mouseDragCells(guest, [
      { x: 0, y: 3 },
      { x: 1, y: 3 },
      { x: 2, y: 3 },
      { x: 2, y: 2 },
      { x: 2, y: 1 }, // Cross the interior of A's old path.
      { x: 2, y: 0 },
      { x: 3, y: 0 },
      { x: 4, y: 0 },
      { x: 5, y: 0 },
      { x: 6, y: 0 },
      { x: 6, y: 1 },
      { x: 6, y: 2 },
      { x: 6, y: 3 },
      { x: 5, y: 3 },
    ]);
    const replacementPath = guest.locator(".path-overlay .path-rail");
    await expect(replacementPath).toHaveCount(1);
    await expect(replacementPath).toHaveAttribute("stroke", colorHex("B"));
    expect(await guest.locator(".path-overlay .path-rail").evaluate((line) => (line as SVGPolylineElement).points.length)).toBe(14);
  } finally {
    await close();
  }
});

test("proof strokes stop at holes and another color endpoint", async ({
  browser,
}) => {
  const { host, guest, close } = await devices(browser);
  try {
    await start(host, guest);
    const arena = createSquareArena(8, "Proof barriers");
    arena.cells = arena.cells.filter((cell: { x: number; y: number; }) => cell.x !== 3 || cell.y !== 3);
    await setupArena(host, guest, arena);
    await chooseColor(host, "A");
    await host.getByTestId("board-cell-1-3").click();
    await host.getByTestId("commit-turn").click();
    await chooseColor(guest, "A");
    await guest.getByTestId("board-cell-6-3").click();
    await chooseColor(guest, "B");
    await guest.getByTestId("board-cell-2-2").click();
    await guest.getByTestId("commit-turn").click();
    await turnTool(host, "challenge");
    await expect(guest.getByTestId("submit-proof")).toBeVisible();

    await mouseDragCells(guest, [
      { x: 1, y: 3 },
      { x: 6, y: 3 },
    ]);
    expect(await guest.locator(".path-overlay .path-rail").evaluate((line) => (line as SVGPolylineElement).points.length)).toBe(2);
    const holeStoppedPath = await guest
      .locator(".path-overlay .path-rail")
      .getAttribute("points");
    expect(holeStoppedPath).toContain("2.5,3.5");
    expect(holeStoppedPath).not.toContain("4.5,3.5");

    // Starting at the endpoint replaces this draft. The route must stop on B's endpoint.
    await mouseDragCells(guest, [
      { x: 1, y: 3 },
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 4, y: 2 },
      { x: 5, y: 2 },
      { x: 6, y: 2 },
      { x: 6, y: 3 },
    ]);
    expect(await guest.locator(".path-overlay .path-rail").evaluate((line) => (line as SVGPolylineElement).points.length)).toBe(2);
    const endpointStoppedPath = await guest
      .locator(".path-overlay .path-rail")
      .getAttribute("points");
    expect(endpointStoppedPath).not.toContain("3.5,2.5");
    expect(endpointStoppedPath).not.toContain("6.5,3.5");
  } finally {
    await close();
  }
});

test("dragging one palette piece drops once; dropping off-board changes nothing", async ({
  browser,
}) => {
  const { host, guest, close } = await devices(browser, true, true);
  try {
    await start(host, guest);
    await setupArena(host, guest, createSquareArena(8, "Drop practice"));
    await openTokenPicker(host);
    await expect(host.locator(".color-palette .palette-piece")).toHaveCount(
      1,
    );
    await expect(host.getByTestId("color-A")).toContainText("+");
    await touchDragFromColor(host, "A", [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ]);
    await expect(
      host.getByTestId("board-cell-2-0").locator('[data-color="A"]'),
    ).toBeVisible();
    await expect(
      host.getByTestId("board-cell-0-0").locator('[data-color="A"]'),
    ).toHaveCount(0);
    await expect(
      host.getByTestId("board-cell-1-0").locator('[data-color="A"]'),
    ).toHaveCount(0);
    await mouseDragFromColor(host, "B", [{ x: 3, y: 0 }], true);
    await expect(
      host.getByTestId("board-cell-3-0").locator('[data-color="B"]'),
    ).toHaveCount(0);
    const picker = host.getByTestId("token-picker-dialog");
    if (await picker.isVisible()) {
      const closePicker = host.getByTestId("close-token-picker");
      if (await closePicker.isVisible()) await closePicker.click();
    }
    await expect(picker).toBeHidden();
    await expect(host.getByTestId("commit-turn")).toBeEnabled();
    await host.getByTestId("commit-turn").click();
    const room = await snapshot(host);
    expect(room.pieces).toEqual([{ x: 2, y: 0, color: "A" }]);
  } finally {
    await close();
  }
});

test("lobby withdrawal reassigns host without awarding a winner and admits a replacement", async ({
  browser,
}) => {
  const { host, guest, close } = await devices(browser);
  let replacement: Awaited<ReturnType<typeof joinedPlayer>> | undefined;
  try {
    const roomCode = (await session(host)).code;
    await expect(forfeitButton(host)).toHaveCount(0);
    await host.getByTestId("leave-lobby").click();
    await host.getByTestId("confirm-leave-lobby").click();
    await expect(host.getByTestId("create-room")).toBeVisible();
    const afterLeave = await snapshot(guest);
    expect(afterLeave.phase).toBe("lobby");
    expect(afterLeave.winnerId).toBeNull();
    expect(afterLeave.hostId).toBe((await session(guest)).playerId);
    expect(
      afterLeave.players.find((player: { name: string; }) => player.name === "Ada"),
    ).toBeUndefined();

    replacement = await joinedPlayer(browser, roomCode, "Grace");
    await expect(guest.getByText("Grace", { exact: true })).toBeVisible();
    const joined = await snapshot(guest);
    expect(joined.phase).toBe("lobby");
    expect(joined.players.filter((player: { eliminated: any; }) => !player.eliminated)).toHaveLength(
      2,
    );
  } finally {
    await replacement?.close();
    await close();
  }
});

test("forfeit remains available in arena submission and order choice", async ({
  browser,
}) => {
  const { host, guest, close } = await devices(browser);
  try {
    await start(host, guest);
    await expect(forfeitButton(host)).toBeVisible();
    await forfeitAndConfirm(guest);
    await expect(host.getByTestId("winner")).toHaveText("Ada");
    expect((await snapshot(host)).winnerId).toBe(
      (await session(host)).playerId,
    );
  } finally {
    await close();
  }

  const second = await devices(browser);
  try {
    await start(second.host, second.guest);
    await second.host.getByTestId("skip-arena").click();
    await second.guest.getByTestId("skip-arena").click();
    const before = await snapshot(second.host);
    expect(before.phase).toBe("order_choice");
    const chooserId = before.chooserId!;
    const chooser =
      chooserId === (await session(second.host)).playerId
        ? second.host
        : second.guest;
    const winner = chooser === second.host ? second.guest : second.host;
    await expect(forfeitButton(chooser)).toBeVisible();
    await forfeitAndConfirm(chooser);
    await expect(winner.getByTestId("winner")).toHaveText(
      chooser === second.host ? "Lin" : "Ada",
    );
    expect((await snapshot(winner)).arena).toEqual(before.arena);
  } finally {
    await second.close();
  }
});

test("a forfeiting order chooser is replaced without rerolling the selected arena", async ({
  browser,
}) => {
  const { host, guest, close } = await devices(browser);
  const third = await joinedPlayer(
    browser,
    (await session(host)).code,
    "Grace",
  );
  try {
    await third.page.getByTestId("ready-toggle").click();
    await start(host, guest);
    await command(host, {
      type: "submit_arena",
      arena: createSquareArena(6, "Chooser continuity"),
    });
    await command(guest, { type: "submit_arena", arena: null });
    const selected = await command(third.page, {
      type: "submit_arena",
      arena: null,
    });
    expect(selected.phase).toBe("order_choice");
    const originalChooserId = selected.chooserId!;
    const originalChooser =
      originalChooserId === (await session(guest)).playerId
        ? guest
        : third.page;
    const remainingChooser = originalChooser === guest ? third.page : guest;
    await forfeitAndConfirm(originalChooser);

    await expect(
      remainingChooser.getByRole("heading", { name: /choose who starts/i }),
    ).toBeVisible();
    const after = await snapshot(host);
    expect(after.phase).toBe("order_choice");
    expect(after.arena).toEqual(selected.arena);
    expect(after.chooserId).toBe((await session(remainingChooser)).playerId);
    await remainingChooser
      .getByTestId(`choose-first-${(await session(host)).playerId}`)
      .click();
    expect((await snapshot(host)).phase).toBe("playing");
  } finally {
    await third.close();
    await close();
  }
});

test("two ready players can submit arenas concurrently and reach order choice", async ({
  browser,
}) => {
  const { host, guest, close } = await devices(browser);
  try {
    await Promise.all([
      host.getByTestId("ready-toggle").click(),
      guest.getByTestId("ready-toggle").click(),
    ]);
    await expect(host.getByTestId("start-game")).toBeEnabled();
    await host.getByTestId("start-game").click();
    await expect(host.getByTestId("skip-arena")).toBeVisible();
    await Promise.all([
      host.getByTestId("skip-arena").click(),
      guest.getByTestId("skip-arena").click(),
    ]);
    await expect(
      host.getByRole("heading", {
        name: /chooses who starts|choose who starts/i,
      }),
    ).toBeVisible();
    await expect(
      guest.getByRole("heading", {
        name: /chooses who starts|choose who starts/i,
      }),
    ).toBeVisible();
    await expect(host.getByTestId("server-error")).toHaveCount(0);
    await expect(guest.getByTestId("server-error")).toHaveCount(0);
    expect((await snapshot(host)).phase).toBe("order_choice");
  } finally {
    await close();
  }
});

test("three devices enter recovery after a proof forfeit and finish on the last survivor", async ({
  browser,
}) => {
  const { host, guest, close } = await devices(browser);
  const thirdContext = await browser.newContext();
  const third = await thirdContext.newPage();
  try {
    const hostSession = await session(host);
    const joinedResponse = await third.request.post(
      `/api/rooms/${hostSession.code}/join`,
      { data: { name: "Grace" } },
    );
    expect(joinedResponse.status()).toBe(201);
    const joined = await joinedResponse.json();
    await third.addInitScript(
      ({ code, playerId, token }) => {
        localStorage.setItem(
          "color-link.session.v1",
          JSON.stringify({ code, playerId, token }),
        );
      },
      {
        code: hostSession.code,
        playerId: joined.playerId,
        token: joined.token,
      },
    );
    await third.goto("/color");
    await third.getByTestId("ready-toggle").click();
    await start(host, guest);
    const selected = await command(host, {
      type: "submit_arena",
      arena: createSquareArena(6, "Three-way arena"),
    });
    await command(guest, { type: "submit_arena", arena: null });
    const finalSetup = await command(third, {
      type: "submit_arena",
      arena: null,
    });
    const chooser =
      finalSetup.chooserId === (await session(guest)).playerId ? guest : third;
    await chooser.getByTestId(`choose-first-${hostSession.playerId}`).click();

    await chooseColor(host, "A");
    await host.getByTestId("board-cell-0-0").click();
    await host.getByTestId("commit-turn").click();
    await chooseColor(guest, "A");
    await guest.getByTestId("board-cell-5-0").click();
    await chooseColor(guest, "B");
    await guest.getByTestId("board-cell-0-1").click();
    await guest.getByTestId("commit-turn").click();
    await expect(third.getByTestId("commit-turn")).toBeVisible();
    await expect(host.getByTestId("challenge")).toBeDisabled();
    await turnTool(third, "challenge");
    await expect(host.getByTestId("forfeit")).toHaveCount(0);
    await expect(guest.getByTestId("forfeit")).toBeVisible();
    await forfeitAndConfirm(guest);
    await expect(host.getByTestId("commit-recovery")).toBeVisible();
    await host.getByTestId("board-cell-0-0").click();
    await host.getByTestId("board-cell-0-1").click();
    await expect(host.getByTestId("commit-recovery")).toBeDisabled();
    await host.getByTestId("board-cell-5-0").click();
    await host.getByTestId("commit-recovery").click();
    await chooseColor(host, "A");
    await host.getByTestId("board-cell-0-0").click();
    await chooseColor(host, "B");
    await host.getByTestId("board-cell-0-1").click();
    await host.getByTestId("commit-turn").click();
    await forfeitAndConfirm(third);
    await expect(host.getByTestId("winner")).toHaveText("Ada");
    expect((await snapshot(third)).phase).toBe("finished");
    await host.getByTestId("play-again").click();
    await expect(guest.getByTestId("ready-toggle")).toBeVisible();
    expect((await snapshot(third)).players).toHaveLength(3);
  } finally {
    await thirdContext.close();
    await close();
  }
});

test("eight-player mobile lobby keeps the whole roster available", async ({
  browser,
}) => {
  const { host, close } = await devices(browser, false, true);
  const extraPlayers: Array<Awaited<ReturnType<typeof joinedPlayer>>> = [];
  try {
    const code = (await session(host)).code;
    for (const name of [
      "Grace",
      "Alan",
      "Katherine",
      "Margaret",
      "Dorothy",
      "Nia",
    ]) {
      extraPlayers.push(
        await joinedPlayer(
          browser,
          code,
          `${name}${extraPlayers.length + 1}`,
          true,
        ),
      );
    }
    await expect(host.locator(".lobby-screen .player-list li")).toHaveCount(8);
    const roster = await snapshot(host);
    expect(roster.players).toHaveLength(8);
    await expect(host.getByTestId("start-game")).toBeEnabled();
    const bounds = await host
      .locator(".lobby-screen .player-list")
      .boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.width).toBeLessThanOrEqual(390);
    await expect(forfeitButton(host)).toHaveCount(0);
  } finally {
    await Promise.all(extraPlayers.map((player) => player.close()));
    await close();
  }
});

test("rejects direct off-map placements without changing the board", async ({
  browser,
}) => {
  const { host, guest, close } = await devices(browser);
  try {
    await start(host, guest);
    const arena = createSquareArena(6);
    arena.cells = arena.cells.filter((cell: { x: number; y: number; }) => cell.x !== 5 || cell.y !== 5);
    await setupArena(host, guest, arena);
    const credentials = await session(host);
    const room = await snapshot(host);
    const response = await host.request.post(
      `/api/rooms/${credentials.code}/commands`,
      {
        headers: { authorization: `Bearer ${credentials.token}` },
        data: {
          commandId: crypto.randomUUID(),
          expectedRevision: room.revision,
          action: { type: "place", pieces: [{ x: 5, y: 5, color: "A" }] },
        },
      },
    );
    expect(response.status()).toBe(400);
    expect((await snapshot(host)).revision).toBe(room.revision);
    await expect(host.getByTestId("board-cell-5-5")).toBeDisabled();
  } finally {
    await close();
  }
});

test("host board size range is shared and controls the large editor", async ({ browser }) => {
  const { host, guest, close } = await devices(browser);
  try {
    await host.getByTestId("board-size-min").fill("20");
    await guest.getByTestId("ready-toggle").click();
    await expect.poll(async () => (await snapshot(host)).players[1]?.ready).toBe(true);
    await host.getByTestId("board-size-max").fill("64");
    await host.getByTestId("save-board-size").click();
    await expect(guest.getByText(/Allowed dimensions: 20 to 64/)).toBeVisible();
    await expect(guest.getByTestId("ready-toggle")).toHaveText(/Ready to play/);
    await host.getByTestId("start-game").click();
    await expect(host.getByTestId("arena-size")).toHaveValue("20");
    await host.getByTestId("arena-size").selectOption("64");
    await expect(host.getByTestId("board-cell-63-63")).toBeAttached();
    await expect(guest.getByTestId("arena-size")).toHaveValue("20");
  } finally { await close(); }
});


test("fixed room timers are shared and visible during play", async ({ browser }) => {
  const { host, guest, close } = await devices(browser);
  try {
    await expect(host.getByTestId("turn-seconds")).toHaveCount(0);
    await expect(host.getByTestId("proof-seconds")).toHaveCount(0);
    await expect(host.getByTestId("save-timers")).toHaveCount(0);
    await expect(guest.getByTestId("room-timer-settings")).toContainText("Turn: 180 seconds. Proof: 300 seconds.");
    await host.getByTestId("start-game").click();
    await expect(guest.getByLabel("Game options")).toBeVisible();
    await guest.getByLabel("Game options").click();
    await expect(guest.getByTestId("game-room-settings")).toContainText("Turn: 180 seconds.");
  } finally { await close(); }
});

for (const tile of ["triangle","hexagon"]) {
  test(tile + " online placement, hold, and proof", async ({browser}) => {
    const {host,guest,close} = await devices(browser,true,true);
    try {
      for (const page of [host,guest]) await page.getByRole("button",{name:"Tiles",exact:true}).click();
      await host.getByRole("button",{name:tile,exact:true}).click();
      await expect(guest.getByRole("button",{name:tile,exact:true})).toHaveAttribute("aria-pressed","true");
      await start(host,guest);
      await setupArena(host,guest,createSquareArena(8));
      await expect(host.getByTestId("board-stage")).toHaveClass(/polygonal/);
      await host.getByTestId("board-cell-0-0").tap();
      await host.getByTestId("commit-turn").click();
      await expect(guest.locator(".board-cell.recent .board-piece")).toHaveCount(1);
      await guest.getByTestId("board-cell-5-0").tap();
      await guest.getByTestId("board-cell-0-1").click({delay:500});
      await expect(guest.getByTestId("board-cell-0-1").locator("[data-color=B]")).toBeVisible();
      await guest.getByTestId("commit-turn").click();
      await turnTool(host,"challenge");
      await chooseColor(guest,"B");
      await guest.getByTestId("board-cell-5-1").tap();
      for(const y of [0,1]) await mouseDragCells(guest,[{x:0,y},{x:5,y}]);
      await expect(host.getByTestId("winner")).toHaveText("Lin");
      await expect(host.locator(".wire-spark")).toHaveCount(2);
      await host.screenshot({path:test.info().outputPath(tile+".png")});
    } finally { await close(); }
  });
}
