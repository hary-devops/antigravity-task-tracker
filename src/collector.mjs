import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const STEP_STATUS_MAP = {
  done: 'done',
  in_progress: 'in_progress',
  pending: 'todo',
  skipped: 'done',
  failed: 'todo',
};

/**
 * Safely parse a value that may already be an object/array or a JSON-encoded string.
 */
function parseMaybeJson(val) {
  if (typeof val !== 'string') return val;
  try {
    return JSON.parse(val);
  } catch {
    return val;
  }
}

/**
 * Extract the first short user request label from a transcript USER_INPUT line.
 */
export function extractConversationTitle(content) {
  if (typeof content !== 'string') return '';
  const match = content.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/);
  const raw = (match ? match[1] : content).replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  return raw.length > 64 ? `${raw.slice(0, 61)}...` : raw;
}

/**
 * Parse a transcript.jsonl string and return the latest update_steps list plus metadata.
 */
export function parseTranscriptSteps(jsonlText, conversationId = 'unknown') {
  if (!jsonlText) return null;
  let title = '';
  let latestSteps = null;
  let updatedAt = null;

  for (const line of jsonlText.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let entry;
    try {
      entry = JSON.parse(trimmed);
    } catch {
      continue;
    }

    if (!title && entry.type === 'USER_INPUT' && entry.content) {
      title = extractConversationTitle(entry.content);
    }

    if (Array.isArray(entry.tool_calls)) {
      for (const tc of entry.tool_calls) {
        if (tc?.name !== 'update_steps') continue;
        const parsedSteps = parseMaybeJson(tc.args?.steps);
        if (Array.isArray(parsedSteps) && parsedSteps.length > 0) {
          latestSteps = parsedSteps
            .filter((s) => s && typeof s.title === 'string')
            .map((s, idx) => ({
              id: `live:${conversationId}:${idx}`,
              title: s.title.trim(),
              status: STEP_STATUS_MAP[s.status] ?? 'todo',
              rawStatus: s.status ?? 'pending',
              priority: s.status === 'in_progress' ? 'high' : 'medium',
              type: 'live',
              source: `live / ${conversationId.slice(0, 8)}`,
              conversationId,
              conversationTitle: title || conversationId.slice(0, 8),
              updatedAt: entry.created_at ?? null,
              editable: false,
            }));
          updatedAt = entry.created_at ?? updatedAt;
        }
      }
    }
  }

  if (!latestSteps || latestSteps.length === 0) return null;

  const doneCount = latestSteps.filter((s) => s.status === 'done').length;
  const total = latestSteps.length;
  const progress = Math.round((doneCount / total) * 100);
  const hasActive = latestSteps.some((s) => s.status === 'in_progress');

  return {
    conversationId,
    title: title || conversationId.slice(0, 8),
    updatedAt,
    doneCount,
    total,
    progress,
    running: hasActive,
    steps: latestSteps.map((s) => ({
      ...s,
      conversationTitle: title || conversationId.slice(0, 8),
      progress: s.status === 'done' ? 100 : s.status === 'in_progress' ? progress : 0,
    })),
  };
}

/**
 * Parse markdown checkbox items (- [ ] / - [x]) into tracker tasks.
 */
export function parseMarkdownTasks(markdownText, sourceLabel = 'plan.md', updatedAt = null) {
  if (!markdownText) return [];
  const items = [];
  const lines = markdownText.split('\n');
  lines.forEach((line, idx) => {
    const match = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.+)$/);
    if (!match) return;
    const checked = match[1].toLowerCase() === 'x';
    const title = match[2].trim();
    if (!title) return;
    items.push({
      id: `md:${sourceLabel}:${idx}`,
      title,
      status: checked ? 'done' : 'todo',
      priority: 'medium',
      progress: checked ? 100 : 0,
      type: 'plan',
      source: sourceLabel,
      updatedAt,
      editable: false,
    });
  });
  return items;
}

/**
 * Scan ~/.gemini/antigravity/brain for recent conversations containing update_steps.
 */
export function collectLiveRuns(brainDir = path.join(os.homedir(), '.gemini', 'antigravity', 'brain'), maxConversations = 12) {
  if (!fs.existsSync(brainDir)) return [];
  const candidates = [];
  let entries;
  try {
    entries = fs.readdirSync(brainDir, { withFileTypes: true });
  } catch {
    return [];
  }

  for (const dirent of entries) {
    if (!dirent.isDirectory()) continue;
    const transcriptPath = path.join(brainDir, dirent.name, '.system_generated', 'logs', 'transcript.jsonl');
    try {
      const stat = fs.statSync(transcriptPath);
      candidates.push({ id: dirent.name, transcriptPath, mtimeMs: stat.mtimeMs });
    } catch {
      // No transcript in this brain folder.
    }
  }

  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const runs = [];
  for (const c of candidates) {
    if (runs.length >= maxConversations) break;
    try {
      const text = fs.readFileSync(c.transcriptPath, 'utf8');
      if (!text.includes('update_steps')) continue;
      const parsed = parseTranscriptSteps(text, c.id);
      if (parsed) {
        if (!parsed.updatedAt) parsed.updatedAt = new Date(c.mtimeMs).toISOString();
        runs.push(parsed);
      }
    } catch {
      // Skip unreadable transcripts.
    }
  }
  return runs;
}

/**
 * Scan workspace plan directories for markdown checklists.
 */
export function collectWorkspacePlans(workspaceDirs = []) {
  const planRelDirs = ['plans', 'docs/plans', 'docs/superpowers/plans'];
  const items = [];
  for (const ws of workspaceDirs) {
    if (!ws || !fs.existsSync(ws)) continue;
    for (const rel of planRelDirs) {
      const dir = path.join(ws, rel);
      if (!fs.existsSync(dir)) continue;
      let files;
      try {
        files = fs.readdirSync(dir).filter((f) => f.endsWith('.md'));
      } catch {
        continue;
      }
      for (const f of files.slice(0, 15)) {
        const full = path.join(dir, f);
        try {
          const stat = fs.statSync(full);
          const md = fs.readFileSync(full, 'utf8');
          items.push(...parseMarkdownTasks(md, `${rel}/${f}`, stat.mtime.toISOString()));
        } catch {
          // Skip unreadable plan files.
        }
      }
    }
  }
  return items;
}

/**
 * Read custom tasks stored in `${dataDir}/tasks.json`.
 */
export function readCustomTasks(dataDir) {
  if (!dataDir) return [];
  const file = path.join(dataDir, 'tasks.json');
  if (!fs.existsSync(file)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

/**
 * Persist custom tasks to `${dataDir}/tasks.json`.
 */
export function writeCustomTasks(dataDir, tasks) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, 'tasks.json');
  fs.writeFileSync(file, JSON.stringify(tasks, null, 2), 'utf8');
}

/**
 * Build overall summary stats from a flat item list.
 */
export function buildTrackerSummary(items) {
  const total = items.length;
  const done = items.filter((i) => i.status === 'done').length;
  const inProgress = items.filter((i) => i.status === 'in_progress').length;
  const todo = total - done - inProgress;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return { total, done, inProgress, todo, percent };
}

/**
 * Collect all tracker data (live runs, workspace plans, custom tasks, summary).
 */
export function collectAllTrackerData({ brainDir, dataDir, workspaceDirs = [] } = {}) {
  const runs = collectLiveRuns(brainDir);
  const liveItems = runs.flatMap((r) => r.steps);
  const planItems = collectWorkspacePlans(workspaceDirs);
  const customItems = readCustomTasks(dataDir).map((t) => ({
    ...t,
    type: t.type || 'custom',
    source: t.source || 'manual',
    editable: true,
  }));

  const items = [...liveItems, ...customItems, ...planItems];
  const summary = buildTrackerSummary(items);
  return {
    runs,
    items,
    summary,
    updatedAt: new Date().toISOString(),
  };
}
