import type {
  PluginHookContext,
  PluginHookPayload,
  PluginHookResult,
  PluginHooks,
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

type AnyHookHandler = {
  [K in keyof PluginHooks]: (
    payload: PluginHookPayload<K>,
    context: PluginHookContext,
  ) => Promise<PluginHookResult<K>>;
}[keyof PluginHooks];

function unexpected(): never {
  throw new Error("unexpected server context call in test");
}

function isOpenBeforeHandler(
  name: keyof PluginHooks,
  _handler: AnyHookHandler,
): _handler is OpenBeforeHandler {
  return name === "agent.open.before";
}

function createUnexpectedPaseoApi(): PluginHookContext["paseo"] {
  return {
    hosts: {
      list: unexpected,
      observe: unexpected,
      add: unexpected,
      update: unexpected,
      remove: unexpected,
      client: unexpected,
    },
    dispose: unexpected,
    observeEvents: unexpected,
    terminals: { create: unexpected, list: unexpected, ref: unexpected },
    workspaces: {
      list: unexpected,
      ref: unexpected,
      open: unexpected,
      create: unexpected,
      archive: unexpected,
      subscribe: unexpected,
    },
    projects: { list: unexpected, subscribe: unexpected },
    agents: { list: unexpected, ref: unexpected, create: unexpected, subscribe: unexpected },
    providers: {
      listModels: unexpected,
      listModes: unexpected,
      listControls: unexpected,
      listFeatures: unexpected,
      listAvailable: unexpected,
      snapshot: unexpected,
      waitForReady: unexpected,
      refresh: unexpected,
      diagnostic: unexpected,
      listUsage: unexpected,
      subscribe: unexpected,
    },
    config: { get: unexpected, patch: unexpected },
  };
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
          if (state.status === "invalid") {
            return state;
          }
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
      if (isOpenBeforeHandler(name, handler)) {
        openBeforeHandler = handler;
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
      if (!openBeforeHandler) {
        throw new Error("agent.open.before hook was not registered");
      }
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
      const context: PluginHookContext = {
        paseo: createUnexpectedPaseoApi(),
        signal: new AbortController().signal,
      };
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
