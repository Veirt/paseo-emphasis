import type {
  PluginAgentCommandContext,
  PluginClientContext,
  PluginClientSlashCommandContribution,
  PluginI18n,
  PluginPaseoApi,
  PluginSettingsScreenContribution,
  PluginText,
  PluginTimelineTransformerContribution,
} from "@getpaseo/plugin/client";
import { describe, expect, test, vi } from "vitest";
import type { ZodType } from "zod";
import { EMPHASIS_KIND, EMPHASIS_VERSION } from "../shared/emphasis";
import { buildFullInstructions } from "../shared/instructions";

vi.mock("react-native", () => ({
  StyleSheet: { hairlineWidth: 1 },
  View: "View",
  Text: "Text",
}));

vi.mock("@getpaseo/plugin/client", () => ({
  useSettings: vi.fn(),
}));

vi.mock("@getpaseo/plugin/client/ui", () => ({
  Icon: "Icon",
  Markdown: "Markdown",
  ScrollView: "ScrollView",
  StreamedText: "StreamedText",
  SettingsCard: "SettingsCard",
  SettingsSection: "SettingsSection",
  SettingsSwitch: "SettingsSwitch",
}));

const { default: contribute } = await import("../index.client");

type AgentHandle = ReturnType<PluginPaseoApi["agents"]["ref"]>;

interface RegisteredRenderer {
  kind: string;
  version: number;
  schema: ZodType;
}

function unexpected(): never {
  throw new Error("unexpected client context call in test");
}

function isAssistantMessageTransformer(
  contribution: PluginTimelineTransformerContribution,
): contribution is PluginTimelineTransformerContribution<"assistant_message"> {
  return contribution.query.itemType === "assistant_message";
}

function createUnexpectedPluginPaseoApi(
  agentRef: PluginPaseoApi["agents"]["ref"] = unexpected,
): PluginPaseoApi {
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
    projects: { list: unexpected, ref: unexpected, subscribe: unexpected },
    agents: { list: unexpected, ref: agentRef, create: unexpected, subscribe: unexpected },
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

function createTestAgentHandle(send: AgentHandle["send"]): AgentHandle {
  return {
    id: "agent-99",
    address: { serverId: "srv-1", agentId: "agent-99" },
    workspaceId: null,
    cwd: null,
    status: null,
    capabilities: null,
    availableModes: null,
    pendingPermissions: null,
    activeTurn: null,
    lastUsage: null,
    lastError: null,
    features: null,
    options: null,
    controls: null,
    metadata: null,
    runtimeInfo: null,
    archivedAt: null,
    timeline: { append: unexpected, refetch: unexpected, subscribe: unexpected },
    backgroundWork: { stop: unexpected, list: unexpected, subscribe: unexpected },
    current: () => null,
    refresh: unexpected,
    reload: unexpected,
    send,
    respondToPermission: unexpected,
    setOptions: unexpected,
    setMetadata: unexpected,
    run: unexpected,
    waitForFinish: unexpected,
    commands: unexpected,
    archive: unexpected,
    detach: unexpected,
    subscribe: unexpected,
  };
}

function createTestAgentSnapshot(id: string): PluginAgentCommandContext["agent"] {
  return {
    ref: { kind: "agent", key: `srv-1:${id}`, hostId: "srv-1", id },
    hostId: "srv-1",
    workspace: { kind: "workspace", key: "srv-1:wks-1", hostId: "srv-1", id: "wks-1" },
    parentAgent: null,
    id,
    workspaceId: "wks-1",
    provider: "claude",
    status: "idle",
    backgroundWork: { count: 0 },
    background: false,
    createdAt: "2026-11-18T00:00:00Z",
    updatedAt: "2026-11-18T00:00:00Z",
    lastActivityAt: "2026-11-18T00:00:00Z",
    title: null,
    cwd: "/repo",
    model: null,
    currentModeId: null,
    thinkingOptionId: null,
    requiresAttention: false,
    attentionReason: null,
    parentAgentId: null,
    labels: {},
    metadata: {},
  };
}

function createTestWorkspaceSnapshot(): PluginAgentCommandContext["workspace"] {
  return {
    ref: { kind: "workspace", key: "srv-1:wks-1", hostId: "srv-1", id: "wks-1" },
    hostId: "srv-1",
    project: { kind: "project", key: "srv-1:proj-1", hostId: "srv-1", id: "proj-1" },
    pinnedAt: null,
    labels: [],
    background: false,
    branch: null,
    createdAt: null,
    lastPromptAt: null,
    parentAgent: null,
    parentWorkspace: null,
    indicator: "done",
    indicatorLabel: null,
    id: "wks-1",
    projectId: "proj-1",
    projectDisplayName: "repo",
    projectRootPath: "/repo",
    directory: "/repo",
    projectKind: "git",
    kind: "local_checkout",
    name: "repo",
    title: null,
    status: "done",
    statusEnteredAt: null,
    archivingAt: null,
    diffStat: null,
    metadata: {},
  };
}

function createClientHarness() {
  let transformer: PluginTimelineTransformerContribution<"assistant_message"> | undefined;
  let renderer: RegisteredRenderer | undefined;
  let settingsScreen: PluginSettingsScreenContribution<PluginText> | undefined;
  let slashCommand: PluginClientSlashCommandContribution<PluginText> | undefined;

  const i18n: PluginI18n = { locale: "en", t: unexpected };
  const paseo = createUnexpectedPluginPaseoApi();

  const client: PluginClientContext = {
    i18n,
    paseo,
    playAudio: unexpected,
    addTimelineTransformer(contribution) {
      const entry: PluginTimelineTransformerContribution = contribution;
      if (isAssistantMessageTransformer(entry)) {
        transformer = entry;
      }
      return () => {};
    },
    addTimelineRenderer(contribution) {
      renderer = {
        kind: contribution.kind,
        version: contribution.version,
        schema: contribution.schema,
      };
      return () => {};
    },
    addSettingsScreen(contribution) {
      settingsScreen = contribution;
      return () => {};
    },
    addSlashCommand(contribution) {
      slashCommand = contribution;
      return () => {};
    },
    addSurface: unexpected,
    addScreen: unexpected,
    addSidebarItem: unexpected,
    addSidebarHeaderItem: unexpected,
    addSidebarFooterItem: unexpected,
    addSidebarView: unexpected,
    addWorkspaceRowBadgeItem: unexpected,
    addTheme: unexpected,
    addWorkspacePanel: unexpected,
    addAgentPanel: unexpected,
    addFilePanel: unexpected,
    addComposerItem: unexpected,
    addNewWorkspaceItem: unexpected,
    addAttachmentSource: unexpected,
    addHeaderButton: unexpected,
    addComposerPill: unexpected,
    addCommandCenterItem: unexpected,
    onNotificationOpen: unexpected,
    openPanel: unexpected,
    openScreen: unexpected,
    openSurface: unexpected,
    openSettings: unexpected,
    composers: unexpected,
    rpc: unexpected,
    subscribe: unexpected,
  };

  const cleanup = contribute(client);
  return {
    cleanup,
    get transformer() {
      return transformer;
    },
    get renderer() {
      return renderer;
    },
    get settingsScreen() {
      return settingsScreen;
    },
    get slashCommand() {
      return slashCommand;
    },
  };
}

describe("index.client contribute", () => {
  test("registers transformer, v2 renderer, settings screen, and /emphasis slash command", async () => {
    const harness = createClientHarness();

    expect(harness.transformer?.id).toBe("emphasis");
    expect(harness.renderer?.kind).toBe(EMPHASIS_KIND);
    expect(harness.renderer?.version).toBe(EMPHASIS_VERSION);
    expect(harness.renderer?.version).toBe(2);
    expect(harness.settingsScreen?.id).toBe("preferences");
    expect(harness.slashCommand?.name).toBe("emphasis");
    expect(harness.slashCommand?.context).toBe("agent");

    if (harness.slashCommand?.context === "agent") {
      const send = vi.fn(async () => {});
      const handle = createTestAgentHandle(send);
      const paseo = createUnexpectedPluginPaseoApi(() => handle);
      const agent = createTestAgentSnapshot("agent-99");
      const workspace = createTestWorkspaceSnapshot();

      const commandContext: PluginAgentCommandContext & { args: string } = {
        context: "agent",
        agent,
        workspace,
        paseo,
        rpc: unexpected,
        openScreen: unexpected,
        composers: unexpected,
        openSurface: unexpected,
        openSettings: unexpected,
        openPanel: unexpected,
        args: "focus on verification",
      };
      await harness.slashCommand.onSubmit(commandContext);
      expect(send).toHaveBeenCalledWith(`${buildFullInstructions()}\n\nfocus on verification`);
    }

    harness.cleanup();
  });

  test("yields to top-level ui and app fences while decorating nested or prose mentions", () => {
    const harness = createClientHarness();
    const transform = harness.transformer?.transform;
    expect(transform).toBeDefined();
    if (!transform || !harness.renderer) {
      return;
    }

    const uiReply = "[[Done]] built UI.\n\n```ui\nMetric(label='OK', value=1)\n```";
    const appReply = "[[Done]] built app.\n\n```app\n<html></html>\n```";
    const streamingUiReply = "[[In progress]] building\n\n~~~ui\nCard()";
    const nestedUiExample = "[[Done]] documented.\n\n````md\n```ui\nMetric()\n```\n````";
    const inlineTicks = "[[Done]] see ```ui``` inline example.";

    expect(
      transform({ item: { type: "assistant_message", text: uiReply }, phase: "complete" }),
    ).toBeUndefined();
    expect(
      transform({ item: { type: "assistant_message", text: appReply }, phase: "complete" }),
    ).toBeUndefined();
    expect(
      transform({
        item: { type: "assistant_message", text: streamingUiReply },
        phase: "streaming",
      }),
    ).toBeUndefined();

    const nestedResult = transform({
      item: { type: "assistant_message", text: nestedUiExample },
      phase: "complete",
    });
    expect(nestedResult?.items).toHaveLength(1);
    const transformed = nestedResult?.items[0];
    expect(transformed?.kind).toBe(EMPHASIS_KIND);
    expect(transformed?.version).toBe(2);
    expect(transformed?.data).not.toHaveProperty("text");
    expect(harness.renderer.schema.safeParse(transformed?.data).success).toBe(true);

    const inlineResult = transform({
      item: { type: "assistant_message", text: inlineTicks },
      phase: "complete",
    });
    expect(inlineResult?.items).toHaveLength(1);
  });
});
