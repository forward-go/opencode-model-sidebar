import { createElement, insert, setProp } from "@opentui/solid";
import type { JSX } from "@opentui/solid";
import { createSignal } from "solid-js";
import type { TuiPluginModule } from "@opencode-ai/plugin/tui";
import type { PluginState, PluginConfig } from "./types";
import { DEFAULT_CONFIG, CONFIG_PATHS } from "./types";
import { fetchModelStatus, formatTokens, usageColor, usageBar, fingerprint } from "./api";

// ─── Config Loading ───────────────────────────────────────────────────────

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function mergeConfig(fileConfig: Record<string, unknown>): PluginConfig {
  return {
    apiUrl: typeof fileConfig.apiUrl === "string" ? fileConfig.apiUrl : DEFAULT_CONFIG.apiUrl,
    pollIntervalMs: typeof fileConfig.pollIntervalMs === "number" ? fileConfig.pollIntervalMs : DEFAULT_CONFIG.pollIntervalMs,
    slotOrder: typeof fileConfig.slotOrder === "number" ? fileConfig.slotOrder : DEFAULT_CONFIG.slotOrder,
    defaultCollapsed: typeof fileConfig.defaultCollapsed === "boolean" ? fileConfig.defaultCollapsed : DEFAULT_CONFIG.defaultCollapsed,
  };
}

async function loadConfigFile(): Promise<PluginConfig> {
  try {
    for (const p of CONFIG_PATHS) {
      const file = Bun.file(p);
      if (await file.exists()) {
        const text = await file.text();
        const json = JSON.parse(text);
        if (isRecord(json)) {
          console.log(`[model-sidebar] Loaded config from ${p}`);
          return mergeConfig(json);
        }
      }
    }
  } catch (_) {
    // ignore — use defaults
  }
  return DEFAULT_CONFIG;
}

// ─── TUI Primitive Helpers ────────────────────────────────────────────────

type Child = string | number | JSX.Element | null | undefined | false;

function element(tag: string, props: Record<string, unknown>, children: Child[] = []): JSX.Element {
  const node = createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value !== undefined) setProp(node, key, value);
  }
  for (const child of children) {
    if (child !== null && child !== undefined && child !== false) insert(node, child);
  }
  return node as JSX.Element;
}

function text(props: Record<string, unknown>, children: Child[]): JSX.Element {
  return element("text", props, children);
}

function box(props: Record<string, unknown>, children: Child[] = []): JSX.Element {
  return element("box", props, children);
}

// ─── Theme Interface ─────────────────────────────────────────────────────

interface TextTheme {
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  border: string;
  error: string;
  success: string;
}

// ─── Rendering ───────────────────────────────────────────────────────────

function renderHeader(theme: TextTheme, collapsed: boolean, onMouseDown: () => void): JSX.Element {
  const icon = collapsed ? "▸" : "▾";
  return box(
    {
      width: "100%",
      flexDirection: "row",
      justifyContent: "space-between",
      padding: { top: 0, bottom: 0, left: 1, right: 1 },
      onMouseDown,
    },
    [
      text({ fg: theme.accent }, [`${icon} AI Models`]),
      text({ fg: theme.textMuted }, ["sidebar"]),
    ],
  );
}

function renderLoading(theme: TextTheme): JSX.Element {
  return box(
    { width: "100%", flexDirection: "column", padding: { left: 1 } },
    [
      text({ fg: theme.textMuted }, ["Loading model data..."]),
    ],
  );
}

function renderError(theme: TextTheme, error: string): JSX.Element {
  return box(
    { width: "100%", flexDirection: "column", padding: { left: 1 } },
    [
      text({ fg: theme.error }, [`! ${error}`]),
    ],
  );
}

function renderModel(theme: TextTheme, model: {
  displayName: string;
  usageRate: number;
  maxWindowTokens: number;
  temperature: number;
  topP: number;
  topK: number;
}): JSX.Element {
  const bar = usageBar(model.usageRate);
  const color = usageColor(model.usageRate);
  const tokens = formatTokens(model.maxWindowTokens);

  return box(
    { width: "100%", flexDirection: "column", padding: { left: 1, top: 0, bottom: 1 } },
    [
      // Model name
      text({ fg: theme.textPrimary }, [model.displayName]),
      // Usage rate bar
      box(
        { flexDirection: "row", width: "100%", marginTop: 1 },
        [
          text({ fg: theme.textMuted }, ["usage "]),
          text({ fg: color }, [`${bar} ${model.usageRate}%`]),
        ],
      ),
      // Context window
      box(
        { flexDirection: "row", width: "100%" },
        [
          text({ fg: theme.textMuted }, ["ctx   "]),
          text({ fg: theme.textSecondary }, [`${tokens} tokens`]),
        ],
      ),
      // Generation params
      box(
        { flexDirection: "row", width: "100%" },
        [
          text({ fg: theme.textMuted }, ["param "]),
          text({ fg: theme.textSecondary }, [`t=${model.temperature} p=${model.topP} k=${model.topK}`]),
        ],
      ),
    ],
  );
}

function renderNoModels(theme: TextTheme): JSX.Element {
  return box(
    { width: "100%", flexDirection: "column", padding: { left: 1 } },
    [
      text({ fg: theme.textMuted }, ["No models available"]),
    ],
  );
}

function renderSidebar(
  theme: TextTheme,
  state: PluginState,
  collapsed: boolean,
  onToggle: () => void,
): JSX.Element {
  return box(
    { width: "100%", flexDirection: "column" },
    [
      renderHeader(theme, collapsed, onToggle),
      ...(() => {
        if (collapsed) return [];
        switch (state.kind) {
          case "loading":
            return [renderLoading(theme)];
          case "error":
            return [renderError(theme, state.error)];
          case "loaded":
            if (state.models.length === 0) return [renderNoModels(theme)];
            return state.models.map((m) => renderModel(theme, m));
        }
      })(),
    ],
  );
}

// ─── Plugin Module ────────────────────────────────────────────────────────

const plugin: TuiPluginModule & { id: string } = {
  id: "model-sidebar:tui",
  tui: async (api, _options, _meta) => {
    // Load config from file, fallback to defaults
    const config = await loadConfigFile();

    // Reactive state
    const [getState, setState] = createSignal<PluginState>({ kind: "loading" });
    const [getCollapsed, setCollapsed] = createSignal(config.defaultCollapsed);
    const [getFingerprint, setFingerprint] = createSignal("");

    // Helper to request re-render with fingerprint check
    function requestUpdate() {
      const newFp = fingerprint(getState());
      if (newFp === getFingerprint()) return;
      setFingerprint(newFp);
      api.renderer.requestRender();
    }

    // Initial fetch
    fetchModelStatus(config).then((state) => {
      setState(state);
      requestUpdate();
    });

    // Polling
    const pollTimer = setInterval(() => {
      fetchModelStatus(config).then((state) => {
        setState(state);
        requestUpdate();
      });
    }, config.pollIntervalMs);

    // Cleanup
    api.lifecycle.onDispose(() => {
      clearInterval(pollTimer);
    });

    // Toggle collapse
    function onToggle() {
      setCollapsed(!getCollapsed());
      setFingerprint(""); // force re-render
      api.renderer.requestRender();
    }

    // Register sidebar slot
    api.slots.register({
      order: config.slotOrder,
      slots: {
        sidebar_content: () => {
          console.log("[model-sidebar] sidebar_content render called, state:", getState().kind);
          const theme = (api.theme.current as TextTheme) || {
            textPrimary: "#ffffff",
            textSecondary: "#aaaaaa",
            textMuted: "#666666",
            accent: "#5fafff",
            border: "#444444",
            error: "#ff5f5f",
            success: "#5fffaf",
          };
          return renderSidebar(theme, getState(), getCollapsed(), onToggle);
        },
      },
    });
  },
};

export default plugin;
