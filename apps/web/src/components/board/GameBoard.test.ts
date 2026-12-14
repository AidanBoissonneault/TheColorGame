// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { flushPromises } from "@vue/test-utils";
import { colorHex } from "@byaidan/sdk/visuals";
import { createSquareArena } from "@byaidan/sdk/board";
import GameBoard from "@byaidan/sdk/visuals/GameBoard";
import { cellAtPoint, orthogonalCellsBetween } from "@byaidan/sdk/visuals/pointer-geometry";
import { TOKEN_DRAG_START_EVENT } from "@byaidan/sdk/visuals/token-drag";

function pointerWindowEvent(
  name: string,
  pointerId: number,
  clientX: number,
  clientY: number,
) {
  const event = new Event(name);
  Object.defineProperties(event, {
    pointerId: { value: pointerId },
    clientX: { value: clientX },
    clientY: { value: clientY },
  });
  return event;
}

describe("GameBoard", () => {
  it("highlights the last move's tile while keeping the original token color", async () => {
    const piece = { x: 0, y: 0, color: "T138" };
    const wrapper = mount(GameBoard, {
      props: { arena: createSquareArena(3), pieces: [piece], recent: [piece], playerColor: "#123456" },
    });
    const tile = wrapper.get<HTMLElement>('[data-testid="board-cell-0-0"]').element;
    const token = wrapper.get(".board-piece").attributes("style");
    expect(tile.classList.contains("recent")).toBe(true);
    expect(tile.parentElement!.style.getPropertyValue("--player-color")).toBe("#123456");
    expect(token).toContain(colorHex(piece.color));
    await wrapper.setProps({ recent: [] });
    expect(tile.classList.contains("recent")).toBe(false);
    expect(wrapper.get(".board-piece").attributes("style")).toBe(token);
    wrapper.unmount();
  });
  it("renders extended tokens in their palette color without printing IDs", () => {
    const wrapper = mount(GameBoard, {
      props: { arena: createSquareArena(3), pieces: [{ x: 0, y: 0, color: "T138" }] },
    });
    expect(wrapper.text()).not.toContain("T138");
    expect(wrapper.get('[data-color="T138"]').attributes("style")).toContain(colorHex("T138"));
    wrapper.unmount();
  });
  it("keeps a shape-editing stroke active when cells change within the same board bounds", async () => {
    const arena = createSquareArena(3);
    const wrapper = mount(GameBoard, {
      props: {
        arena,
        interactive: true,
        showInactive: true,
        gestures: true,
        allowInactiveGestures: true,
      },
    });
    await wrapper
      .get('[data-testid="board-cell-0-0"]')
      .trigger("pointerdown", { pointerId: 1, button: 0, isPrimary: true });
    await wrapper.setProps({
      arena: {
        ...arena,
        cells: arena.cells.filter((cell) => cell.x !== 0 || cell.y !== 0),
      },
    });
    expect(wrapper.emitted("stroke-cancel")).toBeUndefined();
    await wrapper
      .get('[data-testid="board-cell-1-0"]')
      .trigger("pointermove", { pointerId: 1 });
    expect(wrapper.emitted("stroke-move")).toEqual([[{ x: 1, y: 0 }]]);
    await wrapper
      .get('[data-testid="board-cell-1-0"]')
      .trigger("pointerup", { pointerId: 1 });
    expect(wrapper.emitted("stroke-end")).toHaveLength(1);
    wrapper.unmount();
  });

  it("renders coordinate-based alternating checkerboard tiles", () => {
    const wrapper = mount(GameBoard, {
      props: { arena: createSquareArena(3) },
    });
    expect(wrapper.findAll(".board-cell")).toHaveLength(9);
    expect(wrapper.findAll(".board-cell.dark")).toHaveLength(4);
    expect(
      wrapper.get('[data-testid="board-cell-0-0"]').classes(),
    ).not.toContain("dark");
    expect(wrapper.get('[data-testid="board-cell-1-0"]').classes()).toContain(
      "dark",
    );
    expect(wrapper.get('[data-testid="board-cell-0-1"]').classes()).toContain(
      "dark",
    );
  });
  it("emits logical coordinates rather than pixel positions", async () => {
    const wrapper = mount(GameBoard, {
      props: { arena: createSquareArena(3), interactive: true },
    });
    await wrapper.get('[data-testid="board-cell-2-1"]').trigger("click");
    expect(wrapper.emitted("cell")).toEqual([[{ x: 2, y: 1 }]]);
  });
  it("disables off-map cells in play but permits them in the shape editor", async () => {
    const arena = createSquareArena(3);
    arena.cells = arena.cells.filter((cell) => cell.x !== 1 || cell.y !== 1);
    const wrapper = mount(GameBoard, { props: { arena, interactive: true } });
    const hole = wrapper.get('[data-testid="board-cell-1-1"]');
    expect(hole.attributes("disabled")).toBeDefined();
    await hole.trigger("click");
    expect(wrapper.emitted("cell")).toBeUndefined();
    await wrapper.setProps({ showInactive: true });
    await hole.trigger("click");
    expect(wrapper.emitted("cell")).toEqual([[{ x: 1, y: 1 }]]);
  });
  it("labels colored pieces and renders saved path geometry", () => {
    const wrapper = mount(GameBoard, {
      props: {
        arena: createSquareArena(3),
        pieces: [{ x: 0, y: 0, color: "A" }],
        paths: [
          {
            color: "A",
            cells: [
              { x: 0, y: 0 },
              { x: 1, y: 0 },
            ],
          },
        ],
      },
    });
    expect(wrapper.get(".board-piece").attributes("data-color")).toBe("A");
    expect(wrapper.get(".board-piece").text()).toBe("");
    expect(
      wrapper.get('[data-testid="board-cell-0-0"]').attributes("aria-label"),
    ).toContain("color A");
    expect(wrapper.get(".path-rail").attributes("points")).toBe(
      "0.5,0.5 1.5,0.5",
    );
  });
  it("makes a spectator board read-only", () => {
    const wrapper = mount(GameBoard, {
      props: { arena: createSquareArena(3) },
    });
    expect(
      wrapper
        .findAll(".board-cell")
        .every((cell) => cell.attributes("disabled") !== undefined),
    ).toBe(true);
  });
  it("maps coordinates to logical cells and fills fast diagonal samples orthogonally", () => {
    expect(
      cellAtPoint(25, 75, { left: 0, top: 0, width: 100, height: 100 }, 4, 4),
    ).toEqual({ x: 1, y: 3 });
    expect(
      cellAtPoint(100, 50, { left: 0, top: 0, width: 100, height: 100 }, 4, 4),
    ).toBeNull();
    const segment = orthogonalCellsBetween({ x: 0, y: 0 }, { x: 3, y: 2 });
    expect(segment).toHaveLength(5);
    expect(
      segment.every((cell, index) => {
        const previous = index ? segment[index - 1]! : { x: 0, y: 0 };
        return (
          Math.abs(previous.x - cell.x) + Math.abs(previous.y - cell.y) === 1
        );
      }),
    ).toBe(true);
    expect(segment.at(-1)).toEqual({ x: 3, y: 2 });
  });
  it("emits a pointer stroke, ignores a secondary pointer, and retains keyboard cell activation", async () => {
    const wrapper = mount(GameBoard, {
      props: { arena: createSquareArena(3), interactive: true, gestures: true },
    });
    await flushPromises();
    vi.spyOn(
      wrapper.get('[data-testid="game-board-grid"]').element,
      "getBoundingClientRect",
    ).mockReturnValue({
      left: 0,
      top: 0,
      right: 30,
      bottom: 30,
      width: 30,
      height: 30,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    const start = wrapper.get('[data-testid="board-cell-0-0"]');
    const stage = wrapper.get('[data-testid="board-stage"]');
    await start.trigger("pointerdown", {
      pointerId: 1,
      button: 0,
      isPrimary: true,
      clientX: 2,
      clientY: 2,
    });
    await stage.trigger("pointerdown", {
      pointerId: 2,
      button: 0,
      isPrimary: false,
      clientX: 2,
      clientY: 2,
    });
    await stage.trigger("pointermove", {
      pointerId: 1,
      clientX: 12,
      clientY: 2,
    });
    await stage.trigger("pointerup", { pointerId: 1, clientX: 12, clientY: 2 });
    expect(wrapper.emitted("stroke-start")).toEqual([[{ x: 0, y: 0 }]]);
    expect(wrapper.emitted("stroke-move")).toEqual([[{ x: 1, y: 0 }]]);
    expect(wrapper.emitted("stroke-end")).toEqual([[{ x: 1, y: 0 }]]);
    await wrapper
      .get('[data-testid="board-cell-2-2"]')
      .trigger("click", { detail: 0 });
    expect(wrapper.emitted("cell")).toEqual([[{ x: 2, y: 2 }]]);
  });
  it("reports pointer cancellation without committing an end event", async () => {
    const wrapper = mount(GameBoard, {
      props: { arena: createSquareArena(2), interactive: true, gestures: true },
    });
    await wrapper
      .get('[data-testid="board-cell-0-0"]')
      .trigger("pointerdown", {
        pointerId: 4,
        button: 0,
        isPrimary: true,
        clientX: 1,
        clientY: 1,
      });
    await wrapper
      .get('[data-testid="board-stage"]')
      .trigger("pointercancel", { pointerId: 4 });
    expect(wrapper.emitted("stroke-cancel")).toHaveLength(1);
    expect(wrapper.emitted("stroke-end")).toBeUndefined();
  });
  it("reports an outside pointer release as an invalid target", async () => {
    const wrapper = mount(GameBoard, {
      props: { arena: createSquareArena(2), interactive: true, gestures: true },
    });
    await wrapper
      .get('[data-testid="board-cell-0-0"]')
      .trigger("pointerdown", {
        pointerId: 8,
        button: 0,
        isPrimary: true,
        clientX: 1,
        clientY: 1,
      });
    await wrapper
      .get('[data-testid="board-stage"]')
      .trigger("pointerup", { pointerId: 8, clientX: -20, clientY: -20 });
    expect(wrapper.emitted("stroke-end")).toEqual([[null]]);
  });
  it("cleans up a captured stroke when capture is lost or interaction turns off", async () => {
    const wrapper = mount(GameBoard, {
      props: { arena: createSquareArena(2), interactive: true, gestures: true },
    });
    await flushPromises();
    const start = wrapper.get('[data-testid="board-cell-0-0"]');
    const stage = wrapper.get('[data-testid="board-stage"]');
    await start.trigger("pointerdown", {
      pointerId: 20,
      button: 0,
      isPrimary: true,
      clientX: 1,
      clientY: 1,
    });
    await stage.trigger("lostpointercapture", { pointerId: 20 });
    expect(wrapper.emitted("stroke-cancel")).toHaveLength(1);
    await start.trigger("pointerdown", {
      pointerId: 21,
      button: 0,
      isPrimary: true,
      clientX: 1,
      clientY: 1,
    });
    await wrapper.setProps({ interactive: false });
    expect(wrapper.emitted("stroke-cancel")).toHaveLength(2);
    await stage.trigger("pointerup", { pointerId: 21, clientX: 1, clientY: 1 });
    expect(wrapper.emitted("stroke-end")).toBeUndefined();
  });
  it("does not turn a token tap into a drop", async () => {
    const wrapper = mount(GameBoard, {
      props: {
        arena: createSquareArena(3),
        interactive: true,
        tokenDrops: true,
      },
    });
    await flushPromises();
    vi.spyOn(
      wrapper.get('[data-testid="game-board-grid"]').element,
      "getBoundingClientRect",
    ).mockReturnValue({
      left: 0,
      top: 0,
      right: 30,
      bottom: 30,
      width: 30,
      height: 30,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    window.dispatchEvent(
      new CustomEvent(TOKEN_DRAG_START_EVENT, {
        detail: {
          color: "A",
          pointerId: 10,
          clientX: 5,
          clientY: 5,
          pointerType: "touch",
        },
      }),
    );
    window.dispatchEvent(pointerWindowEvent("pointerup", 10, 5, 5));
    expect(wrapper.emitted("token-drop")).toBeUndefined();
  });
  it("previews and drops exactly one dragged token, rejecting a release outside the grid", async () => {
    const wrapper = mount(GameBoard, {
      props: {
        arena: createSquareArena(3),
        interactive: true,
        tokenDrops: true,
      },
    });
    await flushPromises();
    vi.spyOn(
      wrapper.get('[data-testid="game-board-grid"]').element,
      "getBoundingClientRect",
    ).mockReturnValue({
      left: 0,
      top: 0,
      right: 30,
      bottom: 30,
      width: 30,
      height: 30,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    window.dispatchEvent(
      new CustomEvent(TOKEN_DRAG_START_EVENT, {
        detail: {
          color: "A",
          pointerId: 11,
          clientX: 5,
          clientY: 5,
          pointerType: "mouse",
        },
      }),
    );
    window.dispatchEvent(pointerWindowEvent("pointermove", 11, 15, 5));
    await nextTick();
    expect(
      wrapper
        .find('[data-testid="board-cell-1-0"] .token-drop-preview')
        .exists(),
    ).toBe(true);
    window.dispatchEvent(pointerWindowEvent("pointerup", 11, 15, 5));
    expect(wrapper.emitted("token-drop")).toEqual([
      [{ color: "A", cell: { x: 1, y: 0 } }],
    ]);

    window.dispatchEvent(
      new CustomEvent(TOKEN_DRAG_START_EVENT, {
        detail: {
          color: "B",
          pointerId: 12,
          clientX: 5,
          clientY: 5,
          pointerType: "mouse",
        },
      }),
    );
    window.dispatchEvent(pointerWindowEvent("pointermove", 12, 40, 5));
    window.dispatchEvent(pointerWindowEvent("pointerup", 12, 40, 5));
    expect(wrapper.emitted("token-drop")?.at(-1)).toEqual([
      { color: "B", cell: null },
    ]);
  });
  it("clears a pending token drag when the room turn becomes inactive", async () => {
    const wrapper = mount(GameBoard, {
      props: {
        arena: createSquareArena(3),
        interactive: true,
        tokenDrops: true,
      },
    });
    await flushPromises();
    window.dispatchEvent(
      new CustomEvent(TOKEN_DRAG_START_EVENT, {
        detail: {
          color: "A",
          pointerId: 31,
          clientX: 5,
          clientY: 5,
          pointerType: "touch",
        },
      }),
    );
    await wrapper.setProps({ interactive: false, tokenDrops: false });
    window.dispatchEvent(pointerWindowEvent("pointermove", 31, 15, 5));
    window.dispatchEvent(pointerWindowEvent("pointerup", 31, 15, 5));
    expect(wrapper.emitted("token-drop")).toBeUndefined();
    expect(wrapper.find(".token-drop-preview").exists()).toBe(false);
  });
});
