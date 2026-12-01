# antigravity-task-tracker

Local Antigravity MCP App plugin that renders a live **Task Tracker** in both the **Right Side Pane (`aux_pane`)** and **Left Sidebar (`global`)**.

## Features
- **Live AI Steps**: automatically reads `update_steps` checklists from `~/.gemini/antigravity/brain/*/.system_generated/logs/transcript.jsonl` and refreshes every 3 seconds.
- **Workspace Plans**: parses `- [ ]` / `- [x]` markdown checklists in `plans/`, `docs/plans/`, and `docs/superpowers/plans/`.
- **Custom Tasks**: add and cycle status (`To Do` → `In Progress` → `Done`) directly in the UI, persisted to `${PLUGIN_DATA}/tasks.json`.

## Setup
```bash
npm install
npm run build
npm test
ln -s "$(pwd)" ~/.gemini/config/plugins/task-tracker
```
