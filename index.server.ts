import type { PluginServerContext } from "@getpaseo/plugin/server";
import { applyEmphasisInstructions } from "./server/open-before";
import { emphasisSettings } from "./shared/settings";

export default function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(emphasisSettings);

  server.addHook("agent.open.before", async ({ request }) =>
    applyEmphasisInstructions(request, await settings.read()),
  );

  return () => {};
}
