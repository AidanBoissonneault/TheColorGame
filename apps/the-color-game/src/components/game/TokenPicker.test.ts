// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import TokenPicker from "./TokenPicker.vue";

function pointerEvent(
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

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});

describe("TokenPicker", () => {
  it("opens an accessible modal, traps focus, closes on Escape, and restores focus", async () => {
    const wrapper = mount(TokenPicker, {
      attachTo: document.body,
      props: { modelValue: "A" },
    });
    const toggle = wrapper.get('[data-testid="open-token-picker"]');
    await toggle.trigger("click");
    await nextTick();
    await flushPromises();
    const dialog = wrapper.get('[data-testid="token-picker-dialog"]');
    expect(dialog.attributes("role")).toBe("dialog");
    expect(dialog.attributes("aria-modal")).toBe("true");
    expect(document.activeElement?.closest('[role="dialog"]')).not.toBeNull();
    const lastButton = dialog.element.querySelectorAll<HTMLElement>(
      "button:not(:disabled)",
    );
    document.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Tab",
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(document.activeElement).toBe(lastButton.item(lastButton.length - 1));
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await nextTick();
    expect(toggle.attributes("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle.element);
    wrapper.unmount();
  });
  it("closes after a token tap so the board can be tapped next", async () => {
    const wrapper = mount(TokenPicker, {
      props: { modelValue: "A", dragToBoard: true },
    });
    const toggle = wrapper.get('[data-testid="open-token-picker"]');
    await toggle.trigger("click");
    await wrapper
      .get('[data-testid="color-B"]')
      .trigger("pointerdown", {
        pointerId: 1,
        button: 0,
        isPrimary: true,
        clientX: 10,
        clientY: 10,
        pointerType: "touch",
      });
    window.dispatchEvent(pointerEvent("pointerup", 1, 10, 10));
    await nextTick();
    expect(toggle.attributes("aria-expanded")).toBe("false");
    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["B"]);
  });
  it("keeps the picker open during a drag and dims it to reveal the board target", async () => {
    const wrapper = mount(TokenPicker, {
      props: { modelValue: "A", dragToBoard: true },
    });
    await wrapper.get('[data-testid="open-token-picker"]').trigger("click");
    await wrapper
      .get('[data-testid="color-B"]')
      .trigger("pointerdown", {
        pointerId: 2,
        button: 0,
        isPrimary: true,
        clientX: 10,
        clientY: 10,
        pointerType: "touch",
      });
    window.dispatchEvent(pointerEvent("pointermove", 2, 22, 18));
    await nextTick();
    expect(
      wrapper.get('[data-testid="token-picker-backdrop"]').classes(),
    ).toContain("dragging");
    window.dispatchEvent(pointerEvent("pointerup", 2, 22, 18));
    await nextTick();
    expect(
      wrapper
        .get('[data-testid="open-token-picker"]')
        .attributes("aria-expanded"),
    ).toBe("true");
  });
  it("closes when the backdrop itself is tapped", async () => {
    const wrapper = mount(TokenPicker, { props: { modelValue: "A" } });
    await wrapper.get('[data-testid="open-token-picker"]').trigger("click");
    await wrapper.get('[data-testid="token-picker-backdrop"]').trigger("click");
    expect(
      wrapper
        .get('[data-testid="open-token-picker"]')
        .attributes("aria-expanded"),
    ).toBe("false");
  });
});
