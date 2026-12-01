import { Fragment, memo } from "react";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import type { EmphasisBlock, EmphasisData, ListSubItem, StepData } from "../shared/emphasis";
import {
  sameChips,
  sameGaugeBlock,
  sameHeading,
  sameList,
  sameSteps,
  sameStrings,
} from "./block-equal";
import {
  DecorativeIcon,
  MiniBar,
  renderChip,
  renderListMarker,
  renderMarkdownBody,
  renderShortInlineText,
  renderTag,
} from "./emphasis-parts";
import { gaugeTone, headingSize, markIcon, tinted, toneVisual } from "./emphasis-style";
import type { RenderKit } from "./emphasis-style";
import { isPlainProse, splitTreeLine } from "./parse-tokens";

type HeadingBlock = Extract<EmphasisBlock, { type: "heading" }>;
type ChipsBlock = Extract<EmphasisBlock, { type: "chips" }>;
type ListBlock = Extract<EmphasisBlock, { type: "list" }>;
type GaugeBlock = Extract<EmphasisBlock, { type: "gauge" }>;

/** A section heading with its icon flush at the left margin (never indented past body text). */
export const HeadingBlock = memo(
  function HeadingBlock({
    block,
    kit,
    isFirst,
  }: {
    block: HeadingBlock;
    kit: RenderKit;
    isFirst: boolean;
  }): ReactNode {
    const size = headingSize(block.level, kit.compact);
    return (
      <View style={[kit.styles.headingRow, isFirst ? undefined : kit.styles.headingSpacing]}>
        <DecorativeIcon
          name={block.icon}
          size={Math.min(Math.max(size - 4, 14), 19)}
          color={kit.colors.foregroundMuted}
        />
        <Text
          selectable
          accessibilityRole="header"
          style={[kit.styles.headingText, { fontSize: size, lineHeight: Math.round(size * 1.3) }]}
        >
          {block.title}
        </Text>
      </View>
    );
  },
  (prev, next) =>
    prev.kit === next.kit && prev.isFirst === next.isFirst && sameHeading(prev.block, next.block),
);

/** A pill strip / scoreboard, optionally paired with short inline text or full-width `<Markdown>`. */
export const ChipsBlock = memo(
  function ChipsBlock({
    block,
    kit,
    phase,
  }: {
    block: ChipsBlock;
    kit: RenderKit;
    phase: EmphasisData["phase"];
  }): ReactNode {
    if (block.inline && block.body !== undefined) {
      return (
        <View style={kit.styles.chipInlineRow}>
          {block.chips.map((chip, index) => renderChip(chip, kit, index))}
          {renderShortInlineText(block.body, kit, phase)}
        </View>
      );
    }

    return (
      <View style={kit.styles.blockStack}>
        <View style={kit.styles.chipStrip}>
          {block.tag ? renderTag(block.tag, kit, "tag") : null}
          {block.chips.map((chip, index) => renderChip(chip, kit, index))}
        </View>
        {block.body !== undefined ? renderMarkdownBody(block.body) : null}
      </View>
    );
  },
  (prev, next) =>
    prev.kit === next.kit && prev.phase === next.phase && sameChips(prev.block, next.block),
);

function isShortStatusListItem(item: ListSubItem, compact: boolean): boolean {
  if (item.tag !== undefined || item.chips.length !== 1) {
    return false;
  }
  if (item.body.length > (compact ? 26 : 42)) {
    return false;
  }
  return isPlainProse(item.body);
}

function renderListItemRow({
  item,
  ordered,
  omitMarkers,
  allShortSingleChip,
  kit,
  phase,
  key,
  children,
}: {
  item: ListSubItem;
  ordered: boolean;
  omitMarkers: boolean;
  allShortSingleChip: boolean;
  kit: RenderKit;
  phase: EmphasisData["phase"];
  key: number;
  children?: ReactNode;
}): ReactNode {
  const hasHeader = item.chips.length > 0 || item.tag !== undefined;
  return (
    <View key={key} style={kit.styles.listRow}>
      {omitMarkers ? null : (
        <View style={kit.styles.listGutter}>
          {renderListMarker(ordered, item.markerLabel, item.leadMark, kit)}
        </View>
      )}
      <View style={kit.styles.listContent}>
        {allShortSingleChip ? (
          <View style={kit.styles.chipInlineRow}>
            {item.chips.map((chip, chipIndex) => renderChip(chip, kit, chipIndex))}
            {renderShortInlineText(item.body, kit, phase)}
          </View>
        ) : (
          <>
            {hasHeader ? (
              <View style={kit.styles.chipStrip}>
                {item.tag ? renderTag(item.tag, kit, "tag") : null}
                {item.chips.map((chip, chipIndex) => renderChip(chip, kit, chipIndex))}
              </View>
            ) : null}
            {renderMarkdownBody(item.body)}
          </>
        )}
        {children}
      </View>
    </View>
  );
}

/**
 * Renders a list containing pill/action items with uniform marker alignment and
 * full-width `<Markdown>` inside each item, eliminating column crushing and bullet zig-zag.
 */
export const ListBlock = memo(
  function ListBlock({
    block,
    kit,
    phase,
  }: {
    block: ListBlock;
    kit: RenderKit;
    phase: EmphasisData["phase"];
  }): ReactNode {
    const allShortSingleChip =
      block.omitMarkers && block.items.every((item) => isShortStatusListItem(item, kit.compact));
    const hasNestedOrMultiLine = block.items.some(
      (item) => item.subItems !== undefined || item.body.includes("\n"),
    );

    return (
      <View style={hasNestedOrMultiLine ? kit.styles.listRich : kit.styles.list}>
        {block.items.map((item, index) => {
          const itemPhase: EmphasisData["phase"] =
            index === block.items.length - 1 ? phase : "complete";
          const subItems = item.subItems;
          const subOrdered = item.subOrdered ?? false;
          const subOmitMarkers = item.subOmitMarkers ?? false;
          const allSubShortSingleChip =
            subOmitMarkers &&
            subItems !== undefined &&
            subItems.every((sub) => isShortStatusListItem(sub, kit.compact));
          const subList =
            subItems !== undefined && subItems.length > 0 ? (
              <View style={kit.styles.subList}>
                {subItems.map((sub, subIndex) =>
                  renderListItemRow({
                    item: sub,
                    ordered: subOrdered,
                    omitMarkers: subOmitMarkers,
                    allShortSingleChip: allSubShortSingleChip,
                    kit,
                    phase: subIndex === subItems.length - 1 ? itemPhase : "complete",
                    key: subIndex,
                  }),
                )}
              </View>
            ) : undefined;

          return renderListItemRow({
            item,
            ordered: block.ordered,
            omitMarkers: block.omitMarkers,
            allShortSingleChip,
            kit,
            phase: subList === undefined ? itemPhase : "complete",
            key: index,
            children: subList,
          });
        })}
      </View>
    );
  },
  (prev, next) =>
    prev.kit === next.kit && prev.phase === next.phase && sameList(prev.block, next.block),
);

/** Chips joined by same-scale chevrons, replacing `→` glyphs between pipeline steps. */
export function renderStepperRow(
  steps: ReadonlyArray<StepData>,
  kit: RenderKit,
  key?: string,
): ReactNode {
  const { styles, colors, iconSize } = kit;
  return (
    <View key={key} style={styles.stepperRow}>
      {steps.map((step, index) => {
        const chip = renderChip(
          {
            label: step.label,
            tone: step.pass !== undefined ? (step.pass ? "success" : "error") : step.tone,
            icon: step.pass !== undefined ? markIcon(step.pass) : step.icon,
          },
          kit,
          index,
        );
        const chevron =
          index < steps.length - 1 ? (
            <DecorativeIcon
              key={`chevron-${index}`}
              name="ChevronRight"
              size={iconSize}
              color={colors.foregroundMuted}
            />
          ) : null;
        return (
          <Fragment key={index}>
            {chip}
            {chevron}
          </Fragment>
        );
      })}
    </View>
  );
}

export const StepperBlock = memo(
  function StepperBlock({
    steps,
    kit,
  }: {
    steps: ReadonlyArray<StepData>;
    kit: RenderKit;
  }): ReactNode {
    return renderStepperRow(steps, kit);
  },
  (prev, next) => prev.kit === next.kit && sameSteps(prev.steps, next.steps),
);

export const GaugeBlockView = memo(
  function GaugeBlockView({
    block,
    kit,
    phase,
  }: {
    block: GaugeBlock;
    kit: RenderKit;
    phase: EmphasisData["phase"];
  }): ReactNode {
    const { styles, colors } = kit;
    const bar = (
      <MiniBar
        gauge={block.gauge}
        width={60}
        height={6}
        color={toneVisual(gaugeTone(block.gauge), colors).foreground}
        track={tinted(colors.foreground, 0x1f)}
        maxSegments={12}
      />
    );
    if (block.body === undefined || block.body.length === 0) {
      return <View style={styles.gaugeRow}>{bar}</View>;
    }
    if (isPlainProse(block.body) && block.body.length <= 44) {
      return (
        <View style={styles.gaugeRow}>
          {bar}
          {renderShortInlineText(block.body, kit, phase)}
        </View>
      );
    }
    return (
      <View style={styles.blockStack}>
        <View style={styles.gaugeRow}>{bar}</View>
        {renderMarkdownBody(block.body)}
      </View>
    );
  },
  (prev, next) =>
    prev.kit === next.kit && prev.phase === next.phase && sameGaugeBlock(prev.block, next.block),
);

export const TreeBlock = memo(
  function TreeBlock({ lines, kit }: { lines: ReadonlyArray<string>; kit: RenderKit }): ReactNode {
    return (
      <View style={kit.styles.codePanel}>
        {lines.map((line, index) => {
          const parts = splitTreeLine(line);
          if (parts !== null && parts.rail.length > 0) {
            return (
              <Text key={index} selectable style={kit.styles.codeLine}>
                <Text style={kit.styles.treeRail}>{parts.rail}</Text>
                {parts.label}
              </Text>
            );
          }
          return (
            <Text key={index} selectable style={kit.styles.codeLine}>
              {line}
            </Text>
          );
        })}
      </View>
    );
  },
  (prev, next) => prev.kit === next.kit && sameStrings(prev.lines, next.lines),
);
