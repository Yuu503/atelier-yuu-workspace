import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {applyActivityLogTask} from '../scripts/activity-log-task-handler.mjs';
import {validateActivityLogIssue} from '../scripts/activity-log-issue-validator.mjs';

const issue = Object.freeze({
  number: 901,
  title: 'Activity Log 更新依頼 - 2026-11-29',
  user: {login: 'Yuu503'},
  type: null,
  labels: [{name: 'activity-log'}, {name: 'automated'}],
  body: `### 対象日（JST）
2026-11-29（JST）

### 情報源
ChatGPT

### 依頼種別
新規追加

### 情報収集結果
活動あり

### 公開用活動記録
- Task Handler の入力契約を実装。
- 一時ディレクトリで挿入処理を確認。

### 情報収集元
- 公開リポジトリの記録

### 公開可否
- [x] 個人として公開可能と確認済み`,
});

async function setup(t) {
  const rootDir = await mkdtemp(path.join(os.tmpdir(), 'activity-log-handler-'));
  await mkdir(path.join(rootDir, 'content', 'activity-log', '2026'), {recursive: true});
  t.after(() => rm(rootDir, {recursive: true, force: true}));
  return {rootDir, monthPath: path.join(rootDir, 'content', 'activity-log', '2026', '2026-11.md')};
}

function validated(taskIssue = issue, monthExists = false, sourceExists = monthExists, overrides = {}) {
  return validateActivityLogIssue({...taskIssue, ...overrides}, {
    allowedAuthorLogins: ['Yuu503'],
    state: {issuesComplete: true, issues: [], monthRecord: monthExists ? {status: 'present', dateExists: true, sourceExists} : {status: 'absent', dateExists: false, sourceExists: false}},
  });
}

function revalidator(taskIssue, monthExists = false, sourceExists = monthExists) {
  return async () => validated(taskIssue, monthExists, sourceExists);
}

function month(entries = []) {
  return `---
title: 2026年11月
description: 2026年11月の活動記録。
sidebar_label: 11月
sidebar_position: -202611
---

<div className="activityLogMonth">

${entries.join('\n\n')}

</div>
`;
}

const existingNov28 = `## 11月28日 {/* #2026-11-28 */}

- 既存記録の内容。`;

test('新規日付を挿入し、日付降順と既存内容を維持する', async (t) => {
  const {rootDir, monthPath} = await setup(t);
  const original = month([existingNov28, '## 11月27日 {/* #2026-11-27 */}\n\n- もう一つの既存記録。']);
  await writeFile(monthPath, original);
  const task = validated();
  assert.equal(task.status, 'valid');
  const result = await applyActivityLogTask(task.task, {rootDir, revalidate: revalidator(issue, false)});
  const updated = await readFile(monthPath, 'utf8');
  assert.equal(result.status, 'updated');
  assert.match(updated, /## 11月29日[\s\S]*## 11月28日[\s\S]*## 11月27日/);
  assert.match(updated, /- 既存記録の内容。/);
  assert.equal(updated.split('## 11月28日').length - 1, 1);
});

test('同一タスクの再実行は unchanged で、ファイルを変更しない', async (t) => {
  const {rootDir, monthPath} = await setup(t);
  await writeFile(monthPath, month([`## 11月29日 {/* #2026-11-29 */}\n\n- Task Handler の入力契約を実装。\n- 一時ディレクトリで挿入処理を確認。` ]));
  const task = validated().task;
  const before = await readFile(monthPath, 'utf8');
  const result = await applyActivityLogTask(task, {rootDir, revalidate: revalidator(issue, true)});
  assert.equal(result.status, 'unchanged');
  assert.equal(await readFile(monthPath, 'utf8'), before);
});

test('同日で同じ情報源の異なる内容は拒否する', async (t) => {
  const {rootDir, monthPath} = await setup(t);
  await writeFile(monthPath, month([`## 11月29日 {/* #2026-11-29 */}\n\n- 別内容。` ]));
  const result = await applyActivityLogTask(validated().task, {rootDir, revalidate: revalidator(issue, false)});
  assert.equal(result.status, 'rejected');
  assert.equal(result.reason.code, 'SOURCE_ALREADY_RECORDED');
});

test('同じ日でも別の情報源は同じ日付見出しの下へ追加できる', async (t) => {
  const {rootDir, monthPath} = await setup(t);
  await writeFile(monthPath, month([`## 11月29日 {/* #2026-11-29 */}\n\n### ChatGPT\n\n- ChatGPTの活動記録。`]));
  const claudeIssue = {
    ...issue,
    number: 910,
    body: issue.body.replace('ChatGPT', 'Claude').replace('Task Handler の入力契約を実装。', '別情報源から同日の活動を記録。'),
  };
  const task = validated(claudeIssue, true, false).task;
  const result = await applyActivityLogTask(task, {rootDir, revalidate: revalidator(claudeIssue, true, false)});
  const updated = await readFile(monthPath, 'utf8');
  assert.equal(result.status, 'updated');
  assert.match(updated, /### ChatGPT[\s\S]*### Claude[\s\S]*別情報源から同日の活動を記録。/);
});

test('訂正根拠の基準がないため異なる既存内容への訂正は停止する', async (t) => {
  const {rootDir, monthPath} = await setup(t);
  const correction = {...issue, body: issue.body.replace('新規追加', '既存日の訂正')};
  await writeFile(monthPath, month([`## 11月29日 {/* #2026-11-29 */}\n\n- 既存内容。` ]));
  const result = await applyActivityLogTask(validated(correction, true).task, {rootDir, revalidate: revalidator(correction, true)});
  assert.equal(result.status, 'rejected');
  assert.equal(result.reason.code, 'CORRECTION_POLICY_UNDEFINED');
  assert.match(await readFile(monthPath, 'utf8'), /- 既存内容。/);
});

test('新しい月次ファイルを作成し、日付から対象月を決定する', async (t) => {
  const {rootDir} = await setup(t);
  const decemberIssue = {...issue, number: 902, title: 'Activity Log 更新依頼 - 2026-12-01', body: issue.body.replaceAll('2026-11-29', '2026-12-01')};
  const task = validated(decemberIssue).task;
  const result = await applyActivityLogTask(task, {rootDir, revalidate: revalidator(decemberIssue)});
  assert.equal(result.status, 'updated');
  assert.equal(result.path, 'content/activity-log/2026/2026-12.md');
  const created = await readFile(path.join(rootDir, result.path), 'utf8');
  assert.match(created, /title: 2026年12月/);
  assert.match(created, /## 12月1日 \{\/\* #2026-12-01 \*\/\}/);
});

test('新しい年の初回追加は年カテゴリと月次ファイルを作成する', async (t) => {
  const {rootDir} = await setup(t);
  const januaryIssue = {...issue, number: 904, title: 'Activity Log 更新依頼 - 2027-01-03', body: issue.body.replaceAll('2026-11-29', '2027-01-03')};
  const result = await applyActivityLogTask(validated(januaryIssue).task, {rootDir, revalidate: revalidator(januaryIssue)});
  assert.equal(result.status, 'updated');
  assert.equal(result.path, 'content/activity-log/2027/2027-01.md');
  const yearPath = path.join(rootDir, 'content', 'activity-log', '2027');
  assert.deepEqual(JSON.parse(await readFile(path.join(yearPath, '_category_.json'), 'utf8')), {
    label: '2027年', position: -2027, collapsible: true, collapsed: false,
  });
  assert.match(await readFile(path.join(yearPath, '2027-01.md'), 'utf8'), /## 1月3日 \{\/\* #2027-01-03 \*\/\}/);
});

test('新しい年の最終再検証に失敗した場合は空の年フォルダーを残さない', async (t) => {
  const {rootDir} = await setup(t);
  const januaryIssue = {...issue, number: 905, title: 'Activity Log 更新依頼 - 2027-01-03', body: issue.body.replaceAll('2026-11-29', '2027-01-03')};
  let calls = 0;
  const result = await applyActivityLogTask(validated(januaryIssue).task, {
    rootDir,
    revalidate: async () => ++calls === 1 ? validated(januaryIssue) : ({status: 'unavailable', reason: {code: 'MONTH_RECORD_UNAVAILABLE'}}),
  });
  assert.equal(result.status, 'unavailable');
  await assert.rejects(readFile(path.join(rootDir, 'content', 'activity-log', '2027', '_category_.json')), {code: 'ENOENT'});
});

test('対象日が別の月次ファイルにある場合は月跨ぎ重複として拒否する', async (t) => {
  const {rootDir} = await setup(t);
  const novemberPath = path.join(rootDir, 'content', 'activity-log', '2026', '2026-11.md');
  await writeFile(novemberPath, `---\ntitle: 2026年11月\n---\n\n<div className="activityLogMonth">\n\n## 12月1日 {/* #2026-12-01 */}\n\n- 誤った月の記録。\n\n</div>\n`);
  const decemberIssue = {...issue, number: 903, title: 'Activity Log 更新依頼 - 2026-12-01', body: issue.body.replaceAll('2026-11-29', '2026-12-01')};
  const result = await applyActivityLogTask(validated(decemberIssue).task, {rootDir, revalidate: revalidator(decemberIssue)});
  assert.equal(result.status, 'rejected');
  assert.equal(result.reason.code, 'DATE_EXISTS_IN_OTHER_MONTH');
});

test('破損した月次ファイルと不正な入力を変更せず拒否する', async (t) => {
  const {rootDir, monthPath} = await setup(t);
  await writeFile(monthPath, 'broken markdown');
  const before = await readFile(monthPath, 'utf8');
  const result = await applyActivityLogTask({...validated().task, targetDate: '../../secret'}, {rootDir, revalidate: async () => ({status: 'valid'})});
  assert.equal(result.status, 'rejected');
  assert.equal(result.reason.code, 'TARGET_DATE_INVALID');
  const malformedMonth = await applyActivityLogTask(validated().task, {rootDir, revalidate: revalidator(issue, false)});
  assert.equal(malformedMonth.reason.code, 'MONTH_RECORD_INVALID');
  assert.equal(await readFile(monthPath, 'utf8'), before);
});

test('書込前の状態変化・再検証不能・ロック競合は更新しない', async (t) => {
  const {rootDir, monthPath} = await setup(t);
  await writeFile(monthPath, month([existingNov28]));
  const changed = await applyActivityLogTask(validated().task, {rootDir, revalidate: async () => ({status: 'rejected'})});
  assert.equal(changed.reason.code, 'TASK_CHANGED');
  const missingRevalidator = await applyActivityLogTask(validated().task, {rootDir});
  assert.equal(missingRevalidator.reason.code, 'REVALIDATION_REQUIRED');
  const unavailable = await applyActivityLogTask(validated().task, {rootDir, revalidate: async () => ({status: 'unavailable', reason: {code: 'ISSUE_LIST_INCOMPLETE'}})});
  assert.equal(unavailable.status, 'unavailable');
  assert.equal(unavailable.reason.code, 'REVALIDATION_UNAVAILABLE');
  const lockPath = path.join(rootDir, '.activity-log-2026.task-handler.lock');
  await writeFile(lockPath, 'another process');
  const locked = await applyActivityLogTask(validated().task, {rootDir, revalidate: revalidator(issue, true)});
  assert.equal(locked.reason.code, 'MONTH_LOCKED');
  assert.equal(await readFile(monthPath, 'utf8'), month([existingNov28]));
});

test('Validator と Handler の結合: Issue #28 相当の契約から隔離領域だけを更新', async (t) => {
  const {rootDir, monthPath} = await setup(t);
  const task = validated(issue, false).task;
  const result = await applyActivityLogTask(task, {rootDir, revalidate: revalidator(issue, false)});
  assert.equal(result.status, 'updated');
  assert.match(await readFile(monthPath, 'utf8'), /## 11月29日/);
});

test('未信頼の複数行・構造的 Markdown は挿入しない', async (t) => {
  const {rootDir} = await setup(t);
  const unsafeIssue = {...issue, body: issue.body.replace('- Task Handler の入力契約を実装。', '- ## injected')};
  const parsed = validated(unsafeIssue);
  assert.equal(parsed.status, 'valid');
  const result = await applyActivityLogTask(parsed.task, {rootDir, revalidate: revalidator(unsafeIssue)});
  assert.equal(result.reason.code, 'ACTIVITY_ENTRIES_INVALID');
});
