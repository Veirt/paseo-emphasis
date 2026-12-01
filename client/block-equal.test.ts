import { describe, expect, test } from "vitest";
import { sameList, sameTable } from "./block-equal";
import { parseEmphasis } from "./parse-emphasis";

describe("block-equal", () => {
  test("sameList compares equal nested list blocks and detects chip, tag, body, and sub-item mutations", () => {
    const source = [
      "- BLOCKER — [[Broken]] **Lost structure**",
      "  - `simplify.go` detail",
      "  - **Do:** fix extraction",
    ].join("\n");
    const left = parseEmphasis(source, "streaming")?.blocks[0];
    const right = parseEmphasis(source, "streaming")?.blocks[0];
    expect(left?.type).toBe("list");
    expect(right?.type).toBe("list");
    if (left?.type !== "list" || right?.type !== "list") {
      return;
    }

    expect(sameList(left, right)).toBe(true);

    const changedChip = parseEmphasis(
      [
        "- BLOCKER — [[Failed]] **Lost structure**",
        "  - `simplify.go` detail",
        "  - **Do:** fix extraction",
      ].join("\n"),
      "streaming",
    )?.blocks[0];
    const changedTag = parseEmphasis(
      [
        "- MINOR — [[Broken]] **Lost structure**",
        "  - `simplify.go` detail",
        "  - **Do:** fix extraction",
      ].join("\n"),
      "streaming",
    )?.blocks[0];
    const changedSubOrder = parseEmphasis(
      [
        "- BLOCKER — [[Broken]] **Lost structure**",
        "  1. `simplify.go` detail",
        "  2. **Do:** fix extraction",
      ].join("\n"),
      "streaming",
    )?.blocks[0];
    const changedSubBody = parseEmphasis(
      [
        "- BLOCKER — [[Broken]] **Lost structure**",
        "  - `simplify.go` detail",
        "  - **Do:** rewrite extraction",
      ].join("\n"),
      "streaming",
    )?.blocks[0];

    for (const variant of [changedChip, changedTag, changedSubOrder, changedSubBody]) {
      expect(variant?.type).toBe("list");
      if (variant?.type === "list") {
        expect(sameList(left, variant)).toBe(false);
      }
    }
  });

  test("sameTable compares equal decorated tables and detects alignment and cell mutations", () => {
    const source = [
      "| Module | State | Progress | Checks | Pipeline |",
      "| --- | :---: | --- | ---: | --- |",
      "| [parse.ts](file:///repo/parse.ts) | [[Done]] | ▰▰▰▰▱ | 36/36 ✓ | lint → test ✓ |",
    ].join("\n");
    const left = parseEmphasis(source, "complete")?.blocks[0];
    const right = parseEmphasis(source, "complete")?.blocks[0];
    expect(left?.type).toBe("table");
    expect(right?.type).toBe("table");
    if (left?.type !== "table" || right?.type !== "table") {
      return;
    }

    expect(sameTable(left.table, right.table)).toBe(true);

    const variants = [
      [
        "| Module | State | Progress | Checks | Pipeline |",
        "| --- | ---: | --- | ---: | --- |",
        "| [parse.ts](file:///repo/parse.ts) | [[Done]] | ▰▰▰▰▱ | 36/36 ✓ | lint → test ✓ |",
      ].join("\n"),
      [
        "| Module | State | Progress | Checks | Pipeline |",
        "| --- | :---: | --- | ---: | --- |",
        "| [parse.ts](file:///repo/parse.ts) | [[Failed]] | ▰▰▰▰▱ | 36/36 ✓ | lint → test ✓ |",
      ].join("\n"),
      [
        "| Module | State | Progress | Checks | Pipeline |",
        "| --- | :---: | --- | ---: | --- |",
        "| [parse.ts](file:///repo/parse.ts) | [[Done]] | ▰▰▰▱▱ | 36/36 ✓ | lint → test ✓ |",
      ].join("\n"),
      [
        "| Module | State | Progress | Checks | Pipeline |",
        "| --- | :---: | --- | ---: | --- |",
        "| [parse.ts](file:///repo/parse.ts) | [[Done]] | ▰▰▰▰▱ | 36/36 ✗ | lint → test ✓ |",
      ].join("\n"),
      [
        "| Module | State | Progress | Checks | Pipeline |",
        "| --- | :---: | --- | ---: | --- |",
        "| [parse.ts](file:///repo/parse.ts) | [[Done]] | ▰▰▰▰▱ | 36/36 ✓ | [[Done]] |",
      ].join("\n"),
    ];

    for (const variantSource of variants) {
      const variant = parseEmphasis(variantSource, "complete")?.blocks[0];
      expect(variant?.type).toBe("table");
      if (variant?.type === "table") {
        expect(sameTable(left.table, variant.table)).toBe(false);
      }
    }
  });
});
