import type { PluginTheme } from "@getpaseo/plugin";
import type React from "react";
import { isValidElement } from "react";
import type { ReactElement, ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";

vi.mock("react-native", () => ({
  StyleSheet: { hairlineWidth: 1 },
  View: "View",
  Text: "Text",
}));

vi.mock("@getpaseo/plugin/client/ui", () => ({
  Icon: "Icon",
  Markdown: "Markdown",
  ScrollView: "ScrollView",
  StreamedText: "StreamedText",
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof React>();
  return {
    ...actual,
    useMemo: <T>(factory: () => T) => factory(),
  };
});

const { EmphasisMessage } = await import("./emphasis-message");
const { parseEmphasis } = await import("./parse-emphasis");

const DARK_THEME: PluginTheme = {
  colors: {
    surface0: "#0d0f12",
    surface1: "#14171c",
    surface2: "#1c2026",
    border: "#2a2f38",
    foreground: "#eceff4",
    foregroundMuted: "#9aa4b2",
    accent: "#3ecf8e",
    accentForeground: "#0d0f12",
    statusSuccess: "#3ecf8e",
    statusWarning: "#f59e0b",
    statusDanger: "#ef4444",
  },
};

interface ElementPropsSnapshot {
  style?: unknown;
  testID?: string;
  children?: ReactNode;
}

function isReactNode(value: unknown): value is ReactNode {
  if (
    value === null ||
    value === undefined ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.every((entry) => isReactNode(entry));
  }
  return isValidElement(value);
}

function isReactNodeArray(value: ReactNode): value is ReadonlyArray<ReactNode> {
  return Array.isArray(value);
}

function isFunctionComponent(value: ReactElement["type"]): value is (props: unknown) => ReactNode {
  return typeof value === "function";
}

function isCallableComponent(value: unknown): value is (props: unknown) => ReactNode {
  return typeof value === "function";
}

function expandElement(node: ReactNode): ReactNode {
  if (node === null || node === undefined || typeof node !== "object") {
    return node;
  }
  if (isReactNodeArray(node)) {
    return node.map((child) => expandElement(child));
  }
  if (!isValidElement(node)) {
    return node;
  }
  if (isFunctionComponent(node.type)) {
    return expandElement(node.type(node.props));
  }
  const elementType: unknown = node.type;
  if (
    typeof elementType === "object" &&
    elementType !== null &&
    "type" in elementType &&
    isCallableComponent(elementType.type)
  ) {
    return expandElement(elementType.type(node.props));
  }
  const propsObj = typeof node.props === "object" && node.props !== null ? node.props : {};
  const rawProps = readProps(node);
  return { ...node, props: { ...propsObj, children: expandElement(rawProps.children) } };
}

function readProps(element: ReactElement): ElementPropsSnapshot {
  const props = element.props;
  if (typeof props !== "object" || props === null) {
    return {};
  }
  const style = "style" in props ? props.style : undefined;
  const rawTestID = "testID" in props ? props.testID : undefined;
  const rawChildren = "children" in props ? props.children : undefined;
  return {
    style,
    testID: typeof rawTestID === "string" ? rawTestID : undefined,
    children: isReactNode(rawChildren) ? rawChildren : undefined,
  };
}

function flattenTextColors(node: ReactNode, out: Array<string | undefined>): void {
  if (node === null || node === undefined || typeof node !== "object") {
    return;
  }
  if (isReactNodeArray(node)) {
    for (const child of node) {
      flattenTextColors(child, out);
    }
    return;
  }
  if (!isValidElement(node)) {
    return;
  }
  const { style, children } = readProps(node);
  if (node.type === "Text") {
    const styles = Array.isArray(style) ? style : [style];
    let color: string | undefined;
    for (const entry of styles) {
      if (entry && typeof entry === "object" && "color" in entry) {
        const value = entry.color;
        if (typeof value === "string") {
          color = value;
        }
      }
    }
    out.push(color);
  }
  flattenTextColors(children, out);
}

function countElementType(node: ReactNode, type: string): number {
  if (node === null || node === undefined || typeof node !== "object") {
    return 0;
  }
  if (isReactNodeArray(node)) {
    return node.reduce<number>((sum, child) => sum + countElementType(child, type), 0);
  }
  if (!isValidElement(node)) {
    return 0;
  }
  const { children } = readProps(node);
  const self = node.type === type ? 1 : 0;
  return self + countElementType(children, type);
}

describe("EmphasisMessage", () => {
  test.each([false, true])(
    "renders every block type with theme colors and delegates prose to Markdown (compact=%s)",
    (compact) => {
      const source = [
        "## Status",
        "",
        "[[Done 6]] [[Failed 0]] [[Needs you 1]] [[Costs money]]",
        "",
        "[[Investigate]] [[Observed]] read [SPEC.md](file:///repo/SPEC.md); [[Unverified]] runtime.",
        "",
        "- BLOCKER — [[Broken]] **Lost structure**",
        "  - `simplify.go` detail",
        "  - **Do:** fix extraction",
        "",
        "setup → build → test ✓",
        "",
        "▰▰▰▰▱ 4 of 5 checks",
        "",
        "├── client/",
        "└── shared/",
        "",
        "| Module | State |",
        "| --- | :---: |",
        "| [parse.ts](file:///repo/parse.ts) | [[Passed 12/12]] |",
        "",
        "**Next:** verify in Paseo",
      ].join("\n");

      const data = parseEmphasis(source, "complete");
      expect(data).not.toBeNull();
      if (data === null) {
        return;
      }

      const tree = expandElement(
        EmphasisMessage({
          agentId: "agent-1",
          theme: DARK_THEME,
          host: { id: "host-1", label: "Local" },
          layout: { compact, platform: "web" },
          timestamp: new Date("2026-11-18T00:00:00Z"),
          item: { type: "plugin", kind: "emphasis", version: 2, data },
        }),
      );

      const rootProps =
        isValidElement(tree) && typeof tree.props === "object" && tree.props !== null
          ? tree.props
          : undefined;
      expect(rootProps && "testID" in rootProps ? rootProps.testID : undefined).toBe(
        "assistant-message",
      );
      const colors: Array<string | undefined> = [];
      flattenTextColors(tree, colors);
      expect(colors.length).toBeGreaterThan(0);
      expect(colors.every((color) => typeof color === "string" && color.length > 0)).toBe(true);
      expect(colors).toContain(DARK_THEME.colors.foregroundMuted);
      expect(countElementType(tree, "Markdown")).toBe(5);
      expect(countElementType(tree, "StreamedText")).toBe(4);
      const texts: Array<string> = [];
      const a11yLabels: Array<string> = [];
      const headerRoles: Array<number> = [];
      const collect = (node: ReactNode): void => {
        if (typeof node === "string") {
          texts.push(node);
          return;
        }
        if (Array.isArray(node)) {
          for (const child of node) {
            collect(child);
          }
          return;
        }
        if (isValidElement(node)) {
          const props =
            typeof node.props === "object" && node.props !== null ? node.props : undefined;
          if (
            props &&
            "accessibilityLabel" in props &&
            typeof props.accessibilityLabel === "string"
          ) {
            a11yLabels.push(props.accessibilityLabel);
          }
          if (props && "accessibilityRole" in props && props.accessibilityRole === "header") {
            headerRoles.push(1);
          }
          collect(readProps(node).children);
        }
      };
      collect(tree);
      expect(texts).toContain("Do");
      expect(a11yLabels).toContain("12 of 12");
      expect(a11yLabels).toContain("4 of 5");
      expect(headerRoles.length).toBeGreaterThanOrEqual(3);
    },
  );

  test("passes streaming phase only to the trailing inline block", () => {
    const source = ["[[Done]] first block", "", "[[In progress]] trailing block"].join("\n");
    const data = parseEmphasis(source, "streaming");
    expect(data).not.toBeNull();
    if (data === null) {
      return;
    }

    const tree = expandElement(
      EmphasisMessage({
        agentId: "agent-1",
        theme: DARK_THEME,
        host: { id: "host-1", label: "Local" },
        layout: { compact: false, platform: "web" },
        timestamp: new Date("2026-11-18T00:00:00Z"),
        item: { type: "plugin", kind: "emphasis", version: 2, data },
      }),
    );

    const streamedPhases: Array<string | undefined> = [];
    const collectPhases = (node: ReactNode): void => {
      if (node === null || node === undefined || typeof node !== "object") {
        return;
      }
      if (Array.isArray(node)) {
        for (const child of node) {
          collectPhases(child);
        }
        return;
      }
      if (!isValidElement(node)) {
        return;
      }
      const props = typeof node.props === "object" && node.props !== null ? node.props : undefined;
      if (node.type === "StreamedText" && props && "phase" in props) {
        const phase = props.phase;
        streamedPhases.push(typeof phase === "string" ? phase : undefined);
      }
      if (props && "children" in props && isReactNode(props.children)) {
        collectPhases(props.children);
      }
    };
    collectPhases(tree);
    expect(streamedPhases).toEqual(["complete", "streaming"]);
  });

  test("aligns status pills, tinted hex/rgb inputs, and host heading scale", async () => {
    const { headingSize, tinted, toneVisual } = await import("./emphasis-style");
    expect(toneVisual("success", DARK_THEME.colors).border).toBe("transparent");
    expect(toneVisual("warning", DARK_THEME.colors).border).toBe("transparent");
    expect(toneVisual("action", DARK_THEME.colors).border).toBe("transparent");
    expect(toneVisual("error", DARK_THEME.colors).border).not.toBe("transparent");
    expect(toneVisual("neutral", DARK_THEME.colors).border).toBe(DARK_THEME.colors.border);

    expect(tinted("#abc", 0x20)).toBe("#aabbcc20");
    expect(tinted("#abcd", 0x20)).toBe("#aabbcc20");
    expect(tinted("#112233", 0x40)).toBe("#11223340");
    expect(tinted("#112233ff", 0x40)).toBe("#11223340");
    expect(tinted("rgb(10, 20, 30)", 128)).toBe("rgba(10, 20, 30, 0.502)");
    expect(tinted("rgba(10, 20, 30, 0.9)", 128)).toBe("rgba(10, 20, 30, 0.502)");

    expect([1, 2, 3, 4, 5, 6].map((level) => headingSize(level, false))).toEqual([
      27, 24, 20, 19, 17, 17,
    ]);
    expect([1, 2, 3, 4, 5, 6].map((level) => headingSize(level, true))).toEqual([
      26, 22, 19, 18, 16, 16,
    ]);
  });

  test("memoized closed blocks skip re-render when an equal cloned block arrives while streaming", async () => {
    const { sameTable, sameList } = await import("./block-equal");
    const source = [
      "- [[Broken]] **Lost structure**",
      "  - detail line",
      "",
      "| Module | State |",
      "| --- | :---: |",
      "| [parse.ts](file:///repo/parse.ts) | [[Passed 12/12]] |",
    ].join("\n");
    const first = parseEmphasis(source, "streaming");
    const second = parseEmphasis(`${source}\n\nTrailing streaming chunk`, "streaming");
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    if (!first || !second) {
      return;
    }

    const firstList = first.blocks[0];
    const secondList = second.blocks[0];
    const firstTable = first.blocks[1];
    const secondTable = second.blocks[1];
    expect(firstList?.type === "list" && secondList?.type === "list").toBe(true);
    expect(firstTable?.type === "table" && secondTable?.type === "table").toBe(true);
    if (
      firstList?.type === "list" &&
      secondList?.type === "list" &&
      firstTable?.type === "table" &&
      secondTable?.type === "table"
    ) {
      expect(sameList(firstList, secondList)).toBe(true);
      expect(sameTable(firstTable.table, secondTable.table)).toBe(true);
    }
  });
});
