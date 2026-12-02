import type { EmphasisAlign, EmphasisTable, TableCell } from "../shared/emphasis";
import { parseRatio } from "./emphasis-style";
import {
  extractLeadPrefix,
  normalizeInlinePills,
  parseGaugePrefix,
  parseStepperLine,
} from "./parse-tokens";

/** A GFM delimiter cell: optional outer colons around one or more dashes. */
const DELIMITER_CELL = /^:?-{1,}:?$/;

/** Splits one pipe-delimited row into trimmed cell strings, respecting `\|` and `` `...` ``. */
export function splitTableCells(rawRow: string): Array<string> {
  let row = rawRow.trim();
  if (row.startsWith("|")) {
    row = row.slice(1);
  }
  if (row.endsWith("|") && !row.endsWith(String.raw`\|`)) {
    row = row.slice(0, -1);
  }

  const cells: Array<string> = [];
  let current = "";
  let index = 0;
  let codeTicks = 0;

  while (index < row.length) {
    const ch = row[index];
    if (ch === "\\" && index + 1 < row.length) {
      if (row[index + 1] === "|") {
        current += "|";
        index += 2;
        continue;
      }
      current += row.slice(index, index + 2);
      index += 2;
      continue;
    }
    if (ch === "`") {
      let end = index;
      while (row[end] === "`") {
        end += 1;
      }
      const count = end - index;
      if (codeTicks === 0) {
        codeTicks = count;
      } else if (codeTicks === count) {
        codeTicks = 0;
      }
      current += row.slice(index, end);
      index = end;
      continue;
    }
    if (ch === "|" && codeTicks === 0) {
      cells.push(current.trim());
      current = "";
      index += 1;
      continue;
    }
    current += ch;
    index += 1;
  }
  cells.push(current.trim());
  return cells;
}

function alignOf(cell: string): EmphasisAlign {
  const left = cell.startsWith(":");
  const right = cell.endsWith(":");
  if (left && right) {
    return "center";
  }
  if (right) {
    return "right";
  }
  if (left) {
    return "left";
  }
  return "none";
}

const TRAILING_MARK = /^(.*?)\s*([✓✔✗✘])$/;

interface ParsedTableCell {
  cell: TableCell;
  decorated: boolean;
}

function parseTableCell(rawCell: string): ParsedTableCell {
  const trimmed = rawCell.trim();
  if (trimmed.length === 0) {
    return { cell: { kind: "markdown", text: "" }, decorated: false };
  }

  const stepper = parseStepperLine(trimmed);
  if (stepper !== null) {
    return { cell: { kind: "stepper", steps: stepper }, decorated: true };
  }

  const gauge = parseGaugePrefix(trimmed);
  if (gauge !== null) {
    const cell: TableCell = { kind: "gauge", gauge: gauge.gauge };
    if (gauge.rest.length > 0) {
      cell.text = normalizeInlinePills(gauge.rest).text;
    }
    return { cell, decorated: true };
  }

  const lead = extractLeadPrefix(trimmed);
  if (lead !== null) {
    if (lead.leadMark !== undefined) {
      const cell: TableCell = { kind: "mark", pass: lead.leadMark };
      if (lead.rest.length > 0) {
        cell.text = normalizeInlinePills(lead.rest).text;
      }
      return { cell, decorated: true };
    }
    if (lead.chips.length > 0 && lead.tag === undefined && lead.chips[0]?.tone !== "action") {
      const cell: TableCell = { kind: "chips", chips: lead.chips };
      if (lead.rest.length > 0) {
        cell.text = normalizeInlinePills(lead.rest).text;
      }
      return { cell, decorated: true };
    }
  }

  if (!trimmed.includes("`")) {
    const trailing = trimmed.match(TRAILING_MARK);
    if (trailing?.[2] !== undefined) {
      const pass = trailing[2] === "✓" || trailing[2] === "✔";
      const label = (trailing[1] ?? "").trim();
      const cell: TableCell = { kind: "mark", pass };
      if (label.length > 0) {
        cell.text = normalizeInlinePills(label).text;
      }
      return { cell, decorated: true };
    }
  }

  const normalized = normalizeInlinePills(trimmed);
  return { cell: { kind: "markdown", text: normalized.text }, decorated: normalized.changed };
}

/**
 * Parses a GFM table starting at `lines[start]` (header row) with a delimiter
 * row at `lines[start + 1]`. Returns null if the pair is not a table OR if no
 * cell contains emphasis markup (leaving plain GFM tables to Paseo `<Markdown>`).
 */
export function parseTableAt(
  lines: ReadonlyArray<string>,
  start: number,
): { table: EmphasisTable; next: number } | null {
  const headerRaw = lines[start]?.trim();
  const delimiterRaw = lines[start + 1]?.trim();
  if (headerRaw === undefined || !headerRaw.startsWith("|")) {
    return null;
  }
  if (delimiterRaw === undefined || !delimiterRaw.startsWith("|")) {
    return null;
  }

  const delimiterCells = splitTableCells(delimiterRaw);
  if (delimiterCells.length === 0) {
    return null;
  }
  if (!delimiterCells.every((cell) => DELIMITER_CELL.test(cell))) {
    return null;
  }

  const rawHeader = splitTableCells(headerRaw);
  if (rawHeader.length !== delimiterCells.length) {
    return null;
  }
  const columnCount = rawHeader.length;

  const aligns = Array.from({ length: columnCount }, (_, column) =>
    alignOf(delimiterCells[column] ?? "---"),
  );

  let hasEmphasis = false;
  const header: Array<TableCell> = Array.from({ length: columnCount }, (_, column) => {
    const parsed = parseTableCell(rawHeader[column] ?? "");
    if (parsed.decorated) {
      hasEmphasis = true;
    }
    return parsed.cell;
  });

  const rows: Array<Array<TableCell>> = [];
  let index = start + 2;
  while (index < lines.length) {
    const line = lines[index];
    if (line === undefined || line.trim().length === 0) {
      break;
    }
    const trimmed = line.trimStart();
    if (!trimmed.startsWith("|")) {
      break;
    }
    const rawCells = splitTableCells(trimmed);
    const row: Array<TableCell> = Array.from({ length: columnCount }, (_, column) => {
      const parsed = parseTableCell(rawCells[column] ?? "");
      if (parsed.decorated) {
        hasEmphasis = true;
      }
      return parsed.cell;
    });
    rows.push(row);
    index += 1;
  }

  if (!hasEmphasis) {
    return null;
  }
  return { table: { aligns, header, rows }, next: index };
}

export interface ColumnMetric {
  weight: number;
  minWidth: number;
}

function cellWeight(cell: TableCell): number {
  switch (cell.kind) {
    case "markdown":
      return cell.text.length;
    case "chips":
      return (
        cell.chips.reduce(
          (sum, chip) => sum + chip.label.length + 4 + (parseRatio(chip.label) ? 6 : 0),
          0,
        ) + (cell.text?.length ?? 0)
      );
    case "stepper":
      return cell.steps.reduce((sum, step) => sum + step.label.length + 4, 0);
    case "gauge":
      return 10 + (cell.text?.length ?? 0);
    case "mark":
      return 4 + (cell.text?.length ?? 0);
  }
}

function cellMinWidth(cell: TableCell, compact: boolean): number {
  const cellPadding = (compact ? 8 : 10) * 2;
  switch (cell.kind) {
    case "chips": {
      const pillPadding = (compact ? 7 : 8) * 2 + 2;
      const charWidth = compact ? 7.8 : 8.8;
      let widestPill = 0;
      for (const chip of cell.chips) {
        const iconWidth = chip.icon ? (compact ? 17 : 19) : 0;
        const ratioWidth = parseRatio(chip.label) ? 37 : 0;
        const pillWidth =
          pillPadding + iconWidth + Math.ceil(chip.label.length * charWidth) + ratioWidth;
        if (pillWidth > widestPill) {
          widestPill = pillWidth;
        }
      }
      return widestPill > 0 ? cellPadding + widestPill : 0;
    }
    case "gauge":
      return cellPadding + 44 + (cell.text ? 28 : 0);
    case "stepper":
      return cellPadding + 64;
    case "mark":
    case "markdown":
      return 0;
  }
}

/**
 * Computes proportional flex weights and unbreakable minimum pixel widths per column
 * so non-wrapping pills and gauges expand their column instead of overlapping neighbors.
 */
export function columnMetrics(table: EmphasisTable, compact: boolean): Array<ColumnMetric> {
  const baseMin = compact ? 76 : 96;
  const metrics: Array<ColumnMetric> = Array.from(
    { length: Math.max(table.aligns.length, table.header.length) },
    () => ({ weight: 6, minWidth: baseMin }),
  );
  const grow = (index: number, cell: TableCell) => {
    const slot = metrics[index];
    if (!slot) {
      return;
    }
    slot.weight = Math.min(36, Math.max(slot.weight, cellWeight(cell)));
    slot.minWidth = Math.max(slot.minWidth, cellMinWidth(cell, compact));
  };
  table.header.forEach((cell, index) => grow(index, cell));
  table.rows.forEach((row) => row.forEach((cell, index) => grow(index, cell)));
  return metrics;
}
