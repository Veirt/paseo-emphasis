import type { PluginTheme } from "@getpaseo/plugin";
import type { SettingsState } from "@getpaseo/plugin/client";
import { isValidElement } from "react";
import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { emphasisSettings } from "../shared/settings";

type EmphasisSettingsState = SettingsState<typeof emphasisSettings.schema>;

let currentSettingsState: EmphasisSettingsState;

vi.mock("react-native", () => ({
  View: "View",
  Text: "Text",
}));

vi.mock("@getpaseo/plugin/client", () => ({
  useSettings: () => currentSettingsState,
}));

vi.mock("@getpaseo/plugin/client/ui", () => ({
  SettingsCard: "SettingsCard",
  SettingsSection: "SettingsSection",
  SettingsSwitch: "SettingsSwitch",
}));

const { EmphasisSettingsScreen } = await import("./settings");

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

interface SwitchProps {
  label: string;
  hint: string;
  value: boolean;
  disabled: boolean;
  error: string | null;
  onValueChange: (value: boolean) => void;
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

function isBooleanHandler(value: unknown): value is (value: boolean) => void {
  return typeof value === "function";
}

function readSwitchProps(element: ReactElement | undefined): SwitchProps {
  expect(element).toBeDefined();
  const props = element?.props;
  if (typeof props !== "object" || props === null) {
    throw new Error("expected object props on SettingsSwitch");
  }
  const label = "label" in props ? props.label : undefined;
  const hint = "hint" in props ? props.hint : undefined;
  const value = "value" in props ? props.value : undefined;
  const disabled = "disabled" in props ? props.disabled : undefined;
  const error = "error" in props ? props.error : undefined;
  const onValueChange = "onValueChange" in props ? props.onValueChange : undefined;
  if (
    typeof label !== "string" ||
    typeof hint !== "string" ||
    typeof value !== "boolean" ||
    typeof disabled !== "boolean" ||
    (error !== null && typeof error !== "string") ||
    !isBooleanHandler(onValueChange)
  ) {
    throw new Error("unexpected SettingsSwitch props shape");
  }
  return { label, hint, value, disabled, error, onValueChange };
}

function findElementsByType(node: ReactNode, type: string): Array<ReactElement> {
  if (node === null || node === undefined || typeof node !== "object") {
    return [];
  }
  if (Array.isArray(node)) {
    return node.flatMap((child) => findElementsByType(child, type));
  }
  if (!isValidElement(node)) {
    return [];
  }
  const props = typeof node.props === "object" && node.props !== null ? node.props : {};
  const children = "children" in props && isReactNode(props.children) ? props.children : undefined;
  const nested = findElementsByType(children, type);
  return node.type === type ? [node, ...nested] : nested;
}

function renderScreen(compact = false): ReactNode {
  return EmphasisSettingsScreen({
    theme: DARK_THEME,
    host: { id: "host-1", label: "Local" },
    layout: { compact, platform: "web" },
  });
}

describe("EmphasisSettingsScreen", () => {
  beforeEach(() => {
    currentSettingsState = {
      status: "ready",
      revision: "rev-1",
      values: { autoInstructions: true },
      saving: false,
      saveError: null,
      save: vi.fn(() => Promise.resolve(true)),
      reset: vi.fn(() => Promise.resolve(true)),
      reload: vi.fn(() => Promise.resolve()),
    };
  });

  test("renders loading and error states with theme colors and compact sizing", () => {
    currentSettingsState = {
      status: "loading",
      saving: false,
      saveError: null,
      save: vi.fn(() => Promise.resolve(true)),
      reset: vi.fn(() => Promise.resolve(true)),
      reload: vi.fn(() => Promise.resolve()),
    };
    const loadingTree = renderScreen(true);
    const loadingView = findElementsByType(loadingTree, "View")[0];
    const loadingText = findElementsByType(loadingTree, "Text")[0];
    expect(loadingView?.props).toMatchObject({ style: { padding: 12 } });
    expect(loadingText?.props).toMatchObject({
      style: { color: DARK_THEME.colors.foregroundMuted, fontSize: 12.5 },
      children: "Loading settings…",
    });

    currentSettingsState = {
      status: "error",
      error: "Host disconnected",
      saving: false,
      saveError: null,
      save: vi.fn(() => Promise.resolve(true)),
      reset: vi.fn(() => Promise.resolve(true)),
      reload: vi.fn(() => Promise.resolve()),
    };
    const errorTree = renderScreen(false);
    const errorView = findElementsByType(errorTree, "View")[0];
    const errorText = findElementsByType(errorTree, "Text")[0];
    expect(errorView?.props).toMatchObject({ style: { padding: 16 } });
    expect(errorText?.props).toMatchObject({
      style: { color: DARK_THEME.colors.statusDanger, fontSize: 13 },
      children: "Host disconnected",
    });
  });

  test("forwards disabled, error, and layout compact gap to SettingsSwitch and guards duplicate saves", async () => {
    const saveMock = vi.fn(() => Promise.resolve(true));
    currentSettingsState = {
      status: "ready",
      revision: "rev-42",
      values: { autoInstructions: true },
      saving: false,
      saveError: "Conflict saving preferences",
      save: saveMock,
      reset: vi.fn(() => Promise.resolve(true)),
      reload: vi.fn(() => Promise.resolve()),
    };

    const tree = renderScreen(true);
    const rootView = findElementsByType(tree, "View")[0];
    expect(rootView?.props).toMatchObject({ style: { gap: 12 } });

    const switches = findElementsByType(tree, "SettingsSwitch");
    expect(switches).toHaveLength(1);
    const switchProps = readSwitchProps(switches[0]);
    expect(switchProps.label).toBe("Teach agents the reply format");
    expect(switchProps.hint).toContain("without changing saved agent config");
    expect(switchProps.value).toBe(true);
    expect(switchProps.disabled).toBe(false);
    expect(switchProps.error).toBe("Conflict saving preferences");

    switchProps.onValueChange(false);
    expect(saveMock).toHaveBeenCalledWith({ autoInstructions: false }, "rev-42");

    const busySaveMock = vi.fn(() => Promise.resolve(true));
    currentSettingsState = {
      status: "ready",
      revision: "rev-42",
      values: { autoInstructions: true },
      saving: true,
      saveError: null,
      save: busySaveMock,
      reset: vi.fn(() => Promise.resolve(true)),
      reload: vi.fn(() => Promise.resolve()),
    };
    const busyTree = renderScreen(false);
    const busyRoot = findElementsByType(busyTree, "View")[0];
    expect(busyRoot?.props).toMatchObject({ style: { gap: 16 } });
    const busySwitch = findElementsByType(busyTree, "SettingsSwitch")[0];
    const busyProps = readSwitchProps(busySwitch);
    expect(busyProps.disabled).toBe(true);
    busyProps.onValueChange(false);
    expect(busySaveMock).not.toHaveBeenCalled();
  });
});
