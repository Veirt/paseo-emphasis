import { describe, expect, test } from "vitest";
import { parseRatio, ratioToneOf, tinted } from "./emphasis-style";

describe("tinted", () => {
  test("applies clamped alpha across 3/4/6/8-digit hex and rgb/rgba inputs", () => {
    expect(tinted("#abc", 0x20)).toBe("#aabbcc20");
    expect(tinted("#abcd", 0x20)).toBe("#aabbcc20");
    expect(tinted("#112233", 0x40)).toBe("#11223340");
    expect(tinted("#112233ff", 0x40)).toBe("#11223340");
    expect(tinted("rgb(10, 20, 30)", 128)).toBe("rgba(10, 20, 30, 0.502)");
    expect(tinted("rgba(10, 20, 30, 0.9)", 128)).toBe("rgba(10, 20, 30, 0.502)");
    expect(tinted("#112233", -10)).toBe("#11223300");
    expect(tinted("#112233", 999)).toBe("#112233ff");
    expect(tinted("transparent", 0x40)).toBe("transparent");
  });
});

describe("parseRatio & ratioToneOf", () => {
  test("parses valid ratios and rejects out-of-range or zero-denominator strings", () => {
    expect(parseRatio("Passed 12/12")).toEqual({ n: 12, d: 12 });
    expect(parseRatio("3/5")).toEqual({ n: 3, d: 5 });
    expect(parseRatio("6/5")).toBeUndefined();
    expect(parseRatio("0/0")).toBeUndefined();
    expect(parseRatio("Done 6")).toBeUndefined();
  });

  test("maps completion ratios to calibrated status tones", () => {
    expect(ratioToneOf("success", 12, 12)).toBe("success");
    expect(ratioToneOf("success", 3, 5)).toBe("warning");
    expect(ratioToneOf("success", 0, 5)).toBe("error");
    expect(ratioToneOf("warning", 0, 5)).toBe("neutral");
    expect(ratioToneOf("warning", 2, 5)).toBe("warning");
  });
});
