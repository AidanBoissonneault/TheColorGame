// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import LegalView from "./LegalView.vue";
import { getLegalPage } from "../services/legal";

describe("legal pages", () => {
  it("provides static policy routes without matching game URLs", () => {
    expect(getLegalPage("/privacy")).toBe("privacy");
    expect(getLegalPage("/terms/")).toBe("terms");
    expect(getLegalPage("/")).toBeNull();
    expect(getLegalPage("/privacy/settings")).toBeNull();
  });
  it("describes actual guest data, browser storage, hosting and expiry", () => {
    const wrapper = mount(LegalView, { props: { page: "privacy" } });
    expect(wrapper.get("h1").text()).toBe("Privacy policy");
    expect(wrapper.text()).toContain("December 9, 2026");
    expect(wrapper.text()).toContain("localStorage");
    expect(wrapper.text()).toContain("seven days");
    expect(wrapper.text()).toContain("approximately day eight");
    expect(wrapper.text()).toContain("United States");
    expect(wrapper.text()).toContain("does not sell");
    expect(
      wrapper.get('a[href="mailto:aidanboissonneault@gmail.com"]').text(),
    ).toBe("aidanboissonneault@gmail.com");
  });
  it("explains fair play and server authority without purchase or prize obligations", () => {
    const wrapper = mount(LegalView, { props: { page: "terms" } });
    expect(wrapper.get("h1").text()).toBe("Terms of use");
    expect(wrapper.text()).toContain("no bets, payments, cash prizes");
    expect(wrapper.text()).toContain("server validates");
    expect(wrapper.text()).toContain("experimental");
    expect(wrapper.text()).toContain("not affiliated");
    expect(wrapper.get('a[href="/privacy"]').text()).toBe("privacy policy");
  });
});
