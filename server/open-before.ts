import type {
  PluginHookResult,
  PluginSessionOpenRequest,
  PluginSettingsState,
} from "@getpaseo/plugin/server";
import { buildFullInstructions, EMPHASIS_MARKER } from "../shared/instructions";
import type { emphasisSettings } from "../shared/settings";

/**
 * Appends reply-format guidance on interactive, non-background session opens
 * without persisting it into saved agent config.
 */
export function applyEmphasisInstructions(
  request: PluginSessionOpenRequest,
  settings: PluginSettingsState<typeof emphasisSettings.schema>,
): PluginHookResult<"agent.open.before"> {
  if (request.purpose !== "interactive" || request.background) {
    return undefined;
  }
  if (settings.status !== "ready" || !settings.values.autoInstructions) {
    return undefined;
  }
  const existing = request.appendSystemPrompt ?? [];
  if (existing.some((entry) => entry.includes(EMPHASIS_MARKER))) {
    return undefined;
  }
  return {
    ...request,
    appendSystemPrompt: [...existing, buildFullInstructions()],
  };
}
