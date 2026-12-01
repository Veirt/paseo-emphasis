import type {
  EmphasisBlock,
  EmphasisData,
  EmphasisTable,
  ListItem,
  ListSubItem,
  StepData,
} from "../shared/emphasis";
import { parseTableAt } from "./parse-table";
import {
  extractLeadPrefix,
  findClosingTicks,
  isShortInlineBody,
  isTreeLine,
  normalizeInlinePills,
  parseGaugePrefix,
  parseIconHeading,
  parseStepperLine,
} from "./parse-tokens";

const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})/;
const THEMATIC_BREAK = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const BLOCKQUOTE_LINE = /^ {0,3}>/;
const HEADING_PREFIX = /^ {0,3}#{1,6}(?:\s|$)/;
const TASK_LIST_LINE = /^ {0,3}(?:[-*+]|\d{1,9}[.)])\s+\[[ xX]\]\s/;
const BULLET_ITEM = /^( {0,3})([-*+])(\s+)(.*)$/;
const ORDERED_ITEM = /^( {0,3})(\d{1,9})([.)])(\s+)(.*)$/;

type ListKind = "bullet" | "ordered";

interface RawListItem {
  markerLabel: string;
  contentIndent: number;
  firstLine: string;
  continuation: Array<string>;
}

interface ListOpener {
  kind: ListKind;
  markerLabel: string;
  indent: number;
  contentIndent: number;
  firstLine: string;
}

function matchListStart(line: string): ListOpener | null {
  if (THEMATIC_BREAK.test(line) || TASK_LIST_LINE.test(line)) {
    return null;
  }
  const bullet = line.match(BULLET_ITEM);
  if (bullet) {
    const spaces = (bullet[1] ?? "").length;
    const indent = spaces + (bullet[2] ?? "").length + (bullet[3] ?? "").length;
    return {
      kind: "bullet",
      markerLabel: bullet[2] ?? "-",
      indent: spaces,
      contentIndent: indent,
      firstLine: bullet[4] ?? "",
    };
  }
  const ordered = line.match(ORDERED_ITEM);
  if (ordered) {
    const spaces = (ordered[1] ?? "").length;
    const digits = ordered[2] ?? "1";
    const punct = ordered[3] ?? ".";
    const indent = spaces + digits.length + punct.length + (ordered[4] ?? "").length;
    return {
      kind: "ordered",
      markerLabel: `${digits}${punct}`,
      indent: spaces,
      contentIndent: indent,
      firstLine: ordered[5] ?? "",
    };
  }
  return null;
}

function leadingSpaces(line: string): number {
  let count = 0;
  while (count < line.length && line[count] === " ") {
    count += 1;
  }
  return count;
}

function dedent(line: string, spaces: number): string {
  if (line.trim().length === 0) {
    return "";
  }
  let strip = 0;
  while (strip < spaces && strip < line.length && line[strip] === " ") {
    strip += 1;
  }
  return line.slice(strip);
}

function startsBlock(lines: ReadonlyArray<string>, index: number): boolean {
  const line = lines[index] ?? "";
  if (line.trim().length === 0) {
    return true;
  }
  if (FENCE_OPEN.test(line) || THEMATIC_BREAK.test(line)) {
    return true;
  }
  if (BLOCKQUOTE_LINE.test(line) || HEADING_PREFIX.test(line)) {
    return true;
  }
  if (isTreeLine(line)) {
    return true;
  }
  if (matchListStart(line) !== null) {
    return true;
  }
  if (line.trimStart().startsWith("|") && parseTableAt(lines, index) !== null) {
    return true;
  }
  return false;
}

function toListSubItem(item: ListItem): ListSubItem {
  const sub: ListSubItem = { chips: item.chips, body: item.body };
  if (item.markerLabel !== undefined) {
    sub.markerLabel = item.markerLabel;
  }
  if (item.tag !== undefined) {
    sub.tag = item.tag;
  }
  if (item.leadMark !== undefined) {
    sub.leadMark = item.leadMark;
  }
  return sub;
}

/**
 * Collects a contiguous or loose list block. Returns null when no item
 * uses emphasis triggers so plain lists stay untouched in `<Markdown>`.
 */
function consumeListAt(
  lines: ReadonlyArray<string>,
  start: number,
  allowSubLists: boolean,
):
  | { block: Extract<EmphasisBlock, { type: "list" }>; next: number }
  | { block: null; next: number } {
  const opener = matchListStart(lines[start] ?? "");
  if (opener === null) {
    return { block: null, next: start };
  }

  const startNumber = opener.kind === "ordered" ? Number(opener.markerLabel.slice(0, -1)) : 1;
  const rawItems: Array<RawListItem> = [];
  let index = start;

  while (index < lines.length) {
    const line = lines[index] ?? "";
    const itemStart = matchListStart(line);
    if (
      itemStart === null ||
      itemStart.kind !== opener.kind ||
      itemStart.indent >= opener.contentIndent
    ) {
      break;
    }

    const item: RawListItem = {
      markerLabel: itemStart.markerLabel,
      contentIndent: itemStart.contentIndent,
      firstLine: itemStart.firstLine,
      continuation: [],
    };
    rawItems.push(item);
    index += 1;

    while (index < lines.length) {
      const nextLine = lines[index] ?? "";
      if (nextLine.trim().length === 0) {
        // A blank line stays inside the list only if an indented continuation or sibling item follows.
        let lookahead = index + 1;
        while (lookahead < lines.length && (lines[lookahead] ?? "").trim().length === 0) {
          lookahead += 1;
        }
        if (lookahead >= lines.length || lookahead > index + 1) {
          break;
        }
        const afterBlank = lines[lookahead] ?? "";
        if (leadingSpaces(afterBlank) >= item.contentIndent) {
          item.continuation.push("");
          index += 1;
          continue;
        }
        const sibling = matchListStart(afterBlank);
        if (
          sibling !== null &&
          sibling.kind === opener.kind &&
          sibling.indent < opener.contentIndent
        ) {
          index = lookahead;
          break;
        }
        break;
      }

      const indent = leadingSpaces(nextLine);
      if (indent >= item.contentIndent) {
        item.continuation.push(dedent(nextLine, item.contentIndent));
        index += 1;
        continue;
      }
      if (startsBlock(lines, index)) {
        break;
      }
      item.continuation.push(nextLine);
      index += 1;
    }
  }

  let hasDecoratedItem = false;
  const items: Array<ListItem> = rawItems.map((raw) => {
    const lead = extractLeadPrefix(raw.firstLine);

    let trimmedEnd = raw.continuation.length;
    while (trimmedEnd > 0 && (raw.continuation[trimmedEnd - 1] ?? "").trim().length === 0) {
      trimmedEnd -= 1;
    }
    const trimmedCont = raw.continuation.slice(0, trimmedEnd);

    let subStart = -1;
    if (allowSubLists && trimmedCont.length > 0) {
      subStart = trimmedCont.findIndex((line) => matchListStart(line) !== null);
    }

    let bodyCont = raw.continuation;
    let subList: Extract<EmphasisBlock, { type: "list" }> | null = null;
    if (subStart !== -1) {
      const sub = consumeListAt(trimmedCont, subStart, false);
      if (sub.block !== null && sub.next === trimmedCont.length) {
        subList = sub.block;
        bodyCont = trimmedCont.slice(0, subStart);
        hasDecoratedItem = true;
      }
    }

    const bodyLines = [lead !== null ? lead.rest : raw.firstLine, ...bodyCont];
    const bodyText = normalizeInlinePills(bodyLines.join("\n").trim()).text;
    const item: ListItem = { chips: lead !== null ? lead.chips : [], body: bodyText };
    if (opener.kind === "ordered") {
      item.markerLabel = raw.markerLabel;
    }
    if (lead !== null) {
      hasDecoratedItem = true;
      if (lead.tag !== undefined) {
        item.tag = lead.tag;
      }
      if (lead.leadMark !== undefined) {
        item.leadMark = lead.leadMark;
      }
    }
    if (subList !== null) {
      item.subItems = subList.items.map((sub) => toListSubItem(sub));
      item.subOrdered = subList.ordered;
      item.subOmitMarkers = subList.omitMarkers;
    }
    return item;
  });

  if (!hasDecoratedItem) {
    return { block: null, next: index };
  }

  const omitMarkers =
    opener.kind === "bullet" &&
    items.every((item) => item.chips.length > 0 || item.leadMark !== undefined);

  return {
    block: {
      type: "list",
      ordered: opener.kind === "ordered",
      start: Number.isFinite(startNumber) ? startNumber : 1,
      omitMarkers,
      items,
    },
    next: index,
  };
}

function isParagraphBreak(lines: ReadonlyArray<string>, index: number): boolean {
  const line = lines[index] ?? "";
  if (startsBlock(lines, index)) {
    return true;
  }
  const trimmed = line.trim();
  if (parseStepperLine(trimmed) !== null) {
    return true;
  }
  if (parseGaugePrefix(trimmed) !== null) {
    return true;
  }
  if (extractLeadPrefix(trimmed) !== null) {
    return true;
  }
  return false;
}

interface ParagraphContinuation {
  extra: Array<string>;
  next: number;
}

function collectParagraphContinuation(
  lines: ReadonlyArray<string>,
  start: number,
): ParagraphContinuation {
  const extra: Array<string> = [];
  let index = start;
  while (index < lines.length) {
    if (isParagraphBreak(lines, index)) {
      break;
    }
    extra.push(lines[index] ?? "");
    index += 1;
  }
  return { extra, next: index };
}

/**
 * The scanner's closed event set. Every event carries its next line index so the
 * fold advances uniformly without mutating a cursor inside transitions.
 */
type LineEvent =
  | { kind: "fence-open"; line: string; marker: string; next: number }
  | { kind: "fence-body"; line: string; next: number }
  | { kind: "fence-close"; line: string; next: number }
  | { kind: "blank"; line: string; next: number }
  | { kind: "tree"; line: string; next: number }
  | { kind: "heading"; level: number; icon: string; title: string; next: number }
  | { kind: "stepper"; steps: Array<StepData>; next: number }
  | { kind: "gauge"; gauge: { filled: number; total: number }; body: string; next: number }
  | { kind: "chips"; block: Extract<EmphasisBlock, { type: "chips" }>; next: number }
  | { kind: "list"; block: Extract<EmphasisBlock, { type: "list" }>; next: number }
  | { kind: "table"; table: EmphasisTable; next: number }
  | { kind: "markdown-lines"; lines: Array<string>; next: number };

/**
 * The scanner's closed state set. `fence-open` isolates code blocks so emphasis
 * tokens inside fences are impossible to interpret; `tree-open` coalesces
 * consecutive tree lines into one panel.
 */
type ScanState =
  | { kind: "empty" }
  | { kind: "markdown-open"; lines: Array<string> }
  | { kind: "tree-open"; lines: Array<string> }
  | { kind: "fence-open"; marker: string; lines: Array<string> };

interface Step {
  state: ScanState;
  emitted: Array<EmphasisBlock>;
}

interface EmittedBlocks {
  blocks: Array<EmphasisBlock>;
  normalized: boolean;
}

interface TransitionResult {
  step: Step;
  normalized: boolean;
}

function markdownBlock(lines: ReadonlyArray<string>): EmittedBlocks {
  if (!lines.some((line) => line.trim().length > 0)) {
    return { blocks: [], normalized: false };
  }
  const raw = lines.join("\n").replace(/^\n+/, "").replace(/\n+$/, "");
  if (raw.length === 0) {
    return { blocks: [], normalized: false };
  }
  const { text, changed } = normalizeInlinePills(raw);
  return { blocks: [{ type: "markdown", text }], normalized: changed };
}

function treeBlock(lines: Array<string>): Array<EmphasisBlock> {
  if (lines.length === 0) {
    return [];
  }
  return [{ type: "tree", lines }];
}

function unexpected(state: ScanState, event: LineEvent): never {
  throw new Error(`scanner transition bug: ${event.kind} in ${state.kind}`);
}

function unhandled(event: never): never {
  throw new Error(`scanner event bug: ${JSON.stringify(event)}`);
}

function eventAt(lines: ReadonlyArray<string>, index: number, state: ScanState): LineEvent {
  const line = lines[index] ?? "";

  if (state.kind === "fence-open") {
    const close = line.match(FENCE_OPEN);
    if (
      close?.[1] !== undefined &&
      close[1][0] === state.marker[0] &&
      close[1].length >= state.marker.length &&
      line.slice(close[0].length).trim().length === 0
    ) {
      return { kind: "fence-close", line, next: index + 1 };
    }
    return { kind: "fence-body", line, next: index + 1 };
  }

  const open = line.match(FENCE_OPEN);
  if (open?.[1] !== undefined) {
    return { kind: "fence-open", line, marker: open[1], next: index + 1 };
  }

  if (line.trim().length === 0) {
    return { kind: "blank", line, next: index + 1 };
  }

  if (THEMATIC_BREAK.test(line) || BLOCKQUOTE_LINE.test(line)) {
    return { kind: "markdown-lines", lines: [line], next: index + 1 };
  }

  if (isTreeLine(line)) {
    return { kind: "tree", line, next: index + 1 };
  }

  if (line.trimStart().startsWith("|")) {
    const table = parseTableAt(lines, index);
    if (table !== null) {
      return { kind: "table", table: table.table, next: table.next };
    }
  }

  if (HEADING_PREFIX.test(line)) {
    const heading = parseIconHeading(line);
    if (heading !== null) {
      return {
        kind: "heading",
        level: heading.level,
        icon: heading.icon,
        title: heading.title,
        next: index + 1,
      };
    }
    return { kind: "markdown-lines", lines: [line], next: index + 1 };
  }

  if (matchListStart(line) !== null) {
    const list = consumeListAt(lines, index, true);
    if (list.block !== null) {
      return { kind: "list", block: list.block, next: list.next };
    }
    return { kind: "markdown-lines", lines: lines.slice(index, list.next), next: list.next };
  }

  // Avoid stealing 4-space indented code blocks or indented prose continuations.
  if (leadingSpaces(line) >= 4) {
    return { kind: "markdown-lines", lines: [line], next: index + 1 };
  }

  const trimmed = line.trim();
  const stepper = parseStepperLine(trimmed);
  if (stepper !== null) {
    return { kind: "stepper", steps: stepper, next: index + 1 };
  }

  const gauge = parseGaugePrefix(trimmed);
  if (gauge !== null) {
    const cont = collectParagraphContinuation(lines, index + 1);
    const body = normalizeInlinePills([gauge.rest, ...cont.extra].join("\n").trim()).text;
    return { kind: "gauge", gauge: gauge.gauge, body, next: cont.next };
  }

  const lead = extractLeadPrefix(trimmed);
  if (lead !== null) {
    const cont = collectParagraphContinuation(lines, index + 1);
    const rawBody = [lead.rest, ...cont.extra].join("\n").trim();
    const body = rawBody.length > 0 ? normalizeInlinePills(rawBody).text : undefined;
    const block: Extract<EmphasisBlock, { type: "chips" }> = {
      type: "chips",
      chips: lead.chips,
    };
    if (lead.tag !== undefined) {
      block.tag = lead.tag;
    }
    if (body !== undefined) {
      block.body = body;
      if (isShortInlineBody(body, lead.tag !== undefined, lead.chips.length)) {
        block.inline = true;
      }
    }
    if (lead.leadMark !== undefined) {
      return {
        kind: "list",
        block: {
          type: "list",
          ordered: false,
          start: 1,
          omitMarkers: false,
          items: [{ chips: [], leadMark: lead.leadMark, body: body ?? "" }],
        },
        next: cont.next,
      };
    }
    return { kind: "chips", block, next: cont.next };
  }

  return { kind: "markdown-lines", lines: [line], next: index + 1 };
}

function flushOpenState(state: ScanState): EmittedBlocks {
  if (state.kind === "markdown-open" || state.kind === "fence-open") {
    return markdownBlock(state.lines);
  }
  if (state.kind === "tree-open") {
    return { blocks: treeBlock(state.lines), normalized: false };
  }
  return { blocks: [], normalized: false };
}

function emitBlock(state: ScanState, block: EmphasisBlock): TransitionResult {
  const flushed = flushOpenState(state);
  return {
    step: { state: { kind: "empty" }, emitted: [...flushed.blocks, block] },
    normalized: flushed.normalized,
  };
}

function transition(state: ScanState, event: LineEvent): TransitionResult {
  switch (event.kind) {
    case "fence-open":
      if (state.kind === "empty") {
        return {
          step: {
            state: { kind: "fence-open", marker: event.marker, lines: [event.line] },
            emitted: [],
          },
          normalized: false,
        };
      }
      if (state.kind === "markdown-open") {
        state.lines.push(event.line);
        return {
          step: {
            state: {
              kind: "fence-open",
              marker: event.marker,
              lines: state.lines,
            },
            emitted: [],
          },
          normalized: false,
        };
      }
      if (state.kind === "tree-open") {
        return {
          step: {
            state: { kind: "fence-open", marker: event.marker, lines: [event.line] },
            emitted: treeBlock(state.lines),
          },
          normalized: false,
        };
      }
      return unexpected(state, event);

    case "fence-body":
      if (state.kind === "fence-open") {
        state.lines.push(event.line);
        return {
          step: { state, emitted: [] },
          normalized: false,
        };
      }
      return unexpected(state, event);

    case "fence-close":
      if (state.kind === "fence-open") {
        state.lines.push(event.line);
        return {
          step: {
            state: { kind: "markdown-open", lines: state.lines },
            emitted: [],
          },
          normalized: false,
        };
      }
      return unexpected(state, event);

    case "blank":
      if (state.kind === "empty" || state.kind === "markdown-open") {
        if (state.kind === "markdown-open") {
          state.lines.push(event.line);
        }
        return {
          step: { state, emitted: [] },
          normalized: false,
        };
      }
      if (state.kind === "tree-open") {
        return {
          step: { state: { kind: "empty" }, emitted: treeBlock(state.lines) },
          normalized: false,
        };
      }
      return unexpected(state, event);

    case "tree":
      if (state.kind === "tree-open") {
        state.lines.push(event.line);
        return {
          step: { state, emitted: [] },
          normalized: false,
        };
      }
      if (state.kind === "empty" || state.kind === "markdown-open") {
        const flushed = flushOpenState(state);
        return {
          step: {
            state: { kind: "tree-open", lines: [event.line] },
            emitted: flushed.blocks,
          },
          normalized: flushed.normalized,
        };
      }
      return unexpected(state, event);

    case "markdown-lines":
      if (state.kind === "markdown-open") {
        state.lines.push(...event.lines);
        return {
          step: { state, emitted: [] },
          normalized: false,
        };
      }
      if (state.kind === "empty") {
        return {
          step: { state: { kind: "markdown-open", lines: [...event.lines] }, emitted: [] },
          normalized: false,
        };
      }
      if (state.kind === "tree-open") {
        return {
          step: {
            state: { kind: "markdown-open", lines: [...event.lines] },
            emitted: treeBlock(state.lines),
          },
          normalized: false,
        };
      }
      return unexpected(state, event);

    case "heading":
      return emitBlock(state, {
        type: "heading",
        level: event.level,
        icon: event.icon,
        title: event.title,
      });

    case "stepper":
      return emitBlock(state, { type: "stepper", steps: event.steps });

    case "gauge": {
      const block: Extract<EmphasisBlock, { type: "gauge" }> = {
        type: "gauge",
        gauge: event.gauge,
      };
      if (event.body.length > 0) {
        block.body = event.body;
      }
      return emitBlock(state, block);
    }

    case "chips":
      return emitBlock(state, event.block);

    case "list":
      return emitBlock(state, event.block);

    case "table":
      return emitBlock(state, { type: "table", table: event.table });
  }
  return unhandled(event);
}

const QUICK_TRIGGER_GLYPH = /(?:\[\[|→|[✓✔✗✘▰▱]|[├└]──)/;
const QUICK_HEADING = /^ {0,3}#{1,6}\s/m;
const QUICK_ACTION_COLON = /(?:\*\*|__)[A-Za-z]+(?::(?:\*\*|__)|(?:\*\*|__):)/;

function mayHaveEmphasis(markdown: string): boolean {
  return (
    QUICK_TRIGGER_GLYPH.test(markdown) ||
    QUICK_HEADING.test(markdown) ||
    QUICK_ACTION_COLON.test(markdown)
  );
}

const FENCE_WITH_INFO = /^ {0,3}(`{3,}|~{3,})([^\n]*)$/;
const FOOTNOTE_DEFINITION = /^ {0,3}\[\^[^[\]\s]+\]:(?:\s|$)/;
const REFERENCE_DEFINITION =
  /^ {0,3}\[(?!\s*\])(?:[^[\]\\]|\\.)+\]:\s*(?:<[^<>\n]*>|[^\s<>]+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*$/;

interface FenceStep {
  fenceMarker: string | undefined;
  insideFence: boolean;
  language: string;
}

function stepFenceMarker(line: string, fenceMarker: string | undefined): FenceStep {
  if (fenceMarker !== undefined) {
    const close = line.match(FENCE_OPEN);
    if (
      close?.[1] !== undefined &&
      close[1][0] === fenceMarker[0] &&
      close[1].length >= fenceMarker.length &&
      line.slice(close[0].length).trim().length === 0
    ) {
      return { fenceMarker: undefined, insideFence: true, language: "" };
    }
    return { fenceMarker, insideFence: true, language: "" };
  }
  const open = line.match(FENCE_WITH_INFO);
  if (open?.[1] !== undefined) {
    const marker = open[1];
    const rest = open[2] ?? "";
    if (!(marker[0] === "`" && rest.includes("`"))) {
      const langMatch = rest.trimStart().match(/^([A-Za-z0-9_-]*)/);
      return {
        fenceMarker: marker,
        insideFence: true,
        language: (langMatch?.[1] ?? "").toLowerCase(),
      };
    }
  }
  return { fenceMarker: undefined, insideFence: false, language: "" };
}

/**
 * Strips trailing half-typed `[[...` (including `[[Word]`) or lone `[` at EOF while streaming
 * so partial pill markup never flashes into `<Markdown>` before closing brackets arrive.
 */
function stripStreamingIncompleteTail(markdown: string): string {
  const lines = markdown.split("\n");
  let fenceMarker: string | undefined;
  for (let index = 0; index < lines.length - 1; index += 1) {
    fenceMarker = stepFenceMarker(lines[index] ?? "", fenceMarker).fenceMarker;
  }
  const finalLine = lines.at(-1) ?? "";
  if (stepFenceMarker(finalLine, fenceMarker).insideFence) {
    return markdown;
  }

  let cutIndex = -1;
  for (let index = 0; index < finalLine.length;) {
    const ch = finalLine[index];
    if (ch === "\\" && index + 1 < finalLine.length) {
      index += 2;
      continue;
    }
    if (ch === "`") {
      let tickEnd = index;
      while (finalLine[tickEnd] === "`") {
        tickEnd += 1;
      }
      const closeIndex = findClosingTicks(finalLine, tickEnd, tickEnd - index);
      if (closeIndex === -1) {
        return markdown;
      }
      index = closeIndex + (tickEnd - index);
      continue;
    }
    if (finalLine.startsWith("[[", index)) {
      const rest = finalLine.slice(index + 2);
      const innerCandidate = rest.endsWith("]") ? rest.slice(0, -1) : rest;
      if (
        !innerCandidate.includes("[") &&
        !innerCandidate.includes("]") &&
        innerCandidate.length <= 32
      ) {
        cutIndex = index;
        break;
      }
    }
    if (ch === "[" && index === finalLine.length - 1) {
      const prev = index > 0 ? finalLine[index - 1] : undefined;
      if (prev === undefined || /\s/.test(prev)) {
        cutIndex = index;
        break;
      }
    }
    index += 1;
  }

  if (cutIndex === -1) {
    return markdown;
  }
  const truncatedLine = finalLine.slice(0, cutIndex).replace(/[ \t]+$/, "");
  if (lines.length === 1) {
    return truncatedLine;
  }
  if (truncatedLine.length === 0) {
    return lines.slice(0, -1).join("\n");
  }
  return [...lines.slice(0, -1), truncatedLine].join("\n");
}

function hasReferenceDefinition(lines: ReadonlyArray<string>): boolean {
  let fenceMarker: string | undefined;
  for (const line of lines) {
    const step = stepFenceMarker(line, fenceMarker);
    fenceMarker = step.fenceMarker;
    if (step.insideFence) {
      continue;
    }
    if (FOOTNOTE_DEFINITION.test(line) || REFERENCE_DEFINITION.test(line)) {
      return true;
    }
  }
  return false;
}

/**
 * True when `markdown` contains a top-level ```` ```ui ```` or ```` ```app ```` fence
 * (closed or still streaming) outside any enclosing outer fence.
 */
export function hasGenuiFence(markdown: string): boolean {
  let fenceMarker: string | undefined;
  for (const line of markdown.split("\n")) {
    const step = stepFenceMarker(line, fenceMarker);
    if (step.language === "ui" || step.language === "app") {
      return true;
    }
    fenceMarker = step.fenceMarker;
  }
  return false;
}

/**
 * Parses assistant markdown into renderable blocks, or returns null when the message carries
 * nothing this plugin decorates (keeping Paseo's built-in `AssistantMessage` and turn footer).
 */
export function parseEmphasis(markdown: string, phase: EmphasisData["phase"]): EmphasisData | null {
  const source = phase === "streaming" ? stripStreamingIncompleteTail(markdown) : markdown;
  if (!mayHaveEmphasis(source)) {
    return null;
  }
  const lines = source.split("\n");
  if (hasReferenceDefinition(lines)) {
    return null;
  }
  let state: ScanState = { kind: "empty" };
  const blocks: Array<EmphasisBlock> = [];
  let anyNormalized = false;

  for (let index = 0; index < lines.length;) {
    const event = eventAt(lines, index, state);
    const { step, normalized } = transition(state, event);
    blocks.push(...step.emitted);
    if (normalized) {
      anyNormalized = true;
    }
    state = step.state;
    index = event.next;
  }
  const tail = flushOpenState(state);
  blocks.push(...tail.blocks);
  if (tail.normalized) {
    anyNormalized = true;
  }

  if (!anyNormalized && blocks.every((block) => block.type === "markdown")) {
    return null;
  }
  return { phase, blocks };
}
