import type {
  PluginHookContext,
  PluginHooks,
  PluginHookPayload,
  PluginHookResult,
  PluginServerContext,
  PluginSessionOpenRequest,
  PluginSettingsState,
} from "@getpaseo/plugin/server";
import { describe, expect, test } from "vitest";
import contribute from "../index.server";
import { buildFullInstructions, EMPHASIS_MARKER } from "../shared/instructions";
import { emphasisSettings } from "../shared/settings";

type OpenBeforeHandler = (
  payload: PluginHookPayload<"agent.open.before">,
  context: PluginHookContext,
) => Promise<PluginHookResult<"agent.open.before">>;

function unexpected(): never {
  throw new Error("unexpected server context call in test");
}

function createServerHarness(initialState: PluginSettingsState<typeof emphasisSettings.schema>) {
  let state = initialState;
  const hookNames: Array<keyof PluginHooks> = [];
  let openBeforeHandler: OpenBeforeHandler | undefined;
  let registeredSettingsId: string | undefined;

  const server: PluginServerContext = {
    registerSettings(definition) {
      registeredSettingsId = definition.id;
      return {
        async read() {
          if (state.status === "invalid") return state;
          return {
            status: "ready",
            revision: state.revision,
            values: definition.schema.parse(state.values),
          };
        },
        subscribe() {
          return () => {};
        },
      };
    },
    addHook(name, handler) {
      hookNames.push(name);
      if (name === "agent.open.before") {
        // SAFETY: guarded by `name === "agent.open.before"`.
        openBeforeHandler = handler as OpenBeforeHandler;
      }
      return () => {};
    },
    handle: unexpected,
    registerProvider: unexpected,
    registerUsageSource: unexpected,
    registerWorktreeManager: unexpected,
    registerTunnelProvider: unexpected,
    notifications: { send: unexpected },
    on: unexpected,
    before: unexpected,
  };

  const cleanup = contribute(server);
  return {
    cleanup,
    hookNames,
    get registeredSettingsId() {
      return registeredSettingsId;
    },
    setState(next: PluginSettingsState<typeof emphasisSettings.schema>) {
      state = next;
    },
    async runOpenBefore(overrides: Partial<PluginSessionOpenRequest> = {}) {
      if (!openBeforeHandler) throw new Error("agent.open.before hook was not registered");
      const request: PluginSessionOpenRequest = {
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
      // SAFETY: agent.open.before handler under test only inspects payload.request.
      const context = {} as PluginHookContext;
      return openBeforeHandler({ request }, context);
    },
  };
}

describe("index.server contribute", () => {
  test("registers settings and agent.open.before instead of agent.create.before", () => {
    const harness = createServerHarness({
      status: "ready",
      revision: "rev-1",
      values: { autoInstructions: true },
    });

    expect(harness.registeredSettingsId).toBe(emphasisSettings.id);
    expect(harness.hookNames).toEqual(["agent.open.before"]);
    harness.cleanup();
  });

  test("appends guidance to interactive non-background opens while preserving existing prompts", async () => {
    const harness = createServerHarness({
      status: "ready",
      revision: "rev-1",
      values: { autoInstructions: true },
    });

    const result = await harness.runOpenBefore({
      reason: "resume",
      appendSystemPrompt: ["Team engineering guide"],
    });

    expect(result).toBeDefined();
    expect(result?.appendSystemPrompt).toEqual(["Team engineering guide", buildFullInstructions()]);
  });

  test("skips history opens, background agents, disabled settings, invalid settings, and duplicate markers", async () => {
    const harness = createServerHarness({
      status: "ready",
      revision: "rev-1",
      values: { autoInstructions: true },
    });

    expect(await harness.runOpenBefore({ purpose: "history" })).toBeUndefined();
    expect(await harness.runOpenBefore({ background: true })).toBeUndefined();
    expect(
      await harness.runOpenBefore({ appendSystemPrompt: [`Prefix ${EMPHASIS_MARKER} suffix`] }),
    ).toBeUndefined();

    harness.setState({
      status: "ready",
      revision: "rev-2",
      values: { autoInstructions: false },
    });
    expect(await harness.runOpenBefore()).toBeUndefined();

    harness.setState({
      status: "invalid",
      revision: "rev-3",
      error: "corrupt settings",
    });
    expect(await harness.runOpenBefore()).toBeUndefined();
  });
});
