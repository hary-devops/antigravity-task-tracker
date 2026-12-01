import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

interface TrackerItem {
  id: string;
  title: string;
  status: 'todo' | 'in_progress' | 'done';
  priority: 'high' | 'medium' | 'low';
  progress: number;
  type: 'live' | 'plan' | 'custom';
  source: string;
  conversationTitle?: string;
  updatedAt?: string | null;
  editable?: boolean;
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
  updatedAt: string;
}

const app = new App({ name: 'Task Tracker', version: '0.1.0' }, {});
const root = document.getElementById('root')!;

let data: TrackerData = {
  runs: [],
  items: [],
  summary: { total: 0, done: 0, inProgress: 0, todo: 0, percent: 0 },
  updatedAt: '',
};
let activeType: 'all' | 'live' | 'plan' | 'custom' = 'all';
let statusFilter: 'all' | 'todo' | 'in_progress' | 'done' = 'all';
let searchQuery = '';
let adding = false;
let refreshing = false;

function esc(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function statusLabel(s: TrackerItem['status']): string {
  if (s === 'in_progress') return 'In Progress';
  if (s === 'done') return 'Done';
  return 'To Do';
}

function nextStatus(s: TrackerItem['status']): TrackerItem['status'] {
  if (s === 'todo') return 'in_progress';
  if (s === 'in_progress') return 'done';
  return 'todo';
}

function prioLabel(p: TrackerItem['priority']): string {
  return p === 'high' ? 'High' : p === 'low' ? 'Low' : 'Medium';
}

function filteredItems(): TrackerItem[] {
  const q = searchQuery.trim().toLowerCase();
  return data.items.filter((item) => {
    if (activeType !== 'all' && item.type !== activeType) return false;
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (q && !item.title.toLowerCase().includes(q) && !item.source.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });
}

function render() {
  const items = filteredItems();
  const s = data.summary;
  const activeRun = data.runs[0];
  const liveCount = data.items.filter((i) => i.type === 'live').length;
  const planCount = data.items.filter((i) => i.type === 'plan').length;
  const customCount = data.items.filter((i) => i.type === 'custom').length;
  const donePct = s.total ? Math.round((s.done / s.total) * 100) : 0;
  const activePct = s.total ? Math.round((s.inProgress / s.total) * 100) : 0;

  const activeRunPct = activeRun ? activeRun.progress : donePct;
  const activeRunText = activeRun
    ? `${activeRun.progress}% · ${activeRun.doneCount}/${activeRun.total} done`
    : `${s.percent}% · ${s.done}/${s.total} done`;

  root.innerHTML = `
    <div class="layout">
      <aside class="sidebar">
        <div class="sb-heading">TRACKERS</div>
        <div class="sb-section">
          <div class="sb-label">TYPES</div>
          <button class="sb-btn ${activeType === 'all' ? 'active' : ''}" data-type="all"><span>All Items</span><span class="cnt">${s.total}</span></button>
          <button class="sb-btn ${activeType === 'live' ? 'active' : ''}" data-type="live"><span>Tasks (Live AI)</span><span class="cnt">${liveCount}</span></button>
          <button class="sb-btn ${activeType === 'plan' ? 'active' : ''}" data-type="plan"><span>Plans (.md)</span><span class="cnt">${planCount}</span></button>
          <button class="sb-btn ${activeType === 'custom' ? 'active' : ''}" data-type="custom"><span>Custom</span><span class="cnt">${customCount}</span></button>
        </div>
        <div class="sb-section">
          <div class="sb-label">VIEWS</div>
          <button class="sb-btn ${statusFilter === 'in_progress' ? 'active' : ''}" data-status="in_progress"><span>● In Progress</span><span class="cnt">${s.inProgress}</span></button>
          <button class="sb-btn ${statusFilter === 'todo' ? 'active' : ''}" data-status="todo"><span>○ To Do</span><span class="cnt">${s.todo}</span></button>
          <button class="sb-btn ${statusFilter === 'done' ? 'active' : ''}" data-status="done"><span>✓ Done</span><span class="cnt">${s.done}</span></button>
        </div>
        <div class="sb-footer">
          <div class="sb-footer-row"><span>Workspace Total</span><span class="sb-footer-pct">${s.percent}%</span></div>
          <div class="bar-track">
            <div class="bar-done" style="width:${donePct}%"></div>
            <div class="bar-active" style="width:${activePct}%"></div>
          </div>
        </div>
      </aside>

      <div class="main">
        <header class="topbar">
          <div class="topbar-left">
            <h1 class="title">Task Tracker</h1>
            <span class="live-pill ${s.inProgress > 0 ? '' : 'idle'}">
              <span class="dot"></span>
              ${s.inProgress > 0 ? `${s.inProgress} Running` : 'Idle'}
            </span>
            <input id="searchInput" class="search" type="search" placeholder="Search tasks, files..." value="${esc(searchQuery)}" />
          </div>
          <div class="topbar-right">
            <select id="statusSelect" class="ctrl" aria-label="Filter status">
              <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>Status: All</option>
              <option value="in_progress" ${statusFilter === 'in_progress' ? 'selected' : ''}>In Progress</option>
              <option value="todo" ${statusFilter === 'todo' ? 'selected' : ''}>To Do</option>
              <option value="done" ${statusFilter === 'done' ? 'selected' : ''}>Done</option>
            </select>
            <button id="toggleAdd" class="btn btn-primary">+ New</button>
          </div>
        </header>

        ${adding ? `
          <form id="addForm" class="add-form">
            <input id="newTitle" type="text" placeholder="Task title..." required autofocus />
            <select id="newPrio" class="ctrl">
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="low">Low</option>
            </select>
            <button type="submit" class="btn btn-primary">Add</button>
            <button type="button" id="cancelAdd" class="btn">Cancel</button>
          </form>
        ` : ''}

        <section class="compact-summary">
          <div class="summary-row">
            <span>${activeRun ? esc(activeRun.title) : 'Current Progress'}</span>
            <span class="summary-pct">${activeRunText}</span>
          </div>
          <div class="bar-track">
            <div class="bar-done" style="width:${activeRunPct}%"></div>
            <div class="bar-active" style="width:${activeRun?.running ? Math.min(20, 100 - activeRunPct) : 0}%"></div>
          </div>
          <div class="stat-chips">
            <div class="stat-chip active">${s.inProgress} Active</div>
            <div class="stat-chip todo">${s.todo} Next</div>
            <div class="stat-chip done">${s.done} Done</div>
          </div>
        </section>

        <div class="scroll-body">
          <div class="table-wrap">
            ${items.length === 0 ? `<div class="empty">No matching tasks yet. Ask the AI to start a multi-step task or click <strong>+ New</strong>.</div>` : `
              <table>
                <thead>
                  <tr>
                    <th class="col-title">TITLE</th>
                    <th class="col-status">STATUS</th>
                    <th class="col-prio">PRIORITY</th>
                    <th class="col-prog">PROGRESS</th>
                    <th class="col-src">SOURCE</th>
                  </tr>
                </thead>
                <tbody>
                  ${items.map((item) => `
                    <tr class="${item.status === 'in_progress' ? 'row-active' : ''}">
                      <td class="${item.status === 'done' ? 'done-title' : ''}" title="${esc(item.title)}">${esc(item.title)}</td>
                      <td>
                        <span class="pill ${item.status} ${item.editable ? 'clickable' : ''}" ${item.editable ? `data-cycle="${esc(item.id)}" data-cur="${item.status}" title="Click to cycle status"` : ''}>
                          ${statusLabel(item.status)}
                        </span>
                      </td>
                      <td class="prio-${item.priority}">${prioLabel(item.priority)}</td>
                      <td class="${item.status === 'done' ? 'prio-done' : ''}">${item.progress}%</td>
                      <td class="muted" title="${esc(item.source)}">${esc(item.source)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            `}
          </div>

          <div class="compact-list">
            ${activeRun ? `
              <div>
                <div class="group-lbl">Active Conversation · ${esc(activeRun.title)}</div>
                <div class="card-stack">
                  ${activeRun.steps.map((step) => `
                    <div class="step-card ${step.status}">
                      <span class="step-badge ${step.status}">${step.status === 'done' ? '✓' : step.status === 'in_progress' ? '●' : '○'}</span>
                      <span class="step-title ${step.status === 'done' ? 'done-title' : ''}" title="${esc(step.title)}">${esc(step.title)}</span>
                      <span class="step-badge ${step.status}">${statusLabel(step.status)}</span>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            ${items.filter((i) => i.type !== 'live').length > 0 ? `
              <div>
                <div class="group-lbl">Workspace & Custom Tasks</div>
                <div class="card-stack">
                  ${items.filter((i) => i.type !== 'live').slice(0, 10).map((item) => `
                    <div class="step-card ${item.status}" ${item.editable ? `data-cycle="${esc(item.id)}" data-cur="${item.status}" style="cursor:pointer"` : ''}>
                      <span class="step-badge ${item.status}">${item.status === 'done' ? '✓' : item.status === 'in_progress' ? '●' : '○'}</span>
                      <span class="step-title ${item.status === 'done' ? 'done-title' : ''}" title="${esc(item.title)}">${esc(item.title)}</span>
                      <span class="step-badge ${item.status}">${statusLabel(item.status)}</span>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            ${!activeRun && items.length === 0 ? `<div class="empty">Waiting for AI steps or custom tasks...</div>` : ''}
          </div>
        </div>

        <footer class="footer">
          <span>Auto-synced from transcript.jsonl</span>
          <button id="refreshBtn" class="btn" style="padding:2px 8px">${refreshing ? 'Syncing...' : '↻ Live'}</button>
        </footer>
      </div>
    </div>
  `;

  bindEvents();
}

function bindEvents() {
  root.querySelectorAll<HTMLButtonElement>('[data-type]').forEach((btn) => {
    btn.onclick = () => {
      activeType = btn.dataset.type as typeof activeType;
      statusFilter = 'all';
      render();
    };
  });

  root.querySelectorAll<HTMLButtonElement>('[data-status]').forEach((btn) => {
    btn.onclick = () => {
      const next = btn.dataset.status as typeof statusFilter;
      statusFilter = statusFilter === next ? 'all' : next;
      render();
    };
  });

  const searchEl = document.getElementById('searchInput') as HTMLInputElement | null;
  if (searchEl) {
    searchEl.oninput = () => {
      searchQuery = searchEl.value;
      const pos = searchEl.selectionStart ?? searchQuery.length;
      render();
      const refocused = document.getElementById('searchInput') as HTMLInputElement | null;
      refocused?.focus();
      refocused?.setSelectionRange(pos, pos);
    };
  }

  const statusSel = document.getElementById('statusSelect') as HTMLSelectElement | null;
  if (statusSel) {
    statusSel.onchange = () => {
      statusFilter = statusSel.value as typeof statusFilter;
      render();
    };
  }

  const toggleAdd = document.getElementById('toggleAdd');
  if (toggleAdd) toggleAdd.onclick = () => { adding = !adding; render(); };

  const cancelAdd = document.getElementById('cancelAdd');
  if (cancelAdd) cancelAdd.onclick = () => { adding = false; render(); };

  const addForm = document.getElementById('addForm') as HTMLFormElement | null;
  if (addForm) {
    addForm.onsubmit = async (e) => {
      e.preventDefault();
      const titleInput = document.getElementById('newTitle') as HTMLInputElement;
      const prioInput = document.getElementById('newPrio') as HTMLSelectElement;
      const title = titleInput.value.trim();
      if (!title) return;
      adding = false;
      const res = await app.callServerTool({
        name: 'add_task',
        arguments: { title, priority: prioInput.value },
      });
      if (res?.structuredContent) data = res.structuredContent as unknown as TrackerData;
      render();
    };
  }

  root.querySelectorAll<HTMLElement>('[data-cycle]').forEach((el) => {
    el.onclick = async () => {
      const id = el.dataset.cycle!;
      const cur = el.dataset.cur as TrackerItem['status'];
      const res = await app.callServerTool({
        name: 'update_task',
        arguments: { id, status: nextStatus(cur) },
      });
      if (res?.structuredContent) data = res.structuredContent as unknown as TrackerData;
      render();
    };
  });

  const refreshBtn = document.getElementById('refreshBtn');
  if (refreshBtn) refreshBtn.onclick = () => void pollData();
}

async function pollData() {
  if (refreshing) return;
  refreshing = true;
  try {
    const res = await app.callServerTool({ name: 'get_tracker_data', arguments: {} });
    if (res?.structuredContent) {
      data = res.structuredContent as unknown as TrackerData;
      render();
    }
  } catch {
    // Ignore transient poll errors.
  } finally {
    refreshing = false;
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
  setInterval(() => {
    if (!adding) void pollData();
  }, 3000);
}

void init();
