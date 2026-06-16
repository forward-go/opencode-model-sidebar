import type { ModelStatus, ModelDisplayInfo, PluginState, PluginConfig } from "./types";
import { DEFAULT_CONFIG } from "./types";

function parseModel(raw: ModelStatus): ModelDisplayInfo {
  return {
    poolName: raw.modelPoolName,
    modelName: raw.modelName,
    displayName: raw.modelPoolName || raw.modelName,
    usageRate: raw.usageRate ?? 0,
    maxWindowTokens: raw.maxWindowTokens ?? 0,
    temperature: raw.generateParam?.temperature ?? 1.0,
    topP: raw.generateParam?.top_p ?? 1.0,
    topK: raw.generateParam?.top_k ?? 40,
    fetchedAt: new Date().toISOString(),
  };
}

export async function fetchModelStatus(config: PluginConfig = DEFAULT_CONFIG): Promise<PluginState> {
  try {
    const res = await fetch(config.apiUrl, {
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }
    const json = await res.json();

    // Handle different response shapes
    let rawModels: ModelStatus[] = [];
    if (Array.isArray(json)) {
      rawModels = json;
    } else if (json.data && Array.isArray(json.data)) {
      rawModels = json.data;
    } else if (json.models && Array.isArray(json.models)) {
      rawModels = json.models;
    } else if (typeof json === "object") {
      // Try to find an array field
      for (const value of Object.values(json)) {
        if (Array.isArray(value) && value.length > 0 && value[0]?.modelName) {
          rawModels = value;
          break;
        }
      }
    }

    const models = rawModels.map(parseModel);
    return {
      kind: "loaded",
      models,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      kind: "error",
      error: err instanceof Error ? err.message : String(err),
      models: [],
      fetchedAt: new Date().toISOString(),
    };
  }
}

export function formatTokens(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(1)}M`;
  }
  if (tokens >= 1_000) {
    return `${(tokens / 1_000).toFixed(0)}K`;
  }
  return String(tokens);
}

/** Usage rate color thresholds */
export function usageColor(rate: number): string {
  if (rate >= 80) return "#ff5f5f"; // red - overloaded
  if (rate >= 60) return "#ffaf5f"; // yellow - high
  if (rate >= 30) return "#5fffaf"; // green - moderate
  return "#5fafff"; // blue - low
}

export function usageBar(rate: number, width: number = 10): string {
  const filled = Math.round((rate / 100) * width);
  return "█".repeat(filled) + "░".repeat(width - filled);
}

export function fingerprint(state: PluginState): string {
  if (state.kind === "loading") return "loading";
  if (state.kind === "error") return `error:${state.error}:${JSON.stringify(state.models)}`;
  return JSON.stringify(state.models);
}
