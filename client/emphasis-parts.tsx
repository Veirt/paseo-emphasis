import { Icon, Markdown, StreamedText } from "@getpaseo/plugin/client/ui";
import { memo } from "react";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import type { TextStyle } from "react-native";
import type { EmphasisData, GaugeData, PillData, TagData } from "../shared/emphasis";
import {
  ZERO_COUNT,
  chipRole,
  chipVisual,
  markIcon,
  parseRatio,
  ratioToneOf,
  tinted,
} from "./emphasis-style";
import type { RenderKit } from "./emphasis-style";

/** Renders an icon hidden from assistive technology beside an already-labeled text label. */
export function DecorativeIcon({
  name,
  size,
  color,
}: {
  name: string;
  size: number;
  color: string;
}): ReactNode {
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Icon name={name} size={size} color={color} />
    </View>
  );
}

/**
 * Discrete segments for small totals, continuous fill beyond them.
 */
export function MiniBar({
  gauge,
  width,
  height,
  color,
  track,
  maxSegments,
}: {
  gauge: GaugeData;
  width: number;
  height: number;
  color: string;
  track: string;
  maxSegments: number;
}) {
  const total = Math.max(gauge.total, 0);
  const label = `${gauge.filled} of ${gauge.total}`;
  if (total > 0 && total <= maxSegments) {
    const segment = (width - (total - 1) * 1.5) / total;
    return (
      <View
        accessible
        accessibilityLabel={label}
        style={{ flexDirection: "row", alignItems: "center", gap: 1.5 }}
      >
        {Array.from({ length: total }, (_, index) => (
          <View
            key={index}
            style={{
              width: segment,
              height,
              borderRadius: 1,
              backgroundColor: index < gauge.filled ? color : track,
            }}
          />
        ))}
      </View>
    );
  }
  const ratio = total > 0 ? Math.min(1, gauge.filled / total) : 0;
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{
        width,
        height,
        borderRadius: height / 2,
        backgroundColor: track,
        overflow: "hidden",
      }}
    >
      <View
        style={{ width: `${Math.round(ratio * 100)}%`, height: "100%", backgroundColor: color }}
      />
    </View>
  );
}

/** A status pill, quiet mark, or action lead-in rendered as a native chip or text lead. */
export function renderChip(chip: PillData, kit: RenderKit, key: number): ReactNode {
  const zero = ZERO_COUNT.test(chip.label.trim());
  const ratio = parseRatio(chip.label);
  const tone = ratio ? ratioToneOf(chip.tone, ratio.n, ratio.d) : zero ? "neutral" : chip.tone;
  const resolved: PillData = { ...chip, tone };
  const role = chipRole(resolved);
  const visual = chipVisual(resolved, kit.colors);
  const isMark = role === "state" || role === "evidence" || role === "action";
  const label = role === "action" && !chip.label.endsWith(":") ? `${chip.label}:` : chip.label;
  const container = isMark
    ? kit.styles.mark
    : [kit.styles.pill, { backgroundColor: visual.background, borderColor: visual.border }];

  return (
    <View key={key} style={container}>
      {chip.icon ? (
        <DecorativeIcon name={chip.icon} size={kit.iconSize} color={visual.iconColor} />
      ) : null}
      <Text
        selectable
        accessibilityLabel={label}
        style={[
          isMark ? kit.styles.markText : kit.styles.pillText,
          { color: visual.textColor, fontWeight: visual.textWeight },
        ]}
      >
        {label}
      </Text>
      {ratio ? (
        <MiniBar
          gauge={{ filled: ratio.n, total: ratio.d }}
          width={32}
          height={4}
          color={visual.iconColor}
          track={tinted(visual.iconColor, 0x30)}
          maxSegments={10}
        />
      ) : null}
    </View>
  );
}

/** A quiet secondary tag beside a chip (e.g. `BLOCKER`, `SHOULD-FIX`, `FINE`). */
export function renderTag(tag: TagData, kit: RenderKit, key: string): ReactNode {
  return (
    <View key={key} style={kit.styles.tag}>
      <Text selectable style={kit.styles.tagText}>
        {tag.label}
      </Text>
    </View>
  );
}

/** Full-fidelity Paseo Markdown prose block, memoized on string identity across stream ticks. */
export const MarkdownBlock = memo(function MarkdownBlock({ text }: { text: string }) {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return <Markdown>{trimmed}</Markdown>;
});

/** Full-fidelity Paseo Markdown prose block helper for nested block bodies. */
export function renderMarkdownBody(text: string): ReactNode {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return <MarkdownBlock text={trimmed} />;
}

/** Single-line plain prose matching Paseo's UI font and line height without wrapping lag. */
export function renderShortInlineText(
  text: string,
  kit: RenderKit,
  phase: EmphasisData["phase"] = "complete",
  style?: TextStyle,
): ReactNode {
  return (
    <StreamedText text={text} phase={phase} selectable style={[kit.styles.inlineText, style]} />
  );
}

/** A list marker or status mark rendered in the 20px list gutter. */
export function renderListMarker(
  ordered: boolean,
  markerLabel: string | undefined,
  leadMark: boolean | undefined,
  kit: RenderKit,
): ReactNode {
  if (leadMark !== undefined) {
    return (
      <View
        accessible
        accessibilityLabel={leadMark ? "Passed" : "Failed"}
        style={{ marginTop: kit.compact ? 4 : 5 }}
      >
        <Icon
          name={markIcon(leadMark)}
          size={kit.iconSize + 1}
          color={leadMark ? kit.colors.statusSuccess : kit.colors.statusDanger}
        />
      </View>
    );
  }
  if (ordered && markerLabel !== undefined) {
    return (
      <Text selectable numberOfLines={1} ellipsizeMode="clip" style={kit.styles.gutterNumber}>
        {markerLabel}
      </Text>
    );
  }
  return <View style={kit.styles.bulletDot} />;
}
