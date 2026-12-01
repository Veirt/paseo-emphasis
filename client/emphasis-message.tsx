import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { EmphasisBlock, EmphasisData } from "../shared/emphasis";
import { MarkdownBlock } from "./emphasis-parts";
import {
  ChipsBlock,
  GaugeBlockView,
  HeadingBlock,
  ListBlock,
  StepperBlock,
  TreeBlock,
} from "./emphasis-rows";
import { buildStyles } from "./emphasis-style";
import type { RenderKit } from "./emphasis-style";
import { EmphasisTable } from "./emphasis-table";

function renderBlock(
  block: EmphasisBlock,
  kit: RenderKit,
  index: number,
  phase: EmphasisData["phase"],
): ReactNode {
  const key = String(index);
  switch (block.type) {
    case "markdown":
      return <MarkdownBlock key={key} text={block.text} />;
    case "heading":
      return <HeadingBlock key={key} block={block} kit={kit} isFirst={index === 0} />;
    case "chips":
      return <ChipsBlock key={key} block={block} kit={kit} phase={phase} />;
    case "list":
      return <ListBlock key={key} block={block} kit={kit} phase={phase} />;
    case "stepper":
      return <StepperBlock key={key} steps={block.steps} kit={kit} />;
    case "gauge":
      return <GaugeBlockView key={key} block={block} kit={kit} phase={phase} />;
    case "tree":
      return <TreeBlock key={key} lines={block.lines} kit={kit} />;
    case "table":
      return <EmphasisTable key={key} table={block.table} kit={kit} phase={phase} />;
  }
}

/**
 * Draws an assistant message that carries emphasis markup. Prose, links, code spans,
 * blockquotes, and plain lists/tables delegate to Paseo `<Markdown>`; status pills,
 * action badges, steppers, gauges, trees, and decorated tables render natively.
 */
export function EmphasisMessage({ item, theme, layout }: PluginTimelineItemProps<EmphasisData>) {
  // The Paseo host (`PluginTimelineItemView`) validates `item.data` with `emphasisDataSchema` before render.
  const data = item.data;

  const {
    surface0,
    surface1,
    surface2,
    border,
    foreground,
    foregroundMuted,
    accent,
    accentForeground,
    statusSuccess,
    statusWarning,
    statusDanger,
  } = theme.colors;
  const kit = useMemo<RenderKit>(() => {
    const colors = {
      surface0,
      surface1,
      surface2,
      border,
      foreground,
      foregroundMuted,
      accent,
      accentForeground,
      statusSuccess,
      statusWarning,
      statusDanger,
    };
    return {
      styles: buildStyles(colors, layout.compact, layout.platform, StyleSheet.hairlineWidth),
      colors,
      compact: layout.compact,
      iconSize: layout.compact ? 12 : 13,
    };
  }, [
    surface0,
    surface1,
    surface2,
    border,
    foreground,
    foregroundMuted,
    accent,
    accentForeground,
    statusSuccess,
    statusWarning,
    statusDanger,
    layout.compact,
    layout.platform,
  ]);

  return (
    // Required by Paseo's web drag-selection copy ([data-testid="assistant-message"]).
    <View testID="assistant-message" style={kit.styles.message}>
      {data.blocks.map((block, index) => {
        const blockPhase: EmphasisData["phase"] =
          index === data.blocks.length - 1 && data.phase === "streaming" ? "streaming" : "complete";
        return renderBlock(block, kit, index, blockPhase);
      })}
    </View>
  );
}
