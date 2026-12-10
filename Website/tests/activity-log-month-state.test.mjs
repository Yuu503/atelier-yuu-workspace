import test from 'node:test';
import assert from 'node:assert/strict';
import {monthRecordContainsSource, resolveActivityLogMonth} from '../scripts/activity-log-month-state.mjs';
import {validateActivityLogIssueState} from '../scripts/activity-log-issue-validator.mjs';

function reader(fileResult, directories = {}) {
  return {
    readFile: async () => fileResult.shift?.() ?? fileResult,
    listDirectory: async (path) => directories[path] ?? {status: 'unavailable'},
  };
}

function additionState(monthRecord, date, taskKind = '新規追加', source = 'ChatGPT') {
  return validateActivityLogIssueState({targetDate: date, taskKind, source}, {
    issuesComplete: true,
    issues: [],
    monthRecord: {status: monthRecord.status, dateExists: monthRecord.dateExists, sourceExists: monthRecord.sourceExists},
  });
}

test('既存月の対象日なしは新規追加に使えるが、訂正には使えない', async () => {
  const content = '## 11月29日 {/* #2026-11-29 */}\n\n- 既存記録。\n';
  const state = await resolveActivityLogMonth('2026-11-30', reader({status: 'present', content}));
  assert.deepEqual(state, {status: 'present', yearExists: true, dateExists: false, sourceExists: false, content});
  assert.equal(additionState(state, '2026-11-30').status, 'state_valid');
  assert.equal(additionState(state, '2026-11-30', '既存日の訂正').reason.code, 'CORRECTION_TARGET_MISSING');
});

test('同日でも別情報源の追加を許し、同じ情報源の記録を重複として扱う', async () => {
  const content = '## 11月29日 {/* #2026-11-29 */}\n\n### ChatGPT\n\n- 既存記録。\n';
  assert.equal(monthRecordContainsSource(content, '2026-11-29', 'ChatGPT'), true);
  assert.equal(monthRecordContainsSource(content, '2026-11-29', 'Claude'), false);
  const state = await resolveActivityLogMonth('2026-11-29', reader({status: 'present', content}), 'Claude');
  assert.equal(state.dateExists, true);
  assert.equal(state.sourceExists, false);
  assert.equal(additionState(state, '2026-11-29', '新規追加', 'Claude').status, 'state_valid');
});

test('月初の新規月は親年フォルダーの完全な一覧で不存在を確定する', async () => {
  const state = await resolveActivityLogMonth('2026-12-01', reader(
    {status: 'not_found'},
    {'content/activity-log/2026': {status: 'complete', entries: [{name: '_category_.json', type: 'file'}, {name: '2026-11.md', type: 'file'}]}},
  ));
  assert.deepEqual(state, {status: 'absent', yearExists: true, dateExists: false, sourceExists: false, content: null});
  assert.equal(additionState(state, '2026-12-01').status, 'state_valid');
  assert.equal(additionState(state, '2026-12-01', '既存日の訂正').reason.code, 'CORRECTION_TARGET_MISSING');
});

test('新規年は上位 Activity Log の完全な一覧に年フォルダーがない場合だけ不存在とする', async () => {
  const state = await resolveActivityLogMonth('2027-01-01', reader(
    {status: 'not_found'},
    {'content/activity-log/2027': {status: 'not_found'}, 'content/activity-log': {status: 'complete', entries: [{name: 'index.md', type: 'file'}, {name: '2026', type: 'dir'}]}},
  ));
  assert.deepEqual(state, {status: 'absent', yearExists: false, dateExists: false, sourceExists: false, content: null});
  assert.equal(additionState(state, '2027-01-01').status, 'state_valid');
  assert.equal(additionState(state, '2027-01-01', '既存日の訂正').reason.code, 'CORRECTION_TARGET_MISSING');
});

test('404だけ、一覧の切り詰め、または一覧に存在する読めないファイルを不存在扱いしない', async (t) => {
  const cases = [
    ['年一覧の通信失敗', {status: 'unavailable'}],
    ['年一覧が不完全', {status: 'incomplete'}],
    ['1000項目で切り詰め', {status: 'complete', entries: Array.from({length: 1000}, (_, index) => ({name: String(index), type: 'file'}))}],
    ['一覧に対象ファイルがあるが再取得できない', {status: 'complete', entries: [{name: '2026-12.md', type: 'file'}]}],
  ];
  for (const [name, listing] of cases) {
    await t.test(name, async () => {
      const file = name.includes('再取得') ? [{status: 'not_found'}, {status: 'unavailable'}] : {status: 'not_found'};
      const state = await resolveActivityLogMonth('2026-12-01', reader(file, {'content/activity-log/2026': listing}));
      assert.equal(state.status, 'unavailable');
      assert.equal(additionState(state, '2026-12-01').reason.code, 'MONTH_RECORD_UNAVAILABLE');
    });
  }
});

test('年と Activity Log の上位一覧で構成欠落・参照不一致を確認不能とする', async (t) => {
  const cases = [
    ['基底ディレクトリの取得不能', {'content/activity-log/2027': {status: 'not_found'}, 'content/activity-log': {status: 'not_found'} }],
    ['年フォルダーが一覧にあるのに年ディレクトリ GET が404', {'content/activity-log/2027': {status: 'not_found'}, 'content/activity-log': {status: 'complete', entries: [{name: '2027', type: 'dir'}]} }],
  ];
  for (const [name, directories] of cases) {
    await t.test(name, async () => {
      const state = await resolveActivityLogMonth('2027-01-01', reader({status: 'not_found'}, directories));
      assert.equal(state.status, 'unavailable');
    });
  }
});

test('正本の読み取り権限・通信障害は確認不能とし、Issue重複条件も維持する', async () => {
  const unavailable = await resolveActivityLogMonth('2026-12-01', reader({status: 'unavailable'}));
  assert.equal(unavailable.status, 'unavailable');
  const duplicate = validateActivityLogIssueState({targetDate: '2026-12-01', source: 'ChatGPT', taskKind: '新規追加'}, {
    issuesComplete: true,
    issues: [{number: 9, title: 'Activity Log 更新依頼 - 2026-12-01', state: 'closed'}],
    monthRecord: {status: 'absent', dateExists: false, sourceExists: false},
  });
  assert.equal(duplicate.reason.code, 'DUPLICATE_ISSUE');
});
