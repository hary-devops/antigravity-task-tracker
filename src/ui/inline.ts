import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

interface TrackerItem {
  id: string;
  title: string;
  status: 'todo' | 'in_progress' | 'done';
}

interface LiveRun {
  conversationId: string;
  title: string;
  doneCount: number;
  total: number;
  progress: number;
  running: boolean;
  steps: TrackerItem[];
}

interface TrackerData {
  runs: LiveRun[];
  items: TrackerItem[];
  summary: { total: number; done: number; inProgress: number; todo: number; percent: number };
}

const app = new App({ name: 'Task Status Inline', version: '0.1.0' }, {});
const root = document.getElementById('root')!;

let data: TrackerData = {
  runs: [],
  items: [],
  summary: { total: 0, done: 0, inProgress: 0, todo: 0, percent: 0 },
};
let expanded = false;
let syncing = false;

function esc(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function render() {
  const run = data.runs[0];
  const steps = run ? run.steps : data.items.slice(0, 6);
  const doneSteps = steps.filter((s) => s.status === 'done');
  const activeSteps = steps.filter((s) => s.status === 'in_progress');
  const todoSteps = steps.filter((s) => s.status === 'todo');

  const total = run ? run.total : data.summary.total;
  const done = run ? run.doneCount : data.summary.done;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const activePct = total > 0 && activeSteps.length > 0 ? Math.min(100 - pct, Math.max(12, Math.round((activeSteps.length / total) * 100))) : 0;

  const isRunning = activeSteps.length > 0;
  const isAllDone = total > 0 && done === total;
  const stateClass = isRunning ? 'active' : isAllDone ? 'done' : 'idle';
  const statusText = isRunning ? 'In Progress' : isAllDone ? 'Complete' : total > 0 ? 'Pending' : 'Idle';
  const headline = activeSteps[0]?.title ?? todoSteps[0]?.title ?? run?.title ?? 'No active tasks';

  const doneSummaryText = doneSteps.length > 0
    ? `${doneSteps.map((s) => s.title).join(' · ')} (${doneSteps.length} done)`
    : '';

  root.innerHTML = `
    <div class="card ${expanded ? 'expanded' : ''}">
      <div class="header">
        <span class="dot ${stateClass}"></span>
        <div class="mid">
          <span class="status-lbl ${stateClass}">${statusText}</span>
          <span class="task-title" title="${esc(headline)}">${esc(headline)}</span>
        </div>
        <div class="prog">
          <div class="track">
            <div class="fill-done" style="width:${pct}%"></div>
            <div class="fill-active" style="width:${activePct}%"></div>
          </div>
          <span class="pct ${isAllDone ? 'done' : ''}">${expanded ? `${pct}%` : `${done}/${total} (${pct}%)`}</span>
        </div>
        <button id="toggleBtn" class="toggle-btn" type="button">${expanded ? 'Hide ▴' : 'Details ▾'}</button>
      </div>
      ${expanded ? `
        <div class="body">
          ${doneSteps.length > 0 ? `
            <div class="row done">
              <span class="row-icon done">✓</span>
              <span class="row-text" title="${esc(doneSummaryText)}">${esc(doneSummaryText)}</span>
              <span class="row-badge done">Done</span>
            </div>
          ` : ''}
          ${activeSteps.map((s) => `
            <div class="row in_progress">
              <span class="row-icon in_progress">●</span>
              <span class="row-text" title="${esc(s.title)}">${esc(s.title)}</span>
              <span class="row-badge in_progress">Running</span>
            </div>
          `).join('')}
          ${todoSteps.map((s) => `
            <div class="row todo">
              <span class="row-icon todo">●</span>
              <span class="row-text" title="${esc(s.title)}">${esc(s.title)}</span>
              <span class="row-badge todo">To Do</span>
            </div>
          `).join('')}
        </div>
        <div class="footer">
          <span>Live · synced from transcript.jsonl every 3s</span>
          <button id="refreshBtn" class="refresh-btn" type="button">${syncing ? 'Syncing...' : '↻ Refresh'}</button>
        </div>
      ` : ''}
    </div>
  `;

  const toggleBtn = document.getElementById('toggleBtn');
  if (toggleBtn) {
    toggleBtn.onclick = () => {
      expanded = !expanded;
      render();
    };
  }

  const refreshBtn = document.getElementById('refreshBtn');
  if (refreshBtn) refreshBtn.onclick = () => void pollData();
}

async function pollData() {
  if (syncing) return;
  syncing = true;
  try {
    const res = await app.callServerTool({ name: 'get_tracker_data', arguments: {} });
    if (res?.structuredContent) {
      data = res.structuredContent as unknown as TrackerData;
      render();
    }
  } catch {
    // Ignore transient poll errors.
  } finally {
    syncing = false;
  }
}

app.ontoolresult = (result) => {
  if (result?.structuredContent) {
    data = result.structuredContent as unknown as TrackerData;
    render();
  }
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

async function init() {
  await app.connect();
  const ctx = app.getHostContext();
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  render();
  void pollData();
  setInterval(() => void pollData(), 3000);
}

void init();
