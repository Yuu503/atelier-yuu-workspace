import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  authorizeActivityLogIssue,
  validateActivityLogIssue,
  validateActivityLogIssueInput,
  validateActivityLogIssueMetadata,
} from './activity-log-issue-validator.mjs';
import {applyActivityLogTask} from './activity-log-task-handler.mjs';
import {resolveActivityLogMonth} from './activity-log-month-state.mjs';

const owner = 'Yuu503';
const repository = 'atelier-yuu-workspace';
const issuePrefix = 'Activity Log 更新依頼 - ';
const repo = `${owner}/${repository}`;
const apiRoot = 'https://api.github.com';
const token = process.env.GH_TOKEN;
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runUrl = process.env.RUN_URL;

function stop(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  throw error;
}

async function request(url, {method = 'GET', body} = {}) {
  const response = await fetch(url.startsWith('http') ? url : `${apiRoot}${url}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? {'Content-Type': 'application/json'} : {}),
    },
    ...(body ? {body: JSON.stringify(body)} : {}),
  });
  if (!response.ok) stop('unavailable', `GITHUB_API_${response.status}`, `GitHub API の応答を確認できません（HTTP ${response.status}）`);
  return {data: response.status === 204 ? null : await response.json(), headers: response.headers};
}

async function getIssue(number) {
  return (await request(`/repos/${repo}/issues/${number}`)).data;
}

async function getIssueType(issue) {
  if (typeof issue.node_id !== 'string') return undefined;
  const query = 'query($id: ID!) { node(id: $id) { ... on Issue { issueType { name } } } }';
  const {data} = await request('https://api.github.com/graphql', {method: 'POST', body: {query, variables: {id: issue.node_id}}});
  const type = data?.data?.node?.issueType;
  if (type === null) return null;
  if (typeof type?.name === 'string') return {name: type.name};
  return undefined;
}

async function getAllIssues() {
  const issues = [];
  let url = `/repos/${repo}/issues?state=all&per_page=100&page=1`;
  while (url) {
    const page = await request(url);
    if (!Array.isArray(page.data)) stop('unavailable', 'ISSUE_LIST_INVALID', 'Issue 一覧の形式を確認できません');
    issues.push(...page.data.filter((item) => !item.pull_request).map((item) => ({
      number: item.number, title: item.title, body: item.body, state: item.state,
    })));
    const link = page.headers.get('link') ?? '';
    const next = link.split(',').find((part) => part.includes('rel="next"'));
    url = next?.match(/<([^>]+)>/)?.[1] ?? '';
  }
  return issues;
}

async function getMainHead() {
  return (await request(`/repos/${repo}/git/ref/heads/main`)).data.object.sha;
}

function monthPath(date) {
  const [year, month] = date.split('-');
  return `content/activity-log/${year}/${year}-${month}.md`;
}

function repositoryPath(filePath) {
  return `Website/${filePath}`;
}

async function getMonthRecord(date, revision, source = 'ChatGPT') {
  const apiHeaders = {Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28'};
  const readFile = async (filePath) => {
    const repositoryFilePath = repositoryPath(filePath);
    const response = await fetch(`${apiRoot}/repos/${repo}/contents/${repositoryFilePath}?ref=${revision}`, {headers: apiHeaders});
    if (response.status === 404) return {status: 'not_found'};
    if (!response.ok) return {status: 'unavailable'};
    const file = await response.json();
    if (file.type !== 'file' || file.path !== repositoryFilePath || file.encoding !== 'base64' || typeof file.content !== 'string') return {status: 'unavailable'};
    return {status: 'present', content: Buffer.from(file.content, 'base64').toString('utf8')};
  };
  const listDirectory = async (directoryPath) => {
    const repositoryDirectoryPath = repositoryPath(directoryPath);
    const response = await fetch(`${apiRoot}/repos/${repo}/contents/${repositoryDirectoryPath}?ref=${revision}`, {headers: apiHeaders});
    if (response.status === 404) return {status: 'not_found'};
    if (!response.ok) return {status: 'unavailable'};
    const entries = await response.json();
    const hasNextPage = (response.headers.get('link') ?? '').split(',').some((part) => part.includes('rel="next"'));
    if (!Array.isArray(entries) || hasNextPage || entries.length >= 1000
      || entries.some((entry) => typeof entry?.name !== 'string' || typeof entry?.type !== 'string'
        || typeof entry?.path !== 'string' || entry.path !== `${repositoryDirectoryPath}/${entry.name}`)) {
      return {status: 'incomplete'};
    }
    return {status: 'complete', entries};
  };
  return resolveActivityLogMonth(date, {readFile, listDirectory}, source);
}

async function validateLatest(number, expectedHead) {
  const [head, issue, issues] = await Promise.all([getMainHead(), getIssue(number), getAllIssues()]);
  if (head !== expectedHead) stop('unavailable', 'MAIN_CHANGED', '確認中に main が更新されたため、最新内容から再実行が必要です');
  if (issue.pull_request) stop('out_of_scope', 'PULL_REQUEST_NOT_ISSUE', 'Pull Request は Activity Log 更新依頼として処理しません');
  if (issue.state !== 'open') stop('unavailable', 'ISSUE_NOT_OPEN', '対象 Issue が open ではないため処理を停止しました');
  const issueType = await getIssueType(issue);
  let monthRecord;
  const targetDate = typeof issue.title === 'string' && issue.title.startsWith(issuePrefix)
    ? issue.title.slice(issuePrefix.length)
    : '';
  const parsedInput = validateActivityLogIssueInput(issue);
  const source = parsedInput.status === 'parsed' ? parsedInput.task.source : 'ChatGPT';
  if (/^\d{4}-\d{2}-\d{2}$/u.test(targetDate)) {
    monthRecord = await getMonthRecord(targetDate, head, source);
  } else {
    monthRecord = {status: 'unavailable', reason: 'INVALID_TARGET_DATE', yearExists: null, dateExists: false, sourceExists: false};
  }
  const validation = validateActivityLogIssue({...issue, type: issueType}, {
    allowedAuthorLogins: ['Yuu503'],
    state: {issuesComplete: true, issues, monthRecord: {status: monthRecord.status, dateExists: monthRecord.dateExists, sourceExists: monthRecord.sourceExists}},
  });
  return {issue, trustedIssue: {...issue, type: issueType}, validation, monthRecord};
}

function recoverPreviouslyAppliedTask(issue) {
  const authorization = authorizeActivityLogIssue(issue, ['Yuu503']);
  if (authorization.status !== 'authorized') return authorization;
  const metadata = validateActivityLogIssueMetadata(issue);
  if (metadata.status !== 'metadata_valid') return metadata;
  const input = validateActivityLogIssueInput(issue);
  if (input.status !== 'parsed') return input;
  return {
    status: 'valid',
    task: {
      issueNumber: issue.number,
      authorLogin: authorization.authorLogin,
      issueType: metadata.issueType,
      labels: metadata.labels,
      title: issue.title,
      ...input.task,
    },
  };
}

async function comments(number) {
  const result = [];
  let url = `/repos/${repo}/issues/${number}/comments?per_page=100&page=1`;
  while (url) {
    const page = await request(url);
    result.push(...page.data);
    const next = (page.headers.get('link') ?? '').split(',').find((part) => part.includes('rel="next"'));
    url = next?.match(/<([^>]+)>/)?.[1] ?? '';
  }
  return result;
}

async function addCommentOnce(number, marker, body) {
  if ((await comments(number)).some((comment) => comment.body?.includes(marker))) return;
  await request(`/repos/${repo}/issues/${number}/comments`, {method: 'POST', body: {body: `${body}\n\n${marker}`}});
}

async function reportAuthorizedIssue(number, code, message) {
  const marker = `<!-- activity-log-automation:${number}:${code} -->`;
  await addCommentOnce(number, marker, `Activity Log の自動処理を停止しました。\n\n理由: ${message}（${code}）\n\n実行記録: ${runUrl}`);
}

function git(args, extra = {}) {
  return execFileSync('git', args, {cwd: rootDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...extra}).trim();
}

function gitWithToken(args) {
  const extraHeader = `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`;
  git(['-c', `http.https://github.com/.extraheader=${extraHeader}`, ...args]);
}

export async function pullRequestForBranch(branch, requestFn = request) {
  const {data} = await requestFn(`/repos/${repo}/pulls?state=all&head=${owner}:${branch}&base=main&per_page=100`);
  const listedPull = data.find((pull) => pull.head.ref === branch) ?? null;
  if (!listedPull) return null;
  // The list endpoint omits `merged`; fetch the individual PR before making
  // recovery decisions that depend on its merge state and merge commit SHA.
  return (await requestFn(`/repos/${repo}/pulls/${listedPull.number}`)).data;
}

export function assertMonthContentMatchesTask(content, task) {
  const [, month, day] = task.targetDate.match(/^\d{4}-(\d{2})-(\d{2})$/);
  const heading = `## ${Number(month)}月${Number(day)}日 {/* #${task.targetDate} */}`;
  const lines = content.split(/\r?\n/);
  const start = lines.indexOf(heading);
  if (start < 0) stop('unavailable', 'EXISTING_PR_TARGET_MISSING', '既存 PR に対象日の見出しがありません');
  const entries = [];
  const targetSource = task.source ?? 'ChatGPT';
  let currentSource = 'ChatGPT';
  for (let index = start + 1; index < lines.length && !lines[index].startsWith('## ') && lines[index] !== '</div>'; index += 1) {
    const sourceHeading = lines[index].match(/^### (.+)$/u);
    if (!lines[index].trim()) continue;
    if (sourceHeading) {
      if (sourceHeading[1].length > 40 || sourceHeading[1] !== sourceHeading[1].trim()
        || !/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(sourceHeading[1])) {
        stop('unavailable', 'EXISTING_PR_TARGET_INVALID', '既存 PR の対象日の記録形式が想定外です');
      }
      currentSource = sourceHeading[1];
    } else if (lines[index].startsWith('- ')) {
      if (currentSource === targetSource) entries.push(lines[index].slice(2));
    } else {
      stop('unavailable', 'EXISTING_PR_TARGET_INVALID', '既存 PR の対象日の記録形式が想定外です');
    }
  }
  if (JSON.stringify(entries) !== JSON.stringify(task.activityEntries)) stop('unavailable', 'EXISTING_PR_CONTENT_MISMATCH', '既存 PR の活動記録が最新 Issue と一致しません');
}

export function isExpectedYearCategory(content, year) {
  let category;
  try { category = JSON.parse(content); } catch { return false; }
  const expectedCategory = {
    label: `${year}年`,
    position: -Number(year),
    collapsible: true,
    collapsed: false,
  };
  return Boolean(category && typeof category === 'object' && !Array.isArray(category)
    && JSON.stringify(Object.keys(category).sort()) === JSON.stringify(Object.keys(expectedCategory).sort())
    && Object.entries(expectedCategory).every(([key, value]) => category[key] === value));
}

async function assertPullRequestMatchesTask(pull, task, expectedFiles) {
  const {data: files, headers} = await request(`/repos/${repo}/pulls/${pull.number}/files?per_page=100`);
  const actualFiles = Array.isArray(files) ? files.map(({filename}) => filename).sort() : [];
  const expected = expectedFiles.map(repositoryPath).sort();
  if ((headers.get('link') ?? '').includes('rel="next"')
    || actualFiles.length !== expected.length
    || actualFiles.some((file, index) => file !== expected[index])) {
    stop('unavailable', 'EXISTING_PR_DIFF_UNEXPECTED', '既存 PR の差分が対象月ファイルと必要な年カテゴリ設定だけではありません');
  }
  const filePath = monthPath(task.targetDate);
  const {data: file} = await request(`/repos/${repo}/contents/${repositoryPath(filePath)}?ref=${pull.head.sha}`);
  if (file.encoding !== 'base64' || typeof file.content !== 'string') stop('unavailable', 'EXISTING_PR_CONTENT_UNAVAILABLE', '既存 PR の対象月ファイルを取得できません');
  assertMonthContentMatchesTask(Buffer.from(file.content, 'base64').toString('utf8'), task);
  const categoryPath = expectedFiles.find((expectedPath) => expectedPath.endsWith('/_category_.json'));
  if (categoryPath) {
    const repositoryCategoryPath = repositoryPath(categoryPath);
    const {data: categoryFile} = await request(`/repos/${repo}/contents/${repositoryCategoryPath}?ref=${pull.head.sha}`);
    if (categoryFile.type !== 'file' || categoryFile.path !== repositoryCategoryPath
      || categoryFile.encoding !== 'base64' || typeof categoryFile.content !== 'string') {
      stop('unavailable', 'NEW_YEAR_CATEGORY_UNAVAILABLE', '新しい年のカテゴリ設定を取得できません');
    }
    if (!isExpectedYearCategory(Buffer.from(categoryFile.content, 'base64').toString('utf8'), task.targetDate.slice(0, 4))) {
      stop('unavailable', 'NEW_YEAR_CATEGORY_MISMATCH', '新しい年のカテゴリ設定が既存の年表示形式と一致しません');
    }
  }
}

async function updateExistingPullRequest(pull, baseHead) {
  if (pull.base.sha === baseHead) return pull;
  await request(`/repos/${repo}/pulls/${pull.number}/update-branch`, {
    method: 'PUT',
    body: {expected_head_sha: pull.head.sha},
  });
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const currentPull = (await request(`/repos/${repo}/pulls/${pull.number}`)).data;
    if (currentPull.state !== 'open' || currentPull.base.ref !== 'main') {
      stop('unavailable', 'EXISTING_PR_NOT_OPEN', '既存の自動生成 PR が更新中に open ではなくなりました');
    }
    if (currentPull.base.sha === baseHead && currentPull.head.sha !== pull.head.sha) return currentPull;
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  stop('unavailable', 'EXISTING_PR_UPDATE_TIMEOUT', '既存の自動生成 PR を最新 main へ追従できませんでした');
}

async function createOrReusePullRequest(task, filePath, expectedFiles, baseHead, number) {
  const branch = `automation/activity-log-issue-${number}`;
  let pull = await pullRequestForBranch(branch);
  if (!pull) {
    git(['fetch', '--no-tags', 'origin', 'main']);
    const fetchedHead = git(['rev-parse', 'FETCH_HEAD']);
    if (fetchedHead !== baseHead) stop('unavailable', 'REMOTE_MAIN_CHANGED', 'PR 作成前に main が更新されたため変更を提案しません');
    git(['checkout', '-B', branch, 'FETCH_HEAD']);
    const changed = git(['status', '--porcelain', '--', ...expectedFiles]);
    if (!changed) stop('failed', 'HANDLER_DID_NOT_CHANGE', 'Handler は更新済みと返しましたが対象ファイルの変更がありません');
    git(['config', 'user.name', 'Activity Log Automation']);
    git(['config', 'user.email', 'activity-log-automation[bot]@users.noreply.github.com']);
    git(['add', '--', ...expectedFiles]);
    git(['commit', '-m', `Activity Log ${task.targetDate} を更新`]);
    gitWithToken(['push', '--set-upstream', 'origin', branch]);
    const created = await request(`/repos/${repo}/pulls`, {method: 'POST', body: {
      title: `Activity Log ${task.targetDate} を更新`,
      head: branch,
      base: 'main',
      body: `Issue #${number} の認可・入力・最新状態を検証し、Handler が対象月ファイル${expectedFiles.length > 1 ? 'と新しい年カテゴリ設定' : ''}を更新しました。\n\n- 対象日: ${task.targetDate}\n- 更新ファイル: ${expectedFiles.map((file) => `\`${repositoryPath(file)}\``).join(', ')}\n- Issue: https://github.com/${repo}/issues/${number}\n- 実行: ${runUrl}`,
    }});
    pull = created.data;
  }
  if (pull.state !== 'open' || pull.base.ref !== 'main') stop('unavailable', 'EXISTING_PR_NOT_OPEN', '既存の自動生成 PR が open ではありません');
  await assertPullRequestMatchesTask(pull, task, expectedFiles);
  pull = await updateExistingPullRequest(pull, baseHead);
  await assertPullRequestMatchesTask(pull, task, expectedFiles);
  return pull;
}

async function enableAutoMerge(pull) {
  const query = 'mutation($id: ID!) { enablePullRequestAutoMerge(input: {pullRequestId: $id, mergeMethod: SQUASH}) { pullRequest { id state mergedAt } } }';
  const result = await request('https://api.github.com/graphql', {method: 'POST', body: {query, variables: {id: pull.node_id}}});
  if (result.data?.errors?.length || !result.data?.data?.enablePullRequestAutoMerge?.pullRequest) {
    if (result.data?.errors?.some((error) => error.message?.includes('clean status'))) {
      await mergeCleanPullRequest(pull.number, pull.head.sha);
      return;
    }
    stop('unavailable', 'AUTO_MERGE_UNAVAILABLE', 'Pull Request の自動マージを有効化できません。リポジトリ設定・必須チェック・App 権限を確認してください');
  }
}

async function waitForRequiredBuild(headSha) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const {data} = await request(`/repos/${repo}/actions/workflows/deploy.yml/runs?head_sha=${headSha}&event=pull_request&per_page=100`);
    const run = data.workflow_runs?.find((item) => item.head_sha === headSha && item.event === 'pull_request');
    if (run?.conclusion === 'failure' || run?.conclusion === 'cancelled') {
      stop('unavailable', 'PR_BUILD_FAILED', `自動生成 PR の必須 build が ${run.conclusion} でした`);
    }
    if (run?.conclusion === 'success') {
      const jobs = (await request(`/repos/${repo}/actions/runs/${run.id}/jobs?per_page=100`)).data.jobs ?? [];
      const build = jobs.find((job) => job.name === 'build');
      if (build?.conclusion === 'success') return run;
      if (build?.conclusion === 'failure' || build?.conclusion === 'cancelled') {
        stop('unavailable', 'PR_BUILD_FAILED', `自動生成 PR の必須 build が ${build.conclusion} でした`);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 10_000));
  }
  stop('unavailable', 'PR_BUILD_TIMEOUT', '自動生成 PR の必須 build を時間内に確認できませんでした');
}

function sameActivityTask(left, right) {
  return left.targetDate === right.targetDate
    && left.source === right.source
    && JSON.stringify(left.activityEntries) === JSON.stringify(right.activityEntries);
}

async function requiredBuildSucceeded(headSha) {
  const {data} = await request(`/repos/${repo}/actions/workflows/deploy.yml/runs?head_sha=${headSha}&event=pull_request&per_page=100`);
  const run = data.workflow_runs?.find((item) => item.head_sha === headSha && item.event === 'pull_request' && item.conclusion === 'success');
  if (!run) return false;
  const jobs = (await request(`/repos/${repo}/actions/runs/${run.id}/jobs?per_page=100`)).data.jobs ?? [];
  return jobs.some((job) => job.name === 'build' && job.conclusion === 'success');
}

async function mergeCleanPullRequest(number, expectedHead) {
  const pull = (await request(`/repos/${repo}/pulls/${number}`)).data;
  const [mainHead, buildSucceeded] = await Promise.all([getMainHead(), requiredBuildSucceeded(expectedHead)]);
  if (pull.state !== 'open' || pull.head.sha !== expectedHead || pull.base.sha !== mainHead
    || pull.mergeable !== true || pull.mergeable_state !== 'clean' || !buildSucceeded) {
    stop('unavailable', 'CLEAN_PR_REQUIREMENTS_UNCONFIRMED', 'PR は自動マージ設定後に mergeable になりましたが、最新 main と必須 build を確認できずマージを停止しました');
  }
  const {data} = await request(`/repos/${repo}/pulls/${number}/merge`, {
    method: 'PUT',
    body: {sha: expectedHead, merge_method: 'squash'},
  });
  if (data?.merged !== true) stop('unavailable', 'PR_MERGE_REJECTED', 'Required checks を迂回せずに PR をマージできませんでした');
}

async function waitForMerge(number) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const pull = (await request(`/repos/${repo}/pulls/${number}`)).data;
    if (pull.merged) return pull;
    if (pull.state !== 'open') stop('unavailable', 'PR_CLOSED_UNMERGED', '自動生成 PR がマージされずに閉じられました');
    await new Promise((resolve) => setTimeout(resolve, 10_000));
  }
  stop('unavailable', 'PR_MERGE_TIMEOUT', '必須チェック完了後の自動マージを時間内に確認できませんでした');
}

async function waitForPages(sha) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const {data} = await request(`/repos/${repo}/actions/workflows/deploy.yml/runs?head_sha=${sha}&event=push&per_page=100`);
    const run = data.workflow_runs?.find((item) => item.head_sha === sha && item.event === 'push');
    if (run?.conclusion === 'failure' || run?.conclusion === 'cancelled') stop('unavailable', 'PAGES_DEPLOY_FAILED', `main 反映後の Pages build/deploy が ${run.conclusion} でした`);
    if (run?.conclusion === 'success') {
      const jobs = (await request(`/repos/${repo}/actions/runs/${run.id}/jobs?per_page=100`)).data.jobs ?? [];
      if (jobs.some((job) => job.name === 'deploy' && job.conclusion === 'success')) return run;
      if (jobs.some((job) => job.name === 'deploy' && ['failure', 'cancelled'].includes(job.conclusion))) stop('unavailable', 'PAGES_DEPLOY_FAILED', 'GitHub Pages deploy job が成功しませんでした');
    }
    await new Promise((resolve) => setTimeout(resolve, 10_000));
  }
  stop('unavailable', 'PAGES_DEPLOY_TIMEOUT', '対象コミットの Pages 公開成功を時間内に確認できませんでした');
}

export function toVisibleActivityText(markdown) {
  return markdown
    .replace(/\[([^\]]+)\]\([^)]+\)/gu, '$1')
    .replace(/\*\*(.+?)\*\*/gu, '$1')
    .replace(/\*(.+?)\*/gu, '$1')
    .replace(/__(.+?)__/gu, '$1')
    .replace(/_(.+?)_/gu, '$1')
    .replace(/~~(.+?)~~/gu, '$1')
    .replace(/`+(.+?)`+/gu, '$1')
    .replace(/\\([\\`*_{}\[\]()#+\-.!])/gu, '$1')
    .replace(/\s+/gu, ' ')
    .trim();
}

const inlineTagPattern = /<\/?(?:a|abbr|b|bdi|bdo|cite|code|data|del|dfn|em|i|ins|kbd|mark|q|s|samp|small|span|strong|sub|sup|time|u|var|wbr)(?:\s[^>]*)?\/?>/giu;

export function htmlToVisibleText(html) {
  return html
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/giu, ' ')
    .replace(/<!--[\s\S]*?-->/gu, ' ')
    // インライン要素のタグは文中にあるため空白を入れずに除き、Markdown 表示文と同じ連続した文字列にする。
    .replace(inlineTagPattern, '')
    .replace(/<[^>]*>/gu, ' ')
    .replace(/&nbsp;|&#160;/giu, ' ')
    .replace(/&quot;/giu, '"')
    .replace(/&#x27;|&#39;/giu, "'")
    .replace(/&lt;/giu, '<')
    .replace(/&gt;/giu, '>')
    .replace(/&amp;/giu, '&')
    .replace(/&#(?:x([0-9a-f]+)|(\d+));/giu, (entity, hexadecimal, decimal) => {
      const codePoint = Number.parseInt(hexadecimal ?? decimal, hexadecimal ? 16 : 10);
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : ' ';
    })
    .replace(/\s+/gu, ' ')
    .trim();
}

async function verifyPublicActivity(task) {
  const [year, month, day] = task.targetDate.split('-');
  const url = `https://atelier-yuu.dev/docs/activity-log/${year}/${year}-${month}`;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const response = await fetch(url, {headers: {'Cache-Control': 'no-cache'}});
    if (response.ok) {
      const visiblePage = htmlToVisibleText(await response.text());
      const hasDate = visiblePage.includes(`${Number(month)}月${Number(day)}日`);
      const hasEntries = task.activityEntries.every((entry) => visiblePage.includes(toVisibleActivityText(entry)));
      if (hasDate && hasEntries) return url;
    }
    await new Promise((resolve) => setTimeout(resolve, 10_000));
  }
  stop('unavailable', 'PUBLIC_ACTIVITY_NOT_VISIBLE', 'Pages deploy は成功しましたが、公開ページ上で対象日と活動内容を確認できませんでした');
}

async function completeIssue(number, task, pull, deployRun, publicUrl) {
  const marker = `<!-- activity-log-automation:${number}:completed -->`;
  await addCommentOnce(number, marker,
    `Activity Log の更新が完了しました。\n\n- 対象日: ${task.targetDate}\n- Pull Request: ${pull.html_url}\n- 公開ページ: ${publicUrl}\n- Pages deploy: ${deployRun.html_url}\n- 実行: ${runUrl}`);
  await request(`/repos/${repo}/issues/${number}`, {method: 'PATCH', body: {state: 'closed', state_reason: 'completed'}});
}

async function run() {
  const number = Number(process.env.ISSUE_NUMBER);
  if (!token || !Number.isSafeInteger(number) || number < 1) stop('rejected', 'INPUT_INVALID', 'Issue 番号または実行トークンを確認できません');
  const baseHead = git(['rev-parse', 'HEAD']);
  const initial = await getIssue(number);
  if (initial.pull_request || initial.state !== 'open' || typeof initial.title !== 'string' || !initial.title.startsWith(issuePrefix)) return;
  const initialAuthorization = authorizeActivityLogIssue(initial, ['Yuu503']);
  if (initialAuthorization.status !== 'authorized') return;

  const latest = await validateLatest(number, baseHead);
  const {validation, monthRecord} = latest;
  if (validation.status === 'out_of_scope') return;
  const alreadyApplied = validation.status === 'rejected' && ['SOURCE_ALREADY_RECORDED', 'DATE_ALREADY_RECORDED'].includes(validation.reason?.code);
  const replay = alreadyApplied ? recoverPreviouslyAppliedTask(latest.trustedIssue) : null;
  if (validation.status !== 'valid' && replay?.status !== 'valid') {
    const failure = replay?.reason ? replay : validation;
    await reportAuthorizedIssue(number, failure.reason.code, failure.reason.message);
    return;
  }
  const task = validation.status === 'valid' ? validation.task : replay.task;
  const filePath = monthPath(task.targetDate);
  const expectedFiles = [filePath];
  if (validation.status === 'valid' && monthRecord.status === 'absent' && monthRecord.yearExists === false) {
    expectedFiles.push(`content/activity-log/${task.targetDate.slice(0, 4)}/_category_.json`);
  }
  if (alreadyApplied) {
    const pull = await pullRequestForBranch(`automation/activity-log-issue-${number}`);
    if (!pull?.merged || !pull.merge_commit_sha || pull.base.ref !== 'main') {
      await reportAuthorizedIssue(number, 'ALREADY_APPLIED_NEEDS_PUBLICATION_EVIDENCE', '同じ内容は main に存在しますが、対応するマージ済み PR を確認できないため Issue を close しません');
      return;
    }
    await assertPullRequestMatchesTask(pull, task, [filePath]);
    const mainRecord = await getMonthRecord(task.targetDate, await getMainHead(), task.source);
    if (mainRecord.status !== 'present' || !mainRecord.sourceExists) stop('unavailable', 'MERGED_CONTENT_NOT_ON_MAIN', '対象日の同じ情報源の記録が main にあることを確認できません');
    assertMonthContentMatchesTask(mainRecord.content, task);
    const deployed = await waitForPages(pull.merge_commit_sha);
    const publicUrl = await verifyPublicActivity(task);
    await completeIssue(number, task, pull, deployed, publicUrl);
    return;
  }
  const checkedOutMonth = await readFile(path.join(rootDir, filePath), 'utf8').catch((error) => error.code === 'ENOENT' ? null : Promise.reject(error));
  if (checkedOutMonth !== monthRecord.content) {
    await reportAuthorizedIssue(number, 'CHECKOUT_CONTENT_MISMATCH', '作業ツリーと GitHub 上の月次記録が一致しません。ローカル状態を変更せず停止しました');
    return;
  }
  const handlerResult = await applyActivityLogTask(task, {
    rootDir,
    revalidate: async () => (await validateLatest(number, baseHead)).validation,
  });
  if (handlerResult.status === 'rejected' || handlerResult.status === 'unavailable' || handlerResult.status === 'failed') {
    await reportAuthorizedIssue(number, handlerResult.reason.code, handlerResult.reason.message);
    return;
  }
  if (handlerResult.status === 'unchanged') {
    await reportAuthorizedIssue(number, 'ALREADY_APPLIED_NEEDS_PUBLICATION_EVIDENCE', '同じ内容は作業時点で既に存在しますが、対応する今回のマージ済み PR を確認できないため Issue を close しません');
    return;
  }

  const pull = await createOrReusePullRequest(task, filePath, expectedFiles, baseHead, number);
  await waitForRequiredBuild(pull.head.sha);
  const currentPull = (await request(`/repos/${repo}/pulls/${pull.number}`)).data;
  if (currentPull.state !== 'open' || currentPull.head.sha !== pull.head.sha
    || currentPull.base.ref !== 'main' || currentPull.base.sha !== baseHead) {
    stop('unavailable', 'PR_CHANGED_DURING_BUILD', '必須 build 後に PR の head または base が変わったため、自動マージを停止しました');
  }
  const latestBeforeMerge = await validateLatest(number, baseHead);
  if (latestBeforeMerge.validation.status !== 'valid' || !sameActivityTask(task, latestBeforeMerge.validation.task)) {
    stop('unavailable', 'ISSUE_CHANGED_BEFORE_MERGE', 'PR の build 中に Issue の認可状態または公開用活動内容が変わったため、自動マージを停止しました');
  }
  await assertPullRequestMatchesTask(currentPull, latestBeforeMerge.validation.task, expectedFiles);
  await enableAutoMerge(currentPull);
  const merged = await waitForMerge(currentPull.number);
  const deployed = await waitForPages(merged.merge_commit_sha);
  const publicUrl = await verifyPublicActivity(task);
  await completeIssue(number, task, pull, deployed, publicUrl);
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : null;
if (process.env.GITHUB_ACTIONS === 'true' && invokedPath === fileURLToPath(import.meta.url)) {
  run().catch(async (error) => {
    const number = Number(process.env.ISSUE_NUMBER);
    if (error.status && Number.isSafeInteger(number) && number > 0) {
      try {
        const issue = await getIssue(number);
        if (issue.state === 'open' && issue.title?.startsWith(issuePrefix)
          && authorizeActivityLogIssue(issue, ['Yuu503']).status === 'authorized') {
          await reportAuthorizedIssue(number, error.code ?? 'AUTOMATION_STOPPED', error.message);
        }
      } catch { /* Preserve the original failure without unsafe fallback writes. */ }
    }
    process.stderr.write(`${error.message ?? 'Activity Log automation failed'}\n`);
    process.exitCode = 1;
  });
}

