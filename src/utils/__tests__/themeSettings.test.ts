import { describe, expect, it } from "vitest";
import {
  normalizeThemeSettings,
  readStoredDarkBrandColor,
  persistDarkBrandColor,
} from "@/utils/themeSettings";

describe("normalizeThemeSettings", () => {
  it("keeps mini and falls unknown saved view modes back to compact", () => {
    const settings = normalizeThemeSettings({
      desktopNodeViewMode: "retired-view",
      mobileNodeViewMode: "retired-view",
    } as never);

    expect(settings.desktopNodeViewMode).toBe("compact");
    expect(settings.mobileNodeViewMode).toBe("compact");
    expect(normalizeThemeSettings({ desktopNodeViewMode: "mini" }).desktopNodeViewMode).toBe(
      "mini",
    );
    expect(normalizeThemeSettings({ mobileNodeViewMode: "mini" }).mobileNodeViewMode).toBe("mini");
    expect(normalizeThemeSettings({ mobileNodeViewMode: "list" }).mobileNodeViewMode).toBe(
      "compact",
    );
  });

  it("normalizes overviewMicroVisualMode defaulting to dynamic and accepting static", () => {
    expect(normalizeThemeSettings({}).overviewMicroVisualMode).toBe("dynamic");
    expect(normalizeThemeSettings({ overviewMicroVisualMode: "static" }).overviewMicroVisualMode).toBe("static");
    expect(normalizeThemeSettings({ overviewMicroVisualMode: "unknown" as never }).overviewMicroVisualMode).toBe("dynamic");
  });

  it("defaults overview ratings on unless explicitly disabled", () => {
    const defaults = normalizeThemeSettings({});
    expect(defaults.showOverviewRatings).toBe(true);
    expect(defaults.showBandwidthRating).toBe(true);

    expect(normalizeThemeSettings({ showOverviewRatings: false }).showOverviewRatings).toBe(false);
    expect(normalizeThemeSettings({ showBandwidthRating: false }).showBandwidthRating).toBe(false);
  });

  it("normalizes homepage multi-ping tasks while preserving an enabled draft for repair", () => {
    const untouched = normalizeThemeSettings({});
    expect(untouched.enableHomepageMultiPing).toBe(true);
    expect(untouched.homepageMultiPingTaskIds).toEqual([1, 2, 3]);
    expect(normalizeThemeSettings({ enableHomepageMultiPing: false }).enableHomepageMultiPing).toBe(
      false,
    );
    expect(
      normalizeThemeSettings({ homepageMultiPingTaskIds: [] }).homepageMultiPingTaskIds,
    ).toEqual([]);
    expect(
      normalizeThemeSettings({
        enableHomepageMultiPing: true,
        homepageMultiPingTaskIds: [3, 1],
      }).enableHomepageMultiPing,
    ).toBe(true);

    const resolved = normalizeThemeSettings({
      enableHomepageMultiPing: true,
      homepageMultiPingTaskIds: [3, 1, 3, 2, 4],
    });
    expect(resolved.enableHomepageMultiPing).toBe(true);
    expect(resolved.homepageMultiPingTaskIds).toEqual([3, 1, 2, 4]);
  });

  it("defaults home sort to weight ascending and falls back to a field's natural direction", () => {
    const base = normalizeThemeSettings({});
    expect(base.enableHomeSort).toBe(true);
    expect(base.homeSortField).toBe("default");
    expect(base.homeSortDirection).toBe("asc");

    // 指定字段但缺省方向 → 回落该字段自然方向(网速为降序)。
    expect(normalizeThemeSettings({ homeSortField: "speed" } as never).homeSortDirection).toBe("desc");
    // 非法字段回落 default。
    expect(normalizeThemeSettings({ homeSortField: "nope" } as never).homeSortField).toBe("default");
  });

  it("keeps fake ping off unless explicitly enabled", () => {
    expect(normalizeThemeSettings({}).fakePingForUnbound).toBe(false);
    expect(normalizeThemeSettings({ fakePingForUnbound: true }).fakePingForUnbound).toBe(true);
    // 非布尔真值不算显式开启。
    expect(
      normalizeThemeSettings({ fakePingForUnbound: "yes" } as never).fakePingForUnbound,
    ).toBe(false);
  });

  it("defaults showPriceForGuests to false unless explicitly enabled", () => {
    expect(normalizeThemeSettings({}).showPriceForGuests).toBe(false);
    expect(normalizeThemeSettings({ showPriceForGuests: true }).showPriceForGuests).toBe(true);
    expect(normalizeThemeSettings({ showPriceForGuests: false }).showPriceForGuests).toBe(false);
    expect(normalizeThemeSettings({ showPriceForGuests: "yes" } as never).showPriceForGuests).toBe(false);
  });

  it("parses hiddenNodes from a delimited string and dedupes", () => {
    expect(normalizeThemeSettings({}).hiddenNodes).toEqual([]);
    expect(
      normalizeThemeSettings({ hiddenNodes: "节点A, 节点A\nuuid-1；节点B" } as never).hiddenNodes,
    ).toEqual(["节点A", "uuid-1", "节点B"]);
  });

  it("normalizes and trims adminNickname cleanly", () => {
    expect(normalizeThemeSettings({}).adminNickname).toBe("");
    expect(normalizeThemeSettings({ adminNickname: "  jerry  " }).adminNickname).toBe("jerry");
  });

  it("normalizes enableClusterFlip correctly with default true", () => {
    expect(normalizeThemeSettings({ enableClusterFlip: true }).enableClusterFlip).toBe(true);
    expect(normalizeThemeSettings({ enableClusterFlip: false }).enableClusterFlip).toBe(false);
    expect(normalizeThemeSettings({}).enableClusterFlip).toBe(true);
    expect(normalizeThemeSettings({ enableClusterFlip: undefined }).enableClusterFlip).toBe(true);
  });

  it("normalizes serverCardTemplate, defaulting to layered", () => {
    expect(normalizeThemeSettings({}).serverCardTemplate).toBe("layered");
    expect(normalizeThemeSettings({ serverCardTemplate: "layered" }).serverCardTemplate).toBe("layered");
    expect(normalizeThemeSettings({ serverCardTemplate: "classic" }).serverCardTemplate).toBe("classic");
    expect(normalizeThemeSettings({ serverCardTemplate: "unknown" as never }).serverCardTemplate).toBe("layered");
  });

  it("defaults enableDarkBrandColor to true and normalizes false when explicitly set", () => {
    expect(normalizeThemeSettings({}).enableDarkBrandColor).toBe(true);
    expect(normalizeThemeSettings(null).enableDarkBrandColor).toBe(true);
    expect(normalizeThemeSettings({ enableDarkBrandColor: true }).enableDarkBrandColor).toBe(true);
    expect(normalizeThemeSettings({ enableDarkBrandColor: false }).enableDarkBrandColor).toBe(false);
  });

  it("reads and persists dark brand color in localStorage", () => {
    persistDarkBrandColor(false);
    expect(readStoredDarkBrandColor()).toBe(false);
    persistDarkBrandColor(true);
    expect(readStoredDarkBrandColor()).toBe(true);
  });
});
