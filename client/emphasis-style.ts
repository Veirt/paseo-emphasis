import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import type { TextStyle, ViewStyle } from "react-native";
import type { EmphasisTone, GaugeData, PillData } from "../shared/emphasis";
import { EVIDENCE_WORDS } from "../shared/vocabulary";

type ThemeColors = PluginTimelineItemProps["theme"]["colors"];
type Platform = PluginTimelineItemProps["layout"]["platform"];

/** The marker gutter for lists, matching Paseo's `styles.list.marginLeft`. */
export const LIST_GUTTER = 20;

interface ToneVisual {
  background: string;
  border: string;
  foreground: string;
}

/** Converts a CSS hex or rgb color into an alpha-blended color string. */
export function tinted(color: string, alpha255: number): string {
  const clamped = Math.max(0, Math.min(255, Math.round(alpha255)));
  const alphaHex = clamped.toString(16).padStart(2, "0");
  if (/^#[0-9a-fA-F]{6}$/.test(color) || /^#[0-9a-fA-F]{8}$/.test(color)) {
    return `${color.slice(0, 7)}${alphaHex}`;
  }
  if (/^#[0-9a-fA-F]{3}$/.test(color) || /^#[0-9a-fA-F]{4}$/.test(color)) {
    const r = color[1] ?? "0";
    const g = color[2] ?? "0";
    const b = color[3] ?? "0";
    return `#${r}${r}${g}${g}${b}${b}${alphaHex}`;
  }
  const rgb = color.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (rgb) {
    const alpha = Math.round((clamped / 255) * 1000) / 1000;
    return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${alpha})`;
  }
  return color;
}

/**
 * Urgency-calibrated tone colors inspired by Paseo's native `StatusBadge`.
 * `chipVisual` decides whether a tone renders as a filled pill or a quiet inline mark.
 */
export function toneVisual(tone: EmphasisTone, colors: ThemeColors): ToneVisual {
  const {
    statusSuccess,
    statusWarning,
    statusDanger,
    accent,
    accentForeground,
    foreground,
    foregroundMuted,
    surface2,
    border,
  } = colors;
  switch (tone) {
    case "danger":
      return { background: statusDanger, border: statusDanger, foreground: accentForeground };
    case "error":
      return {
        background: tinted(statusDanger, 0x28),
        border: tinted(statusDanger, 0x58),
        foreground: statusDanger,
      };
    case "warning":
      return {
        background: tinted(statusWarning, 0x24),
        border: "transparent",
        foreground: statusWarning,
      };
    case "success":
      return {
        background: tinted(statusSuccess, 0x20),
        border: "transparent",
        foreground: statusSuccess,
      };
    case "action":
      return {
        background: tinted(accent, 0x1e),
        border: "transparent",
        foreground: accent,
      };
    case "mode":
      return {
        background: surface2,
        border: tinted(accent, 0x44),
        foreground: accent,
      };
    case "owner":
      return {
        background: surface2,
        border,
        foreground,
      };
    case "neutral":
      return {
        background: surface2,
        border,
        foreground: foregroundMuted,
      };
  }
}

export type ChipRole = "alert" | "state" | "evidence" | "action" | "taxonomy";

const EVIDENCE_LABELS = new Set(EVIDENCE_WORDS.map((word) => word.toLowerCase()));

function leadingWord(label: string): string {
  return label.trim().toLowerCase().split(/[\s:]/)[0] ?? "";
}

/** Maps a resolved pill to its visual role so only alerts keep filled badge chrome. */
export function chipRole(chip: PillData): ChipRole {
  if (chip.tone === "action") {
    return "action";
  }
  if (chip.tone === "danger" || chip.tone === "error" || chip.tone === "warning") {
    return "alert";
  }
  if (EVIDENCE_LABELS.has(leadingWord(chip.label))) {
    return "evidence";
  }
  if (chip.tone === "success") {
    return "state";
  }
  return "taxonomy";
}

export interface ChipVisual {
  background: string;
  border: string;
  iconColor: string;
  textColor: string;
  textWeight: "500" | "600";
}

/** Resolves container, icon, and label colors for a chip from its presentation role. */
export function chipVisual(chip: PillData, colors: ThemeColors): ChipVisual {
  switch (chipRole(chip)) {
    case "alert": {
      const visual = toneVisual(chip.tone, colors);
      return {
        background: visual.background,
        border: visual.border,
        iconColor: visual.foreground,
        textColor: visual.foreground,
        textWeight: "600",
      };
    }
    case "state":
      return {
        background: "transparent",
        border: "transparent",
        iconColor: colors.statusSuccess,
        textColor: colors.foreground,
        textWeight: "500",
      };
    case "evidence":
      return {
        background: "transparent",
        border: "transparent",
        iconColor: colors.foregroundMuted,
        textColor: colors.foregroundMuted,
        textWeight: "500",
      };
    case "action":
      return {
        background: "transparent",
        border: "transparent",
        iconColor: colors.foreground,
        textColor: colors.foreground,
        textWeight: "600",
      };
    case "taxonomy": {
      const visual = toneVisual(chip.tone, colors);
      return {
        background: visual.background,
        border: visual.border,
        iconColor: visual.foreground,
        textColor: visual.foreground,
        textWeight: "500",
      };
    }
  }
}

export function ratioToneOf(tone: EmphasisTone, filled: number, total: number): EmphasisTone {
  if (total <= 0 || filled >= total) {
    return tone === "success" ? "success" : tone;
  }
  if (filled <= 0) {
    return tone === "success" ? "error" : "neutral";
  }
  return tone === "success" ? "warning" : tone;
}

export function gaugeTone(gauge: GaugeData): EmphasisTone {
  return ratioToneOf("success", gauge.filled, gauge.total);
}

/** A count of zero is a fact, not an alarm: "Failed 0" reads quiet. */
export const ZERO_COUNT = /(?:^|\s)0$/;

export function parseRatio(label: string): { n: number; d: number } | undefined {
  const match = label.trim().match(/(\d{1,4})\s*\/\s*(\d{1,4})$/);
  if (!match) {
    return undefined;
  }
  const n = Number(match[1]);
  const d = Number(match[2]);
  if (d <= 0 || n > d) {
    return undefined;
  }
  return { n, d };
}

export function markIcon(pass: boolean): string {
  return pass ? "Check" : "X";
}

function monospaceFamily(platform: Platform): string {
  return platform === "ios" ? "Menlo" : "monospace";
}

/** Matches Paseo's markdown heading scale relative to its 16/17px content size. */
export function headingSize(level: number, compact: boolean): number {
  const regular = [27, 24, 20, 19, 17, 17];
  const small = [26, 22, 19, 18, 16, 16];
  return (compact ? small : regular)[level - 1] ?? 17;
}

interface EmphasisStyles {
  message: ViewStyle;
  blockStack: ViewStyle;
  chipStrip: ViewStyle;
  chipInlineRow: ViewStyle;
  pill: ViewStyle;
  pillText: TextStyle;
  mark: ViewStyle;
  markText: TextStyle;
  tag: ViewStyle;
  tagText: TextStyle;
  headingRow: ViewStyle;
  headingSpacing: ViewStyle;
  headingText: TextStyle;
  list: ViewStyle;
  listRich: ViewStyle;
  listRow: ViewStyle;
  listGutter: ViewStyle;
  listContent: ViewStyle;
  subList: ViewStyle;
  bulletDot: ViewStyle;
  gutterNumber: TextStyle;
  stepperRow: ViewStyle;
  gaugeRow: ViewStyle;
  codePanel: ViewStyle;
  codeLine: TextStyle;
  treeRail: TextStyle;
  inlineText: TextStyle;
  tableHeaderText: TextStyle;
}

export interface RenderKit {
  styles: EmphasisStyles;
  colors: ThemeColors;
  compact: boolean;
  iconSize: number;
}

export function buildStyles(
  theme: ThemeColors,
  compact: boolean,
  platform: Platform,
  hairlineWidth: number,
): EmphasisStyles {
  const chipFontSize = compact ? 12.5 : 13.5;
  return {
    message: {
      gap: compact ? 8 : 10,
      paddingVertical: compact ? 6 : 8,
    },
    blockStack: {
      gap: compact ? 4 : 6,
    },
    chipStrip: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: compact ? 5 : 6,
    },
    chipInlineRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: compact ? 6 : 8,
    },
    pill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      borderRadius: 999,
      borderWidth: hairlineWidth,
      paddingHorizontal: compact ? 7 : 8,
      paddingVertical: compact ? 1.5 : 2.5,
    },
    pillText: {
      fontSize: chipFontSize,
      fontWeight: "500",
      fontVariant: ["tabular-nums"],
    },
    mark: {
      flexDirection: "row",
      alignItems: "center",
      gap: compact ? 3 : 4,
    },
    markText: {
      fontSize: chipFontSize,
      fontWeight: "500",
      fontVariant: ["tabular-nums"],
    },
    tag: {
      borderRadius: 6,
      borderWidth: hairlineWidth,
      borderColor: theme.border,
      backgroundColor: theme.surface2,
      paddingHorizontal: compact ? 6 : 7,
      paddingVertical: compact ? 1.5 : 2,
    },
    tagText: {
      fontSize: compact ? 11.5 : 12,
      fontWeight: "600",
      color: theme.foregroundMuted,
      letterSpacing: 0.25,
    },
    headingRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: compact ? 6 : 8,
    },
    headingSpacing: {
      marginTop: compact ? 4 : 6,
    },
    headingText: {
      flex: 1,
      fontWeight: "700",
      color: theme.foreground,
    },
    list: {
      gap: compact ? 5 : 6,
    },
    listRich: {
      gap: compact ? 10 : 12,
    },
    listRow: {
      flexDirection: "row",
      alignItems: "flex-start",
    },
    listGutter: {
      width: LIST_GUTTER,
      alignItems: "flex-start",
    },
    listContent: {
      flex: 1,
      minWidth: 0,
      gap: compact ? 4 : 5,
    },
    subList: {
      marginTop: compact ? 4 : 5,
      paddingLeft: compact ? 12 : 16,
      gap: compact ? 4 : 5,
    },
    bulletDot: {
      width: 5,
      height: 5,
      borderRadius: 2.5,
      backgroundColor: theme.foregroundMuted,
      marginLeft: 6,
      marginTop: compact ? 9 : 10,
    },
    gutterNumber: {
      width: LIST_GUTTER,
      paddingRight: 5,
      fontSize: compact ? 14 : 15,
      lineHeight: compact ? 20 : 22,
      color: theme.foregroundMuted,
      fontVariant: ["tabular-nums"],
      textAlign: "right",
    },
    stepperRow: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: compact ? 5 : 6,
    },
    gaugeRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    codePanel: {
      backgroundColor: theme.surface2,
      borderColor: theme.border,
      borderWidth: hairlineWidth,
      borderRadius: 8,
      padding: compact ? 10 : 12,
      gap: 2,
    },
    codeLine: {
      fontSize: compact ? 12 : 13,
      lineHeight: compact ? 17 : 19,
      fontFamily: monospaceFamily(platform),
      color: theme.foreground,
    },
    treeRail: {
      color: theme.foregroundMuted,
    },
    inlineText: {
      fontSize: compact ? 16 : 17,
      lineHeight: compact ? 22 : 24,
    },
    tableHeaderText: {
      fontWeight: "600",
    },
  };
}
