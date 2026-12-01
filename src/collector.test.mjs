import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  extractConversationTitle,
  parseTranscriptSteps,
  parseMarkdownTasks,
  buildTrackerSummary,
  readCustomTasks,
  writeCustomTasks,
  collectAllTrackerData,
} from './collector.mjs';

test('extractConversationTitle unwraps USER_REQUEST and truncates long text', () => {
  const short = extractConversationTitle('<USER_REQUEST>\nScale header smaller\n</USER_REQUEST>');
  assert.equal(short, 'Scale header smaller');

  const long = extractConversationTitle(`<USER_REQUEST>\n${'a'.repeat(80)}\n</USER_REQUEST>`);
  assert.equal(long.length, 64);
  assert.ok(long.endsWith('...'));
});

test('parseTranscriptSteps parses latest JSON-stringified update_steps call', () => {
  const line1 = JSON.stringify({
    type: 'USER_INPUT',
    content: '<USER_REQUEST>\nBuild tracker plugin\n</USER_REQUEST>',
    created_at: '2026-12-01T08:00:00Z',
  });
  const line2 = JSON.stringify({
    type: 'PLANNER_RESPONSE',
    created_at: '2026-12-01T08:01:00Z',
    tool_calls: [
      {
        name: 'update_steps',
        args: {
          steps: JSON.stringify([
            { title: 'Step 1', status: 'in_progress' },
            { title: 'Step 2', status: 'pending' },
          ]),
        },
      },
    ],
  });
  const line3 = JSON.stringify({
    type: 'PLANNER_RESPONSE',
    created_at: '2026-12-01T08:02:00Z',
    tool_calls: [
      {
        name: 'update_steps',
        args: {
          steps: JSON.stringify([
            { title: 'Step 1', status: 'done' },
            { title: 'Step 2', status: 'in_progress' },
          ]),
        },
      },
    ],
  });

  const parsed = parseTranscriptSteps([line1, line2, line3].join('\n'), 'conv-12345678');
  assert.ok(parsed);
  assert.equal(parsed.title, 'Build tracker plugin');
  assert.equal(parsed.doneCount, 1);
  assert.equal(parsed.total, 2);
  assert.equal(parsed.progress, 50);
  assert.equal(parsed.running, true);
  assert.equal(parsed.steps[0].status, 'done');
  assert.equal(parsed.steps[1].status, 'in_progress');
});

test('parseMarkdownTasks extracts checked and unchecked items', () => {
  const md = [
    '# Plan',
    '- [x] Write collector',
    '- [ ] Bundle UI',
    '* [X] Add tests',
    'Regular text line',
  ].join('\n');

  const tasks = parseMarkdownTasks(md, 'plans/tracker.md');
  assert.equal(tasks.length, 3);
  assert.equal(tasks[0].status, 'done');
  assert.equal(tasks[1].status, 'todo');
  assert.equal(tasks[2].status, 'done');
  assert.equal(tasks[1].source, 'plans/tracker.md');
});

test('buildTrackerSummary calculates counts and percentage', () => {
  const summary = buildTrackerSummary([
    { status: 'done' },
    { status: 'done' },
    { status: 'in_progress' },
    { status: 'todo' },
  ]);
  assert.deepEqual(summary, { total: 4, done: 2, inProgress: 1, todo: 1, percent: 50 });
  assert.deepEqual(buildTrackerSummary([]), { total: 0, done: 0, inProgress: 0, todo: 0, percent: 0 });
});

test('custom tasks persist and merge in collectAllTrackerData', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tracker-test-'));
  try {
    writeCustomTasks(tmp, [
      { id: 'c1', title: 'Review PR #689', status: 'todo', priority: 'high', progress: 0 },
    ]);
    assert.equal(readCustomTasks(tmp).length, 1);

    const data = collectAllTrackerData({ brainDir: path.join(tmp, 'no-brain'), dataDir: tmp });
    assert.equal(data.items.length, 1);
    assert.equal(data.items[0].editable, true);
    assert.equal(data.summary.todo, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
