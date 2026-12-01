import { useSettings } from "@getpaseo/plugin/client";
import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsSection, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import { emphasisSettings } from "../shared/settings";

export function EmphasisSettingsScreen({ theme, layout }: PluginSurfaceProps) {
  const settings = useSettings(emphasisSettings);
  const padding = layout.compact ? 12 : 16;
  const gap = layout.compact ? 12 : 16;
  const textSize = layout.compact ? 12.5 : 13;

  if (settings.status === "loading") {
    return (
      <View style={{ padding }}>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: textSize }}>
          Loading settings…
        </Text>
      </View>
    );
  }

  if (settings.status !== "ready") {
    return (
      <View style={{ padding }}>
        <Text style={{ color: theme.colors.statusDanger, fontSize: textSize }}>
          {settings.error}
        </Text>
      </View>
    );
  }

  const { values, revision, saving, saveError } = settings;

  return (
    <View style={{ gap }}>
      <SettingsSection title="Agent guidance">
        <SettingsCard>
          <SettingsSwitch
            label="Teach agents the reply format"
            hint="Appends reply-format guidance when interactive agents open or resume without changing saved agent config. Takes effect on the next open or resume. For ACP providers or an active turn, run /emphasis in the composer."
            value={values.autoInstructions}
            disabled={saving}
            error={saveError}
            onValueChange={(autoInstructions) => {
              if (saving) {
                return;
              }
              void settings
                .save({ ...values, autoInstructions }, revision)
                .catch((error: unknown) => {
                  // oxlint-disable-next-line no-console -- log unexpected host IPC save rejections
                  console.error("emphasis settings save failed", error);
                });
            }}
          />
        </SettingsCard>
      </SettingsSection>
    </View>
  );
}
