import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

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
