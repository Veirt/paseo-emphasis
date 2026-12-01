import { describe, expect, test } from "vitest";
import { emphasisDataSchema } from "../shared/emphasis";
import { parseEmphasis } from "./parse-emphasis";

describe("parseEmphasis block delegation", () => {
  test("returns null for plain markdown, bold-only prose, rules, quotes, and intraword underscores", () => {
    const plain = [
      "### 1. Summary",
      "",
      "- **Why:** In [SPEC.md](file:///repo/SPEC.md) and `__init__.py`, `gen = nil` works.",
      "- **NICE:** Covering notes anyway.",
      "",
      "***",
      "",
      "> **Risk:** check `foo__bar` before deploy.",
      "",
      "| A | B |",
      "| --- | --- |",
      "| 1 | 2 |",
    ].join("\n");
    expect(parseEmphasis(plain, "complete")).toBeNull();
  });

  test("preserves links, inline code, and nested lists in screenshot 1 finding structure", () => {
    const source = [
      "### 4. Interactions missed between PDF ingestion and Simplify",
      "",
      "- BLOCKER — [[Broken]] **`content.PlainText` strips paragraph structure before simplification, compounding PDF layout loss.**",
      "  - `simplify.go` passes `source.SourceHTML` through `content.PlainText` (`sanitize.go`).",
      "  - **Do:** Extract block-delimited plain text (`\\n\\n` at block closing tags).",
      "- SHOULD-FIX — [[Broken]] **Scanned/corrupt PDFs lack clear reader affordances.**",
      "  - When `ExtractPDF` fails, [ReaderArticle.tsx](file:///repo/ReaderArticle.tsx#L10) still shows an error.",
    ].join("\n");

    const data = parseEmphasis(source, "complete");
    expect(data).not.toBeNull();
    expect(() => emphasisDataSchema.parse(data)).not.toThrow();

    expect(data?.blocks.map((block) => block.type)).toEqual(["markdown", "list"]);
    const heading = data?.blocks[0];
    expect(heading?.type === "markdown" && heading.text).toBe(
      "### 4. Interactions missed between PDF ingestion and Simplify",
    );

    const list = data?.blocks[1];
    expect(list?.type).toBe("list");
    if (list?.type === "list") {
      expect(list.omitMarkers).toBe(true);
      expect(list.items).toHaveLength(2);
      expect(list.items[0]?.tag).toEqual({ label: "BLOCKER", tone: "neutral" });
      expect(list.items[0]?.chips).toEqual([{ label: "Broken", tone: "error", icon: "Unlink" }]);
      expect(list.items[0]?.body).toBe(
        "**`content.PlainText` strips paragraph structure before simplification, compounding PDF layout loss.**",
      );
      expect(list.items[0]?.subOrdered).toBe(false);
      expect(list.items[0]?.subOmitMarkers).toBe(false);
      expect(list.items[0]?.subItems).toEqual([
        {
          chips: [],
          body: "`simplify.go` passes `source.SourceHTML` through `content.PlainText` (`sanitize.go`).",
        },
        {
          chips: [{ label: "Do", tone: "action", icon: "ArrowRight" }],
          body: "Extract block-delimited plain text (`\\n\\n` at block closing tags).",
        },
      ]);
      expect(list.items[1]?.body).toContain(
        "[ReaderArticle.tsx](file:///repo/ReaderArticle.tsx#L10)",
      );
    }
  });

  test("preserves bullet alignment and links in screenshot 2 mixed review list", () => {
    const source = [
      "[[Investigate]] [[Observed]] static code, git commit `c8e00bd`; [[Unverified]] live runtime (`adb` absent).",
      "",
      "---",
      "",
      "### 1. Interpretation call (Content vs. Librarian Notes)",
      "",
      "- FINE — [[Keep]] [[Recommended]] **Content simplification is the right call.**",
      "- **Why:** In [SPEC.md](file:///home/veirt/dev/reading-room/SPEC.md#L109-L119), `gen = nil` runs on templates.",
      "- **NICE:** Align [ReaderArticle.tsx](file:///home/veirt/dev/reading-room/ReaderArticle.tsx#L115-L120).",
    ].join("\n");

    const data = parseEmphasis(source, "complete");
    expect(data).not.toBeNull();
    expect(() => emphasisDataSchema.parse(data)).not.toThrow();
    expect(data?.blocks.map((block) => block.type)).toEqual(["chips", "markdown", "list"]);

    const lead = data?.blocks[0];
    if (lead?.type === "chips") {
      expect(lead.chips.map((c) => c.label)).toEqual(["Investigate", "Observed"]);
      expect(lead.inline).toBeUndefined();
      expect(lead.body).toContain("**⚠ Unverified**");
      expect(lead.body).toContain("`c8e00bd`");
    }

    const md = data?.blocks[1];
    expect(md?.type === "markdown" && md.text).toContain("### 1. Interpretation call");

    const list = data?.blocks[2];
    if (list?.type === "list") {
      expect(list.omitMarkers).toBe(false);
      expect(list.items).toHaveLength(3);
      expect(list.items[0]?.chips.map((c) => c.label)).toEqual(["Keep", "Recommended"]);
      expect(list.items[1]?.chips).toEqual([]);
      expect(list.items[1]?.body).toContain(
        "[SPEC.md](file:///home/veirt/dev/reading-room/SPEC.md#L109-L119)",
      );
      expect(list.items[2]?.body).toContain("[ReaderArticle.tsx]");
    }
  });

  test("keeps nested loose sub-lists inside their parent list item", () => {
    const source = [
      "- [[Broken]] **First issue**",
      "  - sub one",
      "",
      "  - sub two",
      "- [[Done]] **Second item**",
    ].join("\n");

    const data = parseEmphasis(source, "complete");
    expect(data?.blocks).toHaveLength(1);
    const list = data?.blocks[0];
    if (list?.type === "list") {
      expect(list.items).toHaveLength(2);
      expect(list.items[0]?.body).toContain("- sub one\n\n- sub two");
    }
  });

  test("renders icon headings, scoreboards, steppers, trees, gauges, and action badges", () => {
    const source = [
      "## Status",
      "",
      "[[Done 6]] [[Failed 0]] [[Needs you 1]]",
      "",
      "[[Passed 27/27]] full suite green",
      "",
      "setup → build → test ✓",
      "",
      "├── client/",
      "│   └── emphasis-message.tsx",
      "└── shared/",
      "",
      "▰▰▰▰▱ 4 of 5 checks done",
      "",
      "**Next:** reload the plugin",
      "**Fix:** escape `[[word]]` with a backslash",
    ].join("\n");

    const data = parseEmphasis(source, "complete");
    expect(data).not.toBeNull();
    expect(() => emphasisDataSchema.parse(data)).not.toThrow();
    expect(data?.blocks.map((b) => b.type)).toEqual([
      "heading",
      "chips",
      "chips",
      "stepper",
      "tree",
      "gauge",
      "chips",
      "chips",
    ]);

    const shortRow = data?.blocks[2];
    if (shortRow?.type === "chips") {
      expect(shortRow.inline).toBe(true);
      expect(shortRow.body).toBe("full suite green");
    }
    const nextRow = data?.blocks[6];
    if (nextRow?.type === "chips") {
      expect(nextRow.inline).toBe(true);
      expect(nextRow.chips[0]?.tone).toBe("action");
    }
    const fixRow = data?.blocks[7];
    if (fixRow?.type === "chips") {
      expect(fixRow.inline).toBeUndefined();
      expect(fixRow.body).toBe("escape `[[word]]` with a backslash");
    }
  });

  test("protects fences and strips trailing unclosed pill tokens only while streaming", () => {
    const fenced = "[[Done]] shipped\n\n```md\n[[Failed]]\n├── tree\n```";
    const data = parseEmphasis(fenced, "complete");
    expect(data?.blocks.map((b) => b.type)).toEqual(["chips", "markdown"]);

    const streaming = parseEmphasis("[[Done]] ok\n\n[[Unclosed", "streaming");
    expect(streaming?.blocks).toEqual([
      {
        type: "chips",
        chips: [{ label: "Done", tone: "success", icon: "Check" }],
        body: "ok",
        inline: true,
      },
    ]);

    const halfClosed = parseEmphasis("[[Done]] ok\n\n[[Done]", "streaming");
    expect(halfClosed?.blocks).toHaveLength(1);

    const loneBracket = parseEmphasis("- [[Done]] item\n[", "streaming");
    expect(loneBracket?.blocks).toHaveLength(1);
    expect(loneBracket?.blocks[0]?.type).toBe("list");

    expect(parseEmphasis("[[Unclosed", "streaming")).toBeNull();

    const streamedInlineCode = parseEmphasis("[[Done]] ok\n\n`[[Unclosed", "streaming");
    expect(streamedInlineCode?.blocks[1]).toEqual({ type: "markdown", text: "`[[Unclosed" });

    const streamedEscaped = parseEmphasis("[[Done]] ok\n\n\\[[Unclosed", "streaming");
    expect(streamedEscaped?.blocks[1]).toEqual({ type: "markdown", text: String.raw`\[[Unclosed` });

    const completeUnclosed = parseEmphasis("[[Done]] ok\n\n[[Unclosed", "complete");
    expect(completeUnclosed?.blocks[1]).toEqual({ type: "markdown", text: "[[Unclosed" });

    const unclosedFence = "[[Done]] ok\n\n```ts\nconst x = '[[Broken]]'";
    const streamedFence = parseEmphasis(unclosedFence, "streaming");
    expect(streamedFence?.blocks.map((b) => b.type)).toEqual(["chips", "markdown"]);
  });

  test("bails out on reference-link and footnote definitions while keeping indented code untouched", () => {
    expect(
      parseEmphasis(
        "See [the spec][spec].\n\n[[Done]] shipped.\n\n[spec]: https://example.com",
        "complete",
      ),
    ).toBeNull();
    expect(
      parseEmphasis("See note[^1].\n\n[[Done]] shipped.\n\n[^1]: important detail", "complete"),
    ).toBeNull();

    expect(
      parseEmphasis("[[Done]] shipped\n\n```md\n[spec]: https://example.com\n```", "complete"),
    ).not.toBeNull();
    expect(
      parseEmphasis("[Note]: prose with multiple words\n\n[[Done]] shipped", "complete"),
    ).not.toBeNull();

    expect(parseEmphasis("\n    [[Done]] indented", "complete")).toBeNull();
    expect(parseEmphasis("Intro paragraph\n\n    [[Done]] indented", "complete")).toBeNull();
    const afterHeading = parseEmphasis("## Status\n\n    [[Broken]] code block", "complete");
    expect(afterHeading?.blocks).toEqual([
      { type: "heading", level: 2, icon: "Gauge", title: "Status" },
      { type: "markdown", text: "    [[Broken]] code block" },
    ]);
    const indentedInsideList = parseEmphasis(
      "- [[Done]] ok\n\n      [[Broken]] code block",
      "complete",
    );
    expect(indentedInsideList?.blocks).toEqual([
      {
        type: "list",
        ordered: false,
        start: 1,
        omitMarkers: true,
        items: [
          {
            chips: [{ label: "Done", tone: "success", icon: "Check" }],
            body: "ok\n\n    [[Broken]] code block",
          },
        ],
      },
    ]);
  });

  test("leaves plain GFM tables in Markdown and promotes pill tables to table blocks", () => {
    const source = [
      "| Plain | Table |",
      "| --- | --- |",
      "| a | b |",
      "",
      "| Module | State |",
      "| --- | :---: |",
      "| parser | [[Done]] |",
    ].join("\n");
    const data = parseEmphasis(source, "complete");
    expect(data?.blocks.map((b) => b.type)).toEqual(["markdown", "table"]);
  });

  test("yields top-level ui and app fences to Generative UI while decorating nested or inline mentions", () => {
    const uiReply = "[[Done]] built UI.\n\n```ui\nMetric(label='OK', value=1)\n```";
    const appReply = "[[Done]] built app.\n\n```app\n<html></html>\n```";
    const streamingUiReply = "[[In progress]] building\n\n~~~ui\nCard()";
    const nestedUiExample = "[[Done]] documented.\n\n````md\n```ui\nMetric()\n```\n````";
    const inlineTicks = "[[Done]] see ```ui``` inline example.";

    expect(parseEmphasis(uiReply, "complete")).toBeNull();
    expect(parseEmphasis(appReply, "complete")).toBeNull();
    expect(parseEmphasis(streamingUiReply, "streaming")).toBeNull();

    const nestedResult = parseEmphasis(nestedUiExample, "complete");
    expect(nestedResult).not.toBeNull();
    expect(() => emphasisDataSchema.parse(nestedResult)).not.toThrow();
    expect(nestedResult?.blocks.map((b) => b.type)).toEqual(["chips", "markdown"]);

    const inlineResult = parseEmphasis(inlineTicks, "complete");
    expect(inlineResult).not.toBeNull();
    expect(() => emphasisDataSchema.parse(inlineResult)).not.toThrow();
    expect(inlineResult?.blocks.map((b) => b.type)).toEqual(["chips"]);
  });
});
