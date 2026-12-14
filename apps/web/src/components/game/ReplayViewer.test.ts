// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createRoomState } from "@byaidan/sdk/room";
import { createSquareArena } from "@byaidan/sdk/board";
import { loadEvents, type ReplayEvent } from "../../services/api";
import ReplayViewer from "./ReplayViewer.vue";

vi.mock("../../services/api", () => ({ loadEvents: vi.fn() }));
const session = { code: "ABCDEF", token: "test", playerId: "p1" };
function event(revision: number, type = "place"): ReplayEvent {
  const room = createRoomState("room", "ABCDEF", {
    id: "p1",
    name: "One",
    seat: 0,
    ready: true,
    eliminated: false,
  });
  room.arena = createSquareArena(3);
  room.pieces = [{ x: 0, y: 0, color: "A" }];
  room.revision = revision;
  return {
    revision,
    actorId: "p1",
    type,
    action: { type: "place", pieces: room.pieces },
    room,
    createdAt: 1_000,
  };
}
beforeEach(() => vi.mocked(loadEvents).mockReset());

describe("ReplayViewer", () => {
  it("loads immutable server snapshots and steps backward without sending commands", async () => {
    vi.mocked(loadEvents).mockResolvedValue({
      events: [event(3), event(4, "challenge")],
      nextAfter: null,
    });
    const wrapper = mount(ReplayViewer, { props: { session } });
    await flushPromises();
    expect(wrapper.get('[data-testid="replay-caption"]').text()).toContain(
      "Declared impossible",
    );
    await wrapper.get('[data-testid="replay-previous"]').trigger("click");
    expect(wrapper.get('[data-testid="replay-caption"]').text()).toContain(
      "Placed pieces",
    );
    expect(
      wrapper.get('[data-testid="replay-previous"]').attributes("disabled"),
    ).toBeDefined();
    expect(loadEvents).toHaveBeenCalledWith(session, -1);
  });
  it("fetches the next cursor without losing earlier steps", async () => {
    vi.mocked(loadEvents)
      .mockResolvedValueOnce({ events: [event(1)], nextAfter: 1 })
      .mockResolvedValueOnce({ events: [event(2)], nextAfter: null });
    const wrapper = mount(ReplayViewer, { props: { session } });
    await flushPromises();
    await wrapper.get('[data-testid="replay-load-more"]').trigger("click");
    await flushPromises();
    expect(loadEvents).toHaveBeenLastCalledWith(session, 1);
    expect(wrapper.get('[data-testid="replay-caption"]').text()).toContain(
      "revision 2",
    );
    await wrapper.get('[data-testid="replay-previous"]').trigger("click");
    expect(wrapper.get('[data-testid="replay-caption"]').text()).toContain(
      "revision 1",
    );
    expect(wrapper.find('[data-testid="replay-load-more"]').exists()).toBe(
      false,
    );
  });
  it("renders proof from its action even after the final state clears the proof", async () => {
    const final = event(5, "submit_proof");
    final.action = {
      type: "submit_proof",
      proof: {
        partners: [],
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
    };
    final.room.proof = null;
    vi.mocked(loadEvents).mockResolvedValue({
      events: [final],
      nextAfter: null,
    });
    const wrapper = mount(ReplayViewer, { props: { session } });
    await flushPromises();
    expect(wrapper.get(".path-rail").attributes("points")).toBe(
      "0.5,0.5 1.5,0.5",
    );
  });
});
