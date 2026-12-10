import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assertMonthContentMatchesTask} from '../scripts/activity-log-task-automation.mjs';

const claudeTask = {
  targetDate: '2026-12-10',
  source: 'Claude',
  activityEntries: ['Claude の活動記録です。'],
};

test('既存PRの日付にある別情報源の記録と空行を保ったまま対象情報源を検証する', () => {
  const content = `## 12月10日 {/* #2026-12-10 */}
### ChatGPT
- 既存のChatGPT記録を保持します。


### Claude
- Claude の活動記録です。

## 12月9日 {/* #2026-12-09 */}
### Claude
- 前日の記録です。
`;
  assert.doesNotThrow(() => assertMonthContentMatchesTask(content, claudeTask));
  assert.throws(() => assertMonthContentMatchesTask(content.replace('Claude の活動記録です。', '別の内容です。'), claudeTask), {code: 'EXISTING_PR_CONTENT_MISMATCH'});
});

test('情報源見出しのない旧形式はChatGPTとして扱い、別情報源の追記と共存できる', () => {
  const content = `## 12月10日 {/* #2026-12-10 */}
- 旧形式のChatGPT記録です。

### Claude
- Claude の活動記録です。
`;
  assert.doesNotThrow(() => assertMonthContentMatchesTask(content, claudeTask));
  assert.doesNotThrow(() => assertMonthContentMatchesTask(content, {
    ...claudeTask,
    source: 'ChatGPT',
    activityEntries: ['旧形式のChatGPT記録です。'],
  }));
});

test('既存PR更新は追従前後に正本差分を検証する', async () => {
  const source = await readFile(new URL('../scripts/activity-log-task-automation.mjs', import.meta.url), 'utf8');
  const createOrReuse = source.slice(source.indexOf('async function createOrReusePullRequest'));
  const before = createOrReuse.indexOf('await assertPullRequestMatchesTask(pull, task, expectedFiles)');
  const update = createOrReuse.indexOf('pull = await updateExistingPullRequest(pull, baseHead)');
  const after = createOrReuse.indexOf('await assertPullRequestMatchesTask(pull, task, expectedFiles)', before + 1);
  assert.ok(before >= 0 && update > before && after > update);
  const updateFunction = source.slice(source.indexOf('async function updateExistingPullRequest'), source.indexOf('async function createOrReusePullRequest'));
  assert.ok(updateFunction.includes('update-branch'));
  assert.match(updateFunction, /method: 'PUT'/);
  assert.match(updateFunction, /expected_head_sha: pull.head.sha/);
  assert.ok(updateFunction.includes("currentPull.state !== 'open' || currentPull.base.ref !== 'main'"));
  assert.ok(updateFunction.includes('attempt < 30'));
  assert.ok(updateFunction.includes('currentPull.base.sha === baseHead && currentPull.head.sha !== pull.head.sha'));
  const execution = source.slice(source.indexOf('const pull = await createOrReusePullRequest'));
  assert.ok(execution.indexOf('await waitForRequiredBuild(pull.head.sha)') > 0);
});
