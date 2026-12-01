import type { PluginSessionOpenRequest, PluginSettingsState } from "@getpaseo/plugin/server";
import { describe, expect, test } from "vitest";
import { buildFullInstructions, EMPHASIS_MARKER } from "../shared/instructions";
import type { emphasisSettings } from "../shared/settings";
import { applyEmphasisInstructions } from "./open-before";

function makeRequest(overrides: Partial<PluginSessionOpenRequest> = {}): PluginSessionOpenRequest {
  return {
    agentId: "agent-1",
    workspaceId: "wks-1",
    provider: "claude",
    cwd: "/repo",
    reason: "create",
    purpose: "interactive",
    title: null,
    background: false,
    labels: {},
    metadata: {},
    tools: [],
    env: {},
    mcpServers: {},
    ...overrides,
  };
}

const ENABLED_SETTINGS: PluginSettingsState<typeof emphasisSettings.schema> = {
  status: "ready",
  revision: "rev-1",
  values: { autoInstructions: true },
};

describe("applyEmphasisInstructions", () => {
  test("appends guidance to interactive non-background opens while preserving existing prompts", () => {
    const result = applyEmphasisInstructions(
      makeRequest({
        reason: "resume",
        appendSystemPrompt: ["Team engineering guide"],
      }),
      ENABLED_SETTINGS,
    );

    expect(result).toBeDefined();
    expect(result?.appendSystemPrompt).toEqual(["Team engineering guide", buildFullInstructions()]);
  });

  test("skips history opens, background agents, disabled settings, invalid settings, and duplicate markers", () => {
    expect(
      applyEmphasisInstructions(makeRequest({ purpose: "history" }), ENABLED_SETTINGS),
    ).toBeUndefined();
    expect(
      applyEmphasisInstructions(makeRequest({ background: true }), ENABLED_SETTINGS),
    ).toBeUndefined();
    expect(
      applyEmphasisInstructions(
        makeRequest({ appendSystemPrompt: [`Prefix ${EMPHASIS_MARKER} suffix`] }),
        ENABLED_SETTINGS,
      ),
    ).toBeUndefined();
    expect(
      applyEmphasisInstructions(makeRequest(), {
        status: "ready",
        revision: "rev-2",
        values: { autoInstructions: false },
      }),
    ).toBeUndefined();
    expect(
      applyEmphasisInstructions(makeRequest(), {
        status: "invalid",
        revision: "rev-3",
        error: "corrupt settings",
      }),
    ).toBeUndefined();
  });
});
