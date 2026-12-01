import type { PluginServerContext } from "@getpaseo/plugin/server";
import { buildFullInstructions, EMPHASIS_MARKER } from "./shared/instructions";
import { emphasisSettings } from "./shared/settings";

export default function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(emphasisSettings);

  // Append guidance on each interactive session open so it is never persisted into saved
  // agent config; toggling the setting or updating the plugin applies on the next open/resume.
  server.addHook("agent.open.before", async ({ request }) => {
    if (request.purpose !== "interactive" || request.background) {
      return;
    }
    const state = await settings.read();
    if (state.status !== "ready" || !state.values.autoInstructions) {
      return;
    }
    const existing = request.appendSystemPrompt ?? [];
    if (existing.some((entry) => entry.includes(EMPHASIS_MARKER))) {
      return;
    }
    return {
      ...request,
      appendSystemPrompt: [...existing, buildFullInstructions()],
    };
  });

  return () => {};
}
