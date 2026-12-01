# Antigravity Task Tracker

A live task tracker MCP App plugin for **Google Antigravity** (Desktop 2.0). It watches your active AI `update_steps` checklists, workspace markdown plans, and custom tasks, and renders them across three native Antigravity surfaces:

- **Left Sidebar (`global`)**: full-page table with type/status filters, search, priority labels, and overall workspace progress.
- **Right Side Pane (`aux_pane`)**: compact live progress panel pinned beside your chat.
- **Inline Chat Card (`show_task_status`)**: collapsible single-row status bar that auto-resizes inline inside a conversation.

![Task Tracker Overview](docs/screenshots/overview.png)

### Inline Chat Card (Collapsed & Expanded)

![Inline Chat Card](docs/screenshots/inline-card.png)

## Requirements

- **Google Antigravity** (Desktop 2.0)
- **Node.js 18+** (uses built-in `node:test` and ES modules)

## Installation

### 1. Clone and build

```bash
git clone https://github.com/hary-devops/antigravity-task-tracker.git
cd antigravity-task-tracker
npm install
npm run build
```

### 2. Link into Antigravity plugins

Antigravity automatically discovers plugins placed under `~/.gemini/config/plugins/`:

```bash
mkdir -p ~/.gemini/config/plugins
ln -s "$(pwd)" ~/.gemini/config/plugins/task-tracker
```

No restart is required. If Antigravity was already running and the new panel doesn't appear right away, reload the window once or refresh MCP servers from **Settings → MCP Servers**.

## Usage

### Left Sidebar (Full Table)
Click **Task Tracker** in the left sidebar to view all tasks across:
- **Tasks (Live AI)**: automatically parsed from `~/.gemini/antigravity/brain/*/.system_generated/logs/transcript.jsonl` (`update_steps` tool calls) and refreshed every 3 seconds.
- **Plans (`.md`)**: `- [ ]` / `- [x]` checkboxes found in `plans/`, `docs/plans/`, and `docs/superpowers/plans/`.
- **Custom**: manual tasks created via **`+ New`** and persisted in `${PLUGIN_DATA}/tasks.json`. Click any custom task's status pill to cycle `To Do` -> `In Progress` -> `Done`.

### Right Side Pane (Compact Live View)
Open the right Auxiliary Pane and click **`+` -> Task Tracker** to keep a compact live checklist pinned beside your active chat.

### Inline Chat Card
Ask the agent *"show task status"* (or invoke the `show_task_status` MCP tool) in any conversation to drop a collapsible status bar inline in the chat stream. Click **`Details`** to expand or hide individual steps.

## Configuration

Optional environment variables (can be added under `mcpServers.tracker.env` in `mcp_config.json`):

| Variable | Description |
| --- | --- |
| `TASK_TRACKER_WORKSPACES` | Colon-separated list of workspace paths to scan for markdown plans (defaults to the server's `cwd`). |
| `TASK_TRACKER_APP_HTML` | Custom path to `app.html` for fast UI iteration without rebuilding. |
| `TASK_TRACKER_INLINE_HTML` | Custom path to `inline.html` for fast UI iteration. |

## Development

```bash
# Run collector & parser unit tests
npm test

# Rebuild single-file CSP-safe UI bundles (dist/app.html & dist/inline.html)
npm run build
```

If you edit `src/server.mjs` while Antigravity is running, restart the `task-tracker_tracker` server in **Settings -> MCP Servers** so the updated binary is picked up.

## Uninstall

Remove the symlink from Antigravity's plugins folder:

```bash
rm ~/.gemini/config/plugins/task-tracker
```

## License

[MIT](LICENSE)
