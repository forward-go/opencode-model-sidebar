# opencode-model-sidebar

OpenCode TUI sidebar plugin that displays AI model status information — including usage rates, context window sizes, and generation parameters (temperature, top_p, top_k) — fetched from a configurable API endpoint.

## Features

- Real-time model status display in the OpenCode TUI sidebar
- Color-coded usage rate bars (blue → green → yellow → red)
- Context window size display (e.g., "150K tokens")
- Generation parameters (temperature, top_p, top_k)
- Configurable poll interval and API endpoint
- Collapsible sidebar section
- Fingerprint-based render optimization (only re-renders when data changes)

## Installation

### 1. Install bun and build

```bash
curl -fsSL https://bun.sh/install | bash
source ~/.bashrc

cd ~/opencode-model-sidebar
bun install
bun run build:all
```

### 2. Install plugin via opencode CLI (recommended)

```bash
opencode plugin /home/xiao/opencode-model-sidebar --global
```

This automatically adds the plugin to `~/.config/opencode/tui.json`. **TUI plugins must be configured in `tui.json`, not `opencode.json`.**

Or manually edit `~/.config/opencode/tui.json`:

```json
{
  "plugin": ["/home/xiao/opencode-model-sidebar"]
}
```

Replace `/home/xiao/opencode-model-sidebar` with the actual path to this repo on your machine.

### 3. Launch OpenCode

```bash
opencode
```

The plugin will load automatically and display model status in the TUI sidebar.

## Configuration

Create `~/.config/opencode/model-sidebar.json`:

```json
{
  "apiUrl": "http://your-api-host/api/model/status",
  "pollIntervalMs": 10000,
  "slotOrder": 20,
  "defaultCollapsed": false
}
```

### Configuration Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `apiUrl` | string | `http://localhost:8080/api/model/status` | API endpoint for model status data |
| `pollIntervalMs` | number | `30000` | How often to poll the API (milliseconds) |
| `slotOrder` | number | `20` | Sidebar slot order (lower = higher position) |
| `defaultCollapsed` | boolean | `false` | Whether the section starts collapsed |

## Expected API Response Format

The plugin expects a JSON response with model data in one of these shapes:

**Array directly:**
```json
[
  {
    "modelPoolName": "DeepSeek-V4-Flash",
    "modelName": "deepseek-v4-flash",
    "usageRate": 28,
    "maxWindowTokens": 150000,
    "generateParam": {
      "temperature": 1.0,
      "top_p": 1.0,
      "top_k": 40
    }
  }
]
```

**Wrapped in `data` or `models`:**
```json
{
  "data": [...]
}
```

## Build

```bash
bun run build:all
```

## Development

```bash
# Watch mode
bun --watch build src/render.ts --outfile dist/tui.js --target bun --format esm \
  --external @opencode-ai/plugin --external @opencode-ai/sdk \
  --external @opentui/core --external @opentui/solid --external solid-js
```

## Architecture

```
src/
  index.ts    # Server-side plugin entry (minimal stub)
  render.ts   # TUI renderer — registers sidebar_content slot
  api.ts      # API fetch, parse, and formatting utilities
  types.ts    # TypeScript types and default configuration
```

The plugin follows the dual-entry pattern used by `opencode-agents-sidebar`:
- `src/index.ts` → server entry (exported as `"."`)
- `src/render.ts` → TUI entry (exported as `"./tui"`)
