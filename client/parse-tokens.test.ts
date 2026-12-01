import { describe, expect, test } from "vitest";
import { ACTION_WORDS, CONTEXT_WORDS, TAUGHT_HEADINGS, VOCABULARY } from "../shared/vocabulary";
import { ACTION_ICONS } from "./emphasis-icons";
import {
  extractLeadPrefix,
  isPlainProse,
  isShortInlineBody,
  listRowLayout,
  normalizeInlinePills,
  parseGaugePrefix,
  parseIconHeading,
  parsePill,
  parseStepperLine,
} from "./parse-tokens";

describe("parsePill", () => {
  test("classifies vocabulary tones, synonyms, details, and unknown labels", () => {
    expect(parsePill("Done")).toEqual({ label: "Done", tone: "success", icon: "Check" });
    expect(parsePill("completed")).toEqual({ label: "Done", tone: "success", icon: "Check" });
    expect(parsePill("Passed 12/12")).toEqual({
      label: "Passed 12/12",
      tone: "success",
      icon: "Check",
    });
    expect(parsePill("Needs you")).toEqual({
      label: "Needs you",
      tone: "warning",
      icon: "User",
    });
    expect(parsePill("Broken")).toEqual({ label: "Broken", tone: "error", icon: "Unlink" });
    expect(parsePill("Costs money")).toEqual({
      label: "Costs money",
      tone: "danger",
      icon: "CircleDollarSign",
    });
    expect(parsePill("Investigate")).toEqual({
      label: "Investigate",
      tone: "mode",
      icon: "Search",
    });
    expect(parsePill("Observed")).toEqual({
      label: "Observed",
      tone: "neutral",
      icon: "Eye",
    });
    expect(parsePill("Live")).toEqual({
      label: "Live",
      tone: "success",
      icon: "Rocket",
    });
    expect(parsePill("Custom label")).toEqual({ label: "Custom label", tone: "neutral" });
  });
});

describe("extractLeadPrefix", () => {
  test("lifts action asks as action badges while leaving prose labels like Why and NICE in markdown", () => {
    expect(extractLeadPrefix("**Next:** restart the worker")).toEqual({
      chips: [{ label: "Next", tone: "action", icon: "ArrowRight" }],
      rest: "restart the worker",
    });
    expect(extractLeadPrefix("**Fix:** escape `[[word]]`")).toEqual({
      chips: [{ label: "Fix", tone: "action", icon: "Wrench" }],
      rest: "escape `[[word]]`",
    });
    expect(extractLeadPrefix("**Why:** In [SPEC.md](file:///repo/SPEC.md)")).toBeNull();
    expect(extractLeadPrefix("**NICE:** Covering notes anyway")).toBeNull();
  });

  test("extracts pre-pill tags and balances bold spans across stripped prefixes", () => {
    expect(
      extractLeadPrefix("BLOCKER — [[Broken]] **content.PlainText strips paragraph structure.**"),
    ).toEqual({
      chips: [{ label: "Broken", tone: "error", icon: "Unlink" }],
      tag: { label: "BLOCKER", tone: "neutral" },
      rest: "**content.PlainText strips paragraph structure.**",
    });

    expect(
      extractLeadPrefix("**BLOCKER — [[Broken]] content.PlainText strips structure.**"),
    ).toEqual({
      chips: [{ label: "Broken", tone: "error", icon: "Unlink" }],
      tag: { label: "BLOCKER", tone: "neutral" },
      rest: "**content.PlainText strips structure.**",
    });

    expect(extractLeadPrefix("**Status:** [[Done 6]] [[Failed 1]] shipped")).toEqual({
      chips: [
        { label: "Done 6", tone: "success", icon: "Check" },
        { label: "Failed 1", tone: "error", icon: "X" },
      ],
      tag: { label: "Status", tone: "neutral" },
      rest: "shipped",
    });

    expect(extractLeadPrefix("FINE — [[Keep]] [[Recommended]] **Good call.**")).toEqual({
      chips: [
        { label: "Keep", tone: "success", icon: "Pin" },
        { label: "Recommended", tone: "success", icon: "Star" },
      ],
      tag: { label: "FINE", tone: "neutral" },
      rest: "**Good call.**",
    });
  });
});

describe("parseIconHeading", () => {
  test("lifts plain headings with known icons and leaves numbered or rich headings to Markdown", () => {
    expect(parseIconHeading("## Status")).toEqual({ level: 2, icon: "Gauge", title: "Status" });
    expect(parseIconHeading("## Pipeline")).toEqual({
      level: 2,
      icon: "GitBranch",
      title: "Pipeline",
    });
    expect(parseIconHeading("### 1. Interpretation call (Content vs. Librarian Notes)")).toBeNull();
    expect(parseIconHeading("## Status with [link](https://example.com)")).toBeNull();
    expect(parseIconHeading("## Status `code`")).toBeNull();
  });

  test("keeps vocabulary, context words, action badges, and taught headings covered by icons", () => {
    for (const [tone, group] of Object.entries(VOCABULARY)) {
      for (const word of [...group.core, ...group.also]) {
        const pill = parsePill(word);
        expect(pill.tone).toBe(tone);
        expect(pill.icon).toBeTypeOf("string");
      }
    }
    for (const word of CONTEXT_WORDS) {
      const pill = parsePill(word);
      expect(pill.tone).toBe("neutral");
      expect(pill.icon).toBeTypeOf("string");
    }
    expect(Object.keys(ACTION_ICONS).sort((a, b) => a.localeCompare(b))).toEqual(
      ACTION_WORDS.map((word) => word.toLowerCase()).sort((a, b) => a.localeCompare(b)),
    );
    for (const heading of TAUGHT_HEADINGS) {
      const parsed = parseIconHeading(`## ${heading}`);
      expect(parsed).not.toBeNull();
      expect(parsed?.icon).toBeTypeOf("string");
    }
  });
});

describe("parseStepperLine & parseGaugePrefix", () => {
  test("parses arrow chains of short tokens and rejects prose", () => {
    expect(parseStepperLine("setup → build → test ✓ → deploy")).toEqual([
      { label: "setup", tone: "neutral" },
      { label: "build", tone: "neutral" },
      { label: "test", tone: "neutral", pass: true },
      { label: "deploy", tone: "neutral" },
    ]);
    expect(parseStepperLine("wait for the → build")).toBeNull();
    expect(parseStepperLine("`a → b`")).toBeNull();
  });

  test("parses leading gauge bars", () => {
    expect(parseGaugePrefix("▰▰▰▰▱ 4 of 5 checks done")).toEqual({
      gauge: { filled: 4, total: 5 },
      rest: "4 of 5 checks done",
    });
  });

  test("keeps file paths, URLs, and forge refs out of the plain inline text fast path", () => {
    expect(isPlainProse("Module")).toBe(true);
    expect(isPlainProse("full suite green")).toBe(true);
    expect(isPlainProse("v1.2.3 (4.5s)")).toBe(true);
    expect(isPlainProse("src/auth.ts")).toBe(false);
    expect(isPlainProse("parse-tokens.ts:42")).toBe(false);
    expect(isPlainProse("https://example.com")).toBe(false);
    expect(isPlainProse("see owner/repo#12")).toBe(false);
    expect(isShortInlineBody("src/auth.ts", false, 1)).toBe(false);
    expect(isShortInlineBody("full suite green", false, 1)).toBe(true);
    expect(isShortInlineBody("full suite green", false, 2)).toBe(true);
    expect(isShortInlineBody("a".repeat(35), false, 2)).toBe(false);
    expect(isShortInlineBody("short", false, 4)).toBe(false);
  });

  test("decides per-item inline layout and retains markers for stacked decorated items", () => {
    const shortItem = { chips: [{ label: "Done", tone: "success" as const }], body: "all green" };
    const richItem = {
      chips: [{ label: "Observed", tone: "neutral" as const }],
      body: "`./lever doctor` reported ok",
    };
    const taggedItem = {
      tag: { label: "BLOCKER", tone: "neutral" as const },
      chips: [{ label: "Broken", tone: "error" as const }],
      body: "short",
    };

    expect(listRowLayout(shortItem, true, false)).toEqual({ inlineLead: true, showGutter: false });
    expect(listRowLayout(shortItem, true, true)).toEqual({ inlineLead: true, showGutter: false });
    expect(listRowLayout(richItem, true, false)).toEqual({ inlineLead: false, showGutter: true });
    expect(listRowLayout(taggedItem, true, false)).toEqual({ inlineLead: false, showGutter: true });
    expect(listRowLayout({ chips: [], body: "plain" }, true, false)).toEqual({
      inlineLead: false,
      showGutter: false,
    });
  });
});

describe("normalizeInlinePills", () => {
  test("replaces mid-prose pills while skipping code spans, fences, and escapes", () => {
    const input = [
      "saw a; [[Unverified]] runtime and **the [[Done]] build**.",
      "keep `[[Done]]` and ``a ` [[Failed]]` `` and \\[[Literal]] intact.",
      "```ts",
      "const x = '[[Broken]]';",
      "```",
    ].join("\n");
    const result = normalizeInlinePills(input);
    expect(result.changed).toBe(true);
    expect(result.text).toBe(
      [
        "saw a; **⚠ Unverified** runtime and **the ✓ Done build**.",
        "keep `[[Done]]` and ``a ` [[Failed]]` `` and \\[[Literal]] intact.",
        "```ts",
        "const x = '[[Broken]]';",
        "```",
      ].join("\n"),
    );
  });

  test("handles closing fences with suffixes, intraword underscores, and indented code", () => {
    const fenced = ["```ts", "```notclose", "[[Done]]", "```", "after [[Done]]"].join("\n");
    expect(normalizeInlinePills(fenced).text).toBe(
      ["```ts", "```notclose", "[[Done]]", "```", "after **✓ Done**"].join("\n"),
    );

    const intraword = "check foo__bar and 2 ** 3 then [[Done]]";
    expect(normalizeInlinePills(intraword).text).toBe("check foo__bar and 2 ** 3 then **✓ Done**");

    const indented = ["    [[Done]] stays literal", "", "    [[Failed]] still code"].join("\n");
    expect(normalizeInlinePills(indented)).toEqual({ text: indented, changed: false });
  });
});
