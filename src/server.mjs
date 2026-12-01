import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  collectAllTrackerData,
  readCustomTasks,
  writeCustomTasks,
} from './collector.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_URI = 'ui://task-tracker/app.html';
const INLINE_URI = 'ui://task-tracker/inline.html';

function parseArg(prefix, fallback) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const dataDir = parseArg('--data-dir=', path.join(os.homedir(), '.gemini', 'config', 'plugin-data', 'task-tracker'));
const appHtmlPath = process.env.TASK_TRACKER_APP_HTML || path.join(__dirname, '..', 'dist', 'app.html');
const inlineHtmlPath = process.env.TASK_TRACKER_INLINE_HTML || path.join(__dirname, '..', 'dist', 'inline.html');

function getWorkspaceDirs() {
  const dirs = [];
  if (process.env.TASK_TRACKER_WORKSPACES) {
    dirs.push(...process.env.TASK_TRACKER_WORKSPACES.split(':').filter(Boolean));
  } else if (process.cwd() && process.cwd() !== '/') {
    dirs.push(process.cwd());
  }
  return dirs;
}

const server = new McpServer({
  name: 'antigravity-task-tracker',
  version: '0.1.0',
});

server.registerResource(
  'task-tracker-ui',
  APP_URI,
  {
    title: 'Task Tracker',
    description: 'Live task tracker UI for Antigravity side pane and sidebar.',
    mimeType: 'text/html;profile=mcp-app',
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async () => {
    const html = fs.readFileSync(appHtmlPath, 'utf8');
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: 'text/html;profile=mcp-app',
          text: html,
        },
      ],
    };
  },
);

server.registerResource(
  'task-tracker-inline-ui',
  INLINE_URI,
  {
    title: 'Task Status Inline Card',
    description: 'Compact collapsible inline chat card showing live AI task progress.',
    mimeType: 'text/html;profile=mcp-app',
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async () => {
    const html = fs.readFileSync(inlineHtmlPath, 'utf8');
    return {
      contents: [
        {
          uri: INLINE_URI,
          mimeType: 'text/html;profile=mcp-app',
          text: html,
        },
      ],
    };
  },
);

server.registerTool(
  'show_task_status',
  {
    title: 'Show inline task status',
    description: 'Render a compact, collapsible live task status bar inline inside the chat stream.',
    inputSchema: {},
    _meta: {
      ui: {
        resourceUri: INLINE_URI,
      },
    },
  },
  async () => {
    const data = collectAllTrackerData({ dataDir, workspaceDirs: getWorkspaceDirs() });
    const run = data.runs[0];
    const summaryText = run
      ? `${run.title}: ${run.doneCount}/${run.total} done (${run.progress}%)`
      : `Task Status: ${data.summary.done}/${data.summary.total} done (${data.summary.percent}%)`;
    return {
      content: [{ type: 'text', text: summaryText }],
      structuredContent: data,
    };
  },
);

server.registerTool(
  'open_task_tracker',
  {
    title: 'Task Tracker',
    description: 'Open the live Antigravity Task Tracker showing running AI steps, workspace plans, and custom tasks.',
    inputSchema: {},
    _meta: {
      ui: {
        resourceUri: APP_URI,
      },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'Task Tracker' },
          { type: 'global', title: 'Task Tracker' },
        ],
      },
    },
  },
  async () => {
    const data = collectAllTrackerData({ dataDir, workspaceDirs: getWorkspaceDirs() });
    return {
      content: [
        {
          type: 'text',
          text: `Task Tracker: ${data.summary.done}/${data.summary.total} done (${data.summary.percent}%), ${data.summary.inProgress} in progress.`,
        },
      ],
      structuredContent: data,
    };
  },
);

server.registerTool(
  'get_tracker_data',
  {
    title: 'Refresh tracker data',
    description: 'App-only tool that returns fresh live steps, workspace plans, and custom tasks.',
    inputSchema: {},
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async () => {
    const data = collectAllTrackerData({ dataDir, workspaceDirs: getWorkspaceDirs() });
    return {
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: data,
    };
  },
);

server.registerTool(
  'add_task',
  {
    title: 'Add custom task',
    description: 'App-only tool to create a custom task.',
    inputSchema: {
      title: z.string().min(1).max(200),
      priority: z.enum(['high', 'medium', 'low']).optional(),
      status: z.enum(['todo', 'in_progress', 'done']).optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ title, priority = 'medium', status = 'todo' }) => {
    const tasks = readCustomTasks(dataDir);
    const task = {
      id: `custom:${Date.now()}`,
      title: title.trim(),
      status,
      priority,
      progress: status === 'done' ? 100 : status === 'in_progress' ? 50 : 0,
      type: 'custom',
      source: 'manual',
      updatedAt: new Date().toISOString(),
    };
    tasks.unshift(task);
    writeCustomTasks(dataDir, tasks);
    const data = collectAllTrackerData({ dataDir, workspaceDirs: getWorkspaceDirs() });
    return {
      content: [{ type: 'text', text: 'added' }],
      structuredContent: data,
    };
  },
);

server.registerTool(
  'update_task',
  {
    title: 'Update custom task',
    description: 'App-only tool to update a custom task status or delete it.',
    inputSchema: {
      id: z.string().min(1),
      status: z.enum(['todo', 'in_progress', 'done']).optional(),
      remove: z.boolean().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ id, status, remove }) => {
    let tasks = readCustomTasks(dataDir);
    if (remove) {
      tasks = tasks.filter((t) => t.id !== id);
    } else {
      tasks = tasks.map((t) => {
        if (t.id !== id) return t;
        const nextStatus = status ?? t.status;
        return {
          ...t,
          status: nextStatus,
          progress: nextStatus === 'done' ? 100 : nextStatus === 'in_progress' ? 50 : 0,
          updatedAt: new Date().toISOString(),
        };
      });
    }
    writeCustomTasks(dataDir, tasks);
    const data = collectAllTrackerData({ dataDir, workspaceDirs: getWorkspaceDirs() });
    return {
      content: [{ type: 'text', text: 'updated' }],
      structuredContent: data,
    };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
