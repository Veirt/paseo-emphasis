import { describe, expect, it } from "vitest";
import { buildFullInstructions, EMPHASIS_MARKER } from "./instructions";
import { ACTION_WORDS, CONTEXT_WORDS, TAUGHT_HEADINGS, VOCABULARY } from "./vocabulary";

describe("buildFullInstructions", () => {
  const text = buildFullInstructions();

  it("carries the marker exactly once so repeated injection cannot stack copies", () => {
    expect(text.split(EMPHASIS_MARKER)).toHaveLength(2);
  });

  it("teaches every canonical pill word from the vocabulary", () => {
    for (const { core } of Object.values(VOCABULARY)) {
      for (const word of core) {
        expect(text).toContain(`[[${word}]]`);
      }
    }
  });

  it("teaches the context words, action badges, and icon headings", () => {
    for (const word of CONTEXT_WORDS) {
      expect(text).toContain(`[[${word}]]`);
    }
    for (const word of ACTION_WORDS) {
      expect(text).toContain(`**${word}:**`);
    }
    for (const heading of TAUGHT_HEADINGS) {
      expect(text).toContain(`## ${heading}`);
    }
  });

  it("enforces mutual exclusion between Emphasis markup and Generative UI fences", () => {
    expect(text).toContain("```ui");
    expect(text).toContain("```app");
    expect(text).toContain("never mix");
  });
});
