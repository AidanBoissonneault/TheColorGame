// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { PALETTE, colorHex } from "@byaidan/sdk/visuals";
import ColorPalette from "./ColorPalette.vue";
import { TOKEN_DRAG_START_EVENT } from "@byaidan/sdk/visuals/token-drag";

describe("ColorPalette", () => {
  it("uses distinct extended colors and keeps their IDs off the chips", () => {
    expect(new Set(PALETTE.map(token => token.color)).size).toBe(2048);
    const wrapper = mount(ColorPalette, { props: { modelValue: "T138", ids: ["T17", "T138"] } });
    const token = wrapper.get('[data-color="T138"]');
    expect(token.text()).toBe("");
    expect(token.attributes("style")).toContain(colorHex("T138"));
    expect(token.attributes("aria-label")).toBe("Color T138");
  });
  it("offers 16 unlabeled chips with accessible color names", async () => {
    const wrapper = mount(ColorPalette, { props: { modelValue: "A" } });
    expect(wrapper.findAll("button")).toHaveLength(16);
    await wrapper.get('[data-testid="color-P"]').trigger("click");
    expect(wrapper.emitted("update:modelValue")).toEqual([["P"]]);
    expect(
      wrapper.get('[data-testid="color-A"]').attributes("aria-pressed"),
    ).toBe("true");
    expect(wrapper.get('[data-testid="color-A"]').text()).toBe("");
    expect(
      wrapper.get('[data-testid="color-A"]').attributes("aria-label"),
    ).toBe("Color A");
  });
  it("prevents selection once both pieces are on the board", async () => {
    const wrapper = mount(ColorPalette, {
      props: { modelValue: "A", counts: { B: 2 } },
    });
    expect(wrapper.find('[data-testid="color-B"]').exists()).toBe(false);
    expect(
      wrapper.get('[data-testid="color-C"]').attributes("disabled"),
    ).toBeUndefined();
  });
  it("offers only represented colors for proof drawing and keeps pairs selectable", async () => {
    const wrapper = mount(ColorPalette, {
      props: { modelValue: "B", ids: ["B", "P"] },
    });
    expect(wrapper.findAll("button")).toHaveLength(2);
    expect(wrapper.find('[data-testid="color-A"]').exists()).toBe(false);
    await wrapper.get('[data-testid="color-P"]').trigger("click");
    expect(wrapper.emitted("update:modelValue")).toEqual([["P"]]);
    expect(
      wrapper.get('[data-testid="color-B"]').attributes("disabled"),
    ).toBeUndefined();
  });
  it("starts board drags only from primary left presses and selects the source color", async () => {
    const listener = vi.fn();
    window.addEventListener(TOKEN_DRAG_START_EVENT, listener);
    const wrapper = mount(ColorPalette, {
      props: { modelValue: "A", dragToBoard: true },
    });
    await wrapper
      .get('[data-testid="color-B"]')
      .trigger("pointerdown", {
        button: 2,
        pointerId: 3,
        isPrimary: true,
        clientX: 2,
        clientY: 2,
        pointerType: "mouse",
      });
    expect(listener).not.toHaveBeenCalled();
    await wrapper
      .get('[data-testid="color-B"]')
      .trigger("pointerdown", {
        button: 0,
        pointerId: 4,
        isPrimary: false,
        clientX: 2,
        clientY: 2,
        pointerType: "touch",
      });
    expect(listener).not.toHaveBeenCalled();
    await wrapper
      .get('[data-testid="color-B"]')
      .trigger("pointerdown", {
        button: 0,
        pointerId: 5,
        isPrimary: true,
        clientX: 3,
        clientY: 4,
        pointerType: "mouse",
      });
    expect(listener).toHaveBeenCalledTimes(1);
    expect((listener.mock.calls[0]?.[0] as CustomEvent).detail).toMatchObject({
      color: "B",
      pointerId: 5,
      clientX: 3,
      clientY: 4,
    });
    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["B"]);
    window.removeEventListener(TOKEN_DRAG_START_EVENT, listener);
  });
});
