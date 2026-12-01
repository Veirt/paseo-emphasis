import type {
  PluginAgentCommandContext,
  PluginClientContext,
  PluginClientSlashCommandContribution,
  PluginI18n,
  PluginPaseoApi,
  PluginSettingsScreenContribution,
  PluginText,
  PluginTimelineRendererContribution,
  PluginTimelineTransformerContribution,
} from "@getpaseo/plugin/client";
import { describe, expect, test, vi } from "vitest";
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

function unexpected(): never {
  throw new Error("unexpected client context call in test");
}

function createClientHarness() {
  let transformer: PluginTimelineTransformerContribution<"assistant_message"> | undefined;
  let renderer: PluginTimelineRendererContribution | undefined;
  let settingsScreen: PluginSettingsScreenContribution<PluginText> | undefined;
  let slashCommand: PluginClientSlashCommandContribution<PluginText> | undefined;

  const i18n: PluginI18n = { locale: "en", t: unexpected };
  // SAFETY: test double does not invoke client.paseo directly during contribute().
  const paseo = {} as PluginPaseoApi;

  const client: PluginClientContext = {
    i18n,
    paseo,
    playAudio: unexpected,
    addTimelineTransformer(contribution) {
      if (contribution.query.itemType === "assistant_message") {
        // SAFETY: guarded by itemType === "assistant_message".
        transformer = contribution as PluginTimelineTransformerContribution<"assistant_message">;
      }
      return () => {};
    },
    addTimelineRenderer(contribution) {
      // SAFETY: test inspects renderer metadata directly.
      renderer = contribution as PluginTimelineRendererContribution;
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
      type AgentHandle = ReturnType<PluginPaseoApi["agents"]["ref"]>;
      // SAFETY: slash command handler under test only calls send() on the agent handle.
      const handle = { ...({} as AgentHandle), send };
      // SAFETY: slash command handler under test only calls paseo.agents.ref().
      const basePaseo = {} as PluginPaseoApi;
      const paseo: PluginPaseoApi = {
        ...basePaseo,
        agents: {
          ...basePaseo.agents,
          ref: () => handle,
        },
      };
      // SAFETY: slash command handler under test only reads agent.id.
      const agent = { id: "agent-99" } as PluginAgentCommandContext["agent"];
      // SAFETY: slash command handler under test does not access workspace.
      const workspace = {} as PluginAgentCommandContext["workspace"];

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
    if (!transform || !harness.renderer) return;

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
