/** Model status data from the API */
export interface ModelStatus {
  modelPoolName: string;
  modelName: string;
  usageRate: number;
  maxWindowTokens: number;
  generateParam: GenerateParam;
}

export interface GenerateParam {
  temperature?: number;
  top_p?: number;
  top_k?: number;
}

/** Parsed and normalized model info for display */
export interface ModelDisplayInfo {
  poolName: string;
  modelName: string;
  displayName: string;
  usageRate: number;
  maxWindowTokens: number;
  temperature: number;
  topP: number;
  topK: number;
  /** ISO timestamp of when data was last fetched */
  fetchedAt: string;
}

/** Runtime state of the plugin */
export type PluginState =
  | { kind: "loading" }
  | { kind: "loaded"; models: ModelDisplayInfo[]; fetchedAt: string }
  | { kind: "error"; error: string; models: ModelDisplayInfo[]; fetchedAt: string };

/** Plugin configuration */
export interface PluginConfig {
  /** API endpoint URL to fetch model status */
  apiUrl: string;
  /** Polling interval in milliseconds (default: 30000 = 30s) */
  pollIntervalMs: number;
  /** Sidebar slot order (lower = higher position) */
  slotOrder: number;
  /** Whether the section is collapsed by default */
  defaultCollapsed: boolean;
}

export const DEFAULT_CONFIG: PluginConfig = {
  apiUrl: "http://localhost:8080/api/model/status",
  pollIntervalMs: 30000,
  slotOrder: 20,
  defaultCollapsed: false,
};

/** Config file paths to search (first found wins) */
export const CONFIG_PATHS = [
  `${process.env.HOME}/.config/opencode/model-sidebar.json`,
];
