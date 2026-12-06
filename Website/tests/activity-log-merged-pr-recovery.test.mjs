import test from 'node:test';
import assert from 'node:assert/strict';
import {pullRequestForBranch} from '../scripts/activity-log-task-automation.mjs';

test('merged PR recovery fetches the full PR because list responses omit merged', async () => {
  const calls = [];
  const listedPull = {
    number: 57,
    state: 'closed',
    merged_at: '2026-12-02T17:45:34Z',
    merge_commit_sha: '95b155a0a6f85af8d4ce7ceb76626ae39c17d621',
    head: {ref: 'automation/activity-log-issue-56'},
    base: {ref: 'main'},
  };
  const mergedPull = {...listedPull, merged: true};
  const result = await pullRequestForBranch('automation/activity-log-issue-56', async (url) => {
    calls.push(url);
    return url.includes('/pulls?') ? {data: [listedPull]} : {data: mergedPull};
  });

  assert.equal(listedPull.merged, undefined);
  assert.equal(result.merged, true);
  assert.equal(result.merge_commit_sha, listedPull.merge_commit_sha);
  assert.deepEqual(calls, [
    '/repos/Yuu503/atelier-yuu-workspace/pulls?state=all&head=Yuu503:automation/activity-log-issue-56&base=main&per_page=100',
    '/repos/Yuu503/atelier-yuu-workspace/pulls/57',
  ]);
});

test('branch lookup returns null without requesting an unrelated pull', async () => {
  const calls = [];
  const result = await pullRequestForBranch('automation/activity-log-issue-56', async (url) => {
    calls.push(url);
    return {data: []};
  });

  assert.equal(result, null);
  assert.equal(calls.length, 1);
});

test('closed unmerged pull is not mistaken for merged during recovery', async () => {
  const listedPull = {
    number: 60,
    state: 'closed',
    merged_at: null,
    merge_commit_sha: null,
    head: {ref: 'automation/activity-log-issue-56'},
    base: {ref: 'main'},
  };
  const result = await pullRequestForBranch('automation/activity-log-issue-56', async (url) => ({
    data: url.includes('/pulls?') ? [listedPull] : {...listedPull, merged: false},
  }));

  assert.equal(result.merged, false);
  assert.equal(result.merge_commit_sha, null);
  assert.equal(result.state, 'closed');
});
