import test from 'node:test';
import assert from 'node:assert/strict';
import {
  authorizeActivityLogIssue,
  validateActivityLogIssue,
  validateActivityLogIssueInput,
  validateActivityLogIssueMetadata,
  validateActivityLogIssueState,
} from '../scripts/activity-log-issue-validator.mjs';

const formEquivalentIssueFixture = Object.freeze({
  number: 18,
  title: 'Activity Log 更新依頼 - 2026-11-28',
  user: Object.freeze({login: 'Yuu503'}),
  type: Object.freeze({name: 'Operation'}),
  labels: Object.freeze([{name: 'activity-log'}, {name: 'automated'}]),
  body: `### 対象日（JST）
2026-11-28（JST）

### 情報源
ChatGPT

### 依頼種別
新規追加

### 情報収集結果
活動あり

### 公開用活動記録
- 個人サイトの公開作業を確認。
- タスク管理の仕組みを検討。
- Issue 登録の技術検証を実施。

### 情報収集元
- 公開リポジトリの記録

### 公開可否
- [x] 個人として公開可能と確認済み`,
});

const trustedContext = Object.freeze({
  allowedAuthorLogins: Object.freeze(['Yuu503']),
  state: Object.freeze({
    issuesComplete: true,
    issues: Object.freeze([]),
    monthRecord: Object.freeze({status: 'absent', dateExists: false, sourceExists: false}),
  }),
});

function cloneIssue(changes = {}) {
  return {...formEquivalentIssueFixture, ...changes};
}

test('Issue Form と同じ本文契約を構造化タスクとして受け入れる', () => {
  const result = validateActivityLogIssue(formEquivalentIssueFixture, trustedContext);
  assert.equal(result.status, 'valid');
  assert.equal(result.task.targetDate, '2026-11-28');
  assert.equal(result.task.source, 'ChatGPT');
  assert.equal(result.task.taskKind, '新規追加');
  assert.equal(result.task.issueType, 'Operation');
  assert.deepEqual(result.task.labels, ['activity-log', 'automated']);
  assert.equal(result.task.activityEntries.length, 3);
  assert.deepEqual(result.task.sources, ['公開リポジトリの記録']);
});

test('情報源を安全に検証し、旧IssueはChatGPTへ移行互換する', () => {
  const claude = validateActivityLogIssueInput(cloneIssue({body: formEquivalentIssueFixture.body.replace('ChatGPT', 'Claude')}));
  assert.equal(claude.status, 'parsed');
  assert.equal(claude.task.source, 'Claude');
  const unsafe = validateActivityLogIssueInput(cloneIssue({body: formEquivalentIssueFixture.body.replace('ChatGPT', '../Claude')}));
  assert.equal(unsafe.reason.code, 'INVALID_SOURCE');
  const padded = validateActivityLogIssueInput(cloneIssue({body: formEquivalentIssueFixture.body.replace('ChatGPT', 'ChatGPT ')}));
  assert.equal(padded.reason.code, 'INVALID_SOURCE');
  const legacyBody = formEquivalentIssueFixture.body.replace('### 情報源\nChatGPT\n\n', '');
  const legacy = validateActivityLogIssueInput(cloneIssue({body: legacyBody}));
  assert.equal(legacy.status, 'parsed');
  assert.equal(legacy.task.source, 'ChatGPT');
});

test('GitHubメタデータで Issue Type と必須ラベルを検証する', () => {
  assert.equal(validateActivityLogIssueMetadata(formEquivalentIssueFixture).status, 'metadata_valid');
  assert.equal(validateActivityLogIssueMetadata(cloneIssue({type: null})).status, 'metadata_valid');
  assert.equal(validateActivityLogIssueMetadata(cloneIssue({type: null})).issueType, null);
  assert.equal(validateActivityLogIssueMetadata(cloneIssue({type: {name: 'Task'}})).reason.code, 'ISSUE_TYPE_MISMATCH');
  assert.equal(validateActivityLogIssueMetadata(cloneIssue({labels: [{name: 'activity-log'}]})).reason.code, 'REQUIRED_LABELS_MISSING');
  assert.deepEqual(validateActivityLogIssueMetadata(cloneIssue({labels: []})).missing, ['activity-log', 'automated']);
});

test('GitHubメタデータの欠落・取得不能は unavailable とする', () => {
  const missingType = {...formEquivalentIssueFixture};
  delete missingType.type;
  const missingLabels = {...formEquivalentIssueFixture};
  delete missingLabels.labels;
  assert.equal(validateActivityLogIssueMetadata(missingType).reason.code, 'ISSUE_METADATA_UNAVAILABLE');
  assert.equal(validateActivityLogIssueMetadata(missingLabels).reason.code, 'ISSUE_METADATA_UNAVAILABLE');
  assert.equal(validateActivityLogIssueMetadata(cloneIssue({type: {}})).reason.code, 'ISSUE_TYPE_METADATA_INVALID');
  assert.equal(validateActivityLogIssueMetadata(cloneIssue({labels: null})).reason.code, 'ISSUE_LABEL_METADATA_INVALID');
});

test('Issue の Type・ラベル不一致では構文が正しくても実行対象にしない', () => {
  assert.equal(validateActivityLogIssue(cloneIssue({labels: []}), trustedContext).reason.code, 'REQUIRED_LABELS_MISSING');
  const noType = validateActivityLogIssue(cloneIssue({type: null}), trustedContext);
  assert.equal(noType.status, 'valid');
  assert.equal(noType.task.issueType, null);
  assert.equal(validateActivityLogIssue(cloneIssue({type: {name: 'Bug'}}), trustedContext).reason.code, 'ISSUE_TYPE_MISMATCH');
});

test('対象外タイトルを out_of_scope として分類する', () => {
  for (const title of [
    '[PoC] ChatGPT定期実行テスト - 2026-11-28 22:01',
    '[PoC] ChatGPT定期実行テスト - 2026-11-28 22:56',
    '[PoC B] Activity Log 更新依頼 - 2026-11-27',
    '[PoC A] Activity Log 更新依頼 - 2026-11-27',
  ]) {
    assert.equal(validateActivityLogIssueInput({title}).status, 'out_of_scope');
  }
});

test('投稿者は本文の申告ではなく信頼済み GitHub メタデータで認可する', () => {
  const result = validateActivityLogIssue(cloneIssue({user: {login: 'stranger'}, body: `${formEquivalentIssueFixture.body}\n\n投稿者: Yuu503`}), trustedContext);
  assert.equal(result.status, 'rejected');
  assert.equal(result.reason.code, 'UNAUTHORIZED_AUTHOR');
});

test('認可情報を取得できない場合は unavailable とする', () => {
  assert.equal(authorizeActivityLogIssue(formEquivalentIssueFixture, undefined).status, 'unavailable');
  assert.equal(authorizeActivityLogIssue(cloneIssue({user: {}}), ['Yuu503']).reason.code, 'TRUSTED_AUTHOR_METADATA_MISSING');
});

test('必須見出しの欠落・重複を拒否する', () => {
  const missing = formEquivalentIssueFixture.body.replace('### 情報収集元\n- 公開リポジトリの記録\n\n', '');
  assert.equal(validateActivityLogIssueInput(cloneIssue({body: missing})).reason.code, 'MISSING_HEADING');
  const oldMarkdownHeadings = formEquivalentIssueFixture.body.replaceAll(/^### /gm, '## ');
  assert.equal(validateActivityLogIssueInput(cloneIssue({body: oldMarkdownHeadings})).reason.code, 'MISSING_HEADING');
  const duplicate = formEquivalentIssueFixture.body.replace('### 情報収集結果\n', '### 依頼種別\n新規追加\n\n### 情報収集結果\n');
  assert.equal(validateActivityLogIssueInput(cloneIssue({body: duplicate})).reason.code, 'DUPLICATE_HEADING');
});

test('実在しない日付とタイトル・本文の不一致を拒否する', () => {
  assert.equal(validateActivityLogIssueInput(cloneIssue({title: 'Activity Log 更新依頼 - 2026-02-29'})).reason.code, 'INVALID_TITLE_DATE');
  const body = formEquivalentIssueFixture.body.replace('2026-11-28（JST）', '2026-11-27');
  assert.equal(validateActivityLogIssueInput(cloneIssue({body})).reason.code, 'TITLE_BODY_DATE_MISMATCH');
  for (const invalidDate of ['2026/11/28', '2026-02-29', '2026-11-28（UTC）', '2026-11-28（JST） extra']) {
    const invalidBody = formEquivalentIssueFixture.body.replace('2026-11-28（JST）', invalidDate);
    assert.equal(validateActivityLogIssueInput(cloneIssue({body: invalidBody})).reason.code, 'INVALID_BODY_DATE');
  }
  const earlyYearBody = formEquivalentIssueFixture.body.replaceAll('2026-11-28', '0099-02-28');
  const earlyYear = cloneIssue({title: 'Activity Log 更新依頼 - 0099-02-28', body: earlyYearBody});
  assert.equal(validateActivityLogIssueInput(earlyYear).status, 'parsed');
});

test('標準日付と旧形式日付を同じ対象日として正規化する', () => {
  const standardBody = formEquivalentIssueFixture.body.replace('2026-11-28（JST）', '2026-11-28');
  const legacy = validateActivityLogIssueInput(cloneIssue());
  const standard = validateActivityLogIssueInput(cloneIssue({body: standardBody}));
  assert.equal(legacy.task.targetDate, '2026-11-28');
  assert.equal(standard.task.targetDate, '2026-11-28');
});

test('公開可否が未確認または余分な確認値を含む場合は拒否する', () => {
  for (const confirmation of ['- [ ] 個人として公開可能と確認済み', '- [x] その他']) {
    const body = formEquivalentIssueFixture.body.replace('- [x] 個人として公開可能と確認済み', confirmation);
    assert.equal(validateActivityLogIssueInput(cloneIssue({body})).reason.code, 'PUBLIC_CONFIRMATION_MISSING');
  }
});

test('許容されない依頼種別・情報収集結果を拒否する', () => {
  const badKind = formEquivalentIssueFixture.body.replace('### 依頼種別\n新規追加', '### 依頼種別\n削除');
  const noActivity = formEquivalentIssueFixture.body.replace('### 情報収集結果\n活動あり', '### 情報収集結果\n活動なし');
  assert.equal(validateActivityLogIssueInput(cloneIssue({body: badKind})).reason.code, 'INVALID_TASK_KIND');
  assert.equal(validateActivityLogIssueInput(cloneIssue({body: noActivity})).reason.code, 'INVALID_COLLECTION_RESULT');
});

test('活動内容と情報源が空または箇条書き以外なら拒否する', () => {
  const noEntries = formEquivalentIssueFixture.body.replace('- 個人サイトの公開作業を確認。\n- タスク管理の仕組みを検討。\n- Issue 登録の技術検証を実施。', '');
  const plainSource = formEquivalentIssueFixture.body.replace('- 公開リポジトリの記録', '公開リポジトリの記録');
  assert.equal(validateActivityLogIssueInput(cloneIssue({body: noEntries})).reason.code, 'INVALID_ACTIVITY_ENTRIES');
  assert.equal(validateActivityLogIssueInput(cloneIssue({body: plainSource})).reason.code, 'INVALID_SOURCES');
});

test('同じ日付・情報源の依頼は重複し、異なる情報源は許容する', () => {
  for (const duplicate of [
    {number: 20, title: 'Activity Log 更新依頼 - 2026-11-28', state: 'closed'},
    {number: 21, title: '旧形式の活動更新', body: '### 対象日（JST）\n2026-11-28（JST）\n\n### 依頼種別\n既存日の訂正', state: 'open'},
    {number: 22, title: '異なるタイトル', body: '### 対象日（JST）\n2026-11-28\n\n### 依頼種別\n新規追加', state: 'open'},
  ]) {
    const result = validateActivityLogIssueState({targetDate: '2026-11-28', source: 'ChatGPT', taskKind: '新規追加'}, {
      issuesComplete: true, issues: [duplicate], currentIssueNumber: 18, monthRecord: {status: 'absent', dateExists: false, sourceExists: false},
    });
    assert.equal(result.reason.code, 'DUPLICATE_ISSUE');
  }
  const otherSource = {number: 24, title: 'Activity Log 更新依頼 - 2026-11-28', body: '### 情報源\nClaude', state: 'open'};
  assert.equal(validateActivityLogIssueState({targetDate: '2026-11-28', source: 'ChatGPT', taskKind: '新規追加'}, {
    issuesComplete: true, issues: [otherSource], monthRecord: {status: 'absent', dateExists: false, sourceExists: false},
  }).status, 'state_valid');
});

test('標準形式と旧形式をまたぐ同日本文は重複として扱う', () => {
  for (const bodyDate of ['2026-11-28', '2026-11-28（JST）']) {
    const result = validateActivityLogIssueState({targetDate: '2026-11-28', source: 'ChatGPT', taskKind: '新規追加'}, {
      issuesComplete: true,
      issues: [{number: 23, title: 'Activity Log 更新依頼 - 2026-11-27', body: `### 対象日（JST）\n${bodyDate}\n\n### 依頼種別\n既存日の訂正`, state: 'closed'}],
      currentIssueNumber: 18,
      monthRecord: {status: 'absent', dateExists: false, sourceExists: false},
    });
    assert.equal(result.reason.code, 'DUPLICATE_ISSUE');
  }
});

test('月次記録と Issue 一覧の状態取得失敗は成功扱いにしない', () => {
  const task = {targetDate: '2026-11-28', source: 'ChatGPT', taskKind: '新規追加'};
  assert.equal(validateActivityLogIssueState(task, {issuesComplete: false, issues: [], monthRecord: {status: 'absent', dateExists: false, sourceExists: false}}).status, 'unavailable');
  assert.equal(validateActivityLogIssueState(task, {issuesComplete: true, issues: [], monthRecord: {status: 'unavailable'}}).reason.code, 'MONTH_RECORD_UNAVAILABLE');
});

test('新規追加と訂正の状態条件を区別する', () => {
  const base = {issuesComplete: true, issues: [], monthRecord: {status: 'present', dateExists: true, sourceExists: true}};
  const task = {targetDate: '2026-11-28', source: 'ChatGPT', taskKind: '新規追加'};
  assert.equal(validateActivityLogIssueState(task, base).reason.code, 'SOURCE_ALREADY_RECORDED');
  assert.equal(validateActivityLogIssueState({...task, source: 'Claude'}, {...base, monthRecord: {status: 'present', dateExists: true, sourceExists: false}}).status, 'state_valid');
  assert.equal(validateActivityLogIssueState({...task, taskKind: '既存日の訂正'}, base).status, 'state_valid');
  assert.equal(validateActivityLogIssueState({...task, taskKind: '既存日の訂正'}, {...base, monthRecord: {status: 'absent', dateExists: false, sourceExists: false}}).reason.code, 'CORRECTION_TARGET_MISSING');
});

test('敵対的な本文文字列をコードやパスとして評価せず、データのまま返す', () => {
  const marker = '$(touch SHOULD_NOT_RUN) ..\\..\\secret';
  const body = formEquivalentIssueFixture.body.replace('公開リポジトリの記録', marker);
  const parsed = validateActivityLogIssueInput(cloneIssue({body}));
  assert.equal(parsed.status, 'parsed');
  assert.deepEqual(parsed.task.sources, [marker]);
});

test('改行コードを正規化し、JSON 以外の本文は拒否する', () => {
  assert.equal(validateActivityLogIssueInput(cloneIssue({body: formEquivalentIssueFixture.body.replaceAll('\n', '\r\n')})).status, 'parsed');
  assert.equal(validateActivityLogIssueInput(cloneIssue({body: {text: 'untrusted'}})).reason.code, 'BODY_NOT_TEXT');
});
