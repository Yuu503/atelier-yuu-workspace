export const activityLogIssueContract = Object.freeze({
  titlePrefix: 'Activity Log 更新依頼 - ',
  issueType: 'Operation',
  labels: Object.freeze(['activity-log', 'automated']),
  headings: Object.freeze([
    '対象日（JST）',
    '情報源',
    '依頼種別',
    '情報収集結果',
    '公開用活動記録',
    '情報収集元',
    '公開可否',
  ]),
  taskKinds: Object.freeze(['新規追加', '既存日の訂正']),
  collectionResults: Object.freeze(['活動あり']),
  publicConfirmation: '個人として公開可能と確認済み',
  defaultSource: 'ChatGPT',
});
const {titlePrefix, issueType: requiredIssueType, labels: requiredLabels, headings} = activityLogIssueContract;
const optionalLegacyHeadings = Object.freeze(['情報源']);

function validSource(value) {
  return typeof value === 'string' && value.length <= 40 && value === value.trim()
    && /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(value);
}

function result(status, stage, code, message) {
  return {status, stage, reason: {code, message}};
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1) return false;
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function normalizeBodyDate(value) {
  const match = value.match(/^(\d{4}-\d{2}-\d{2})(?:（JST）)?$/);
  return match && validDate(match[1]) ? match[1] : null;
}

function normalizeBody(body) {
  if (typeof body !== 'string') return null;
  return body.replaceAll('\r\n', '\n').replaceAll('\r', '\n');
}

function parseSections(body) {
  const sections = new Map();
  let current;
  for (const line of body.split('\n')) {
    const match = line.match(/^### ([^\n]+)$/);
    if (match) {
      const heading = match[1];
      if (headings.includes(heading) || optionalLegacyHeadings.includes(heading)) {
        if (sections.has(heading)) return {error: 'DUPLICATE_HEADING'};
        sections.set(heading, []);
        current = heading;
      } else {
        current = undefined;
      }
      continue;
    }
    if (current) sections.get(current).push(line);
  }

  const missing = headings.filter((heading) => !optionalLegacyHeadings.includes(heading) && !sections.has(heading));
  if (missing.length) return {error: 'MISSING_HEADING', missing};
  const positions = headings.filter((heading) => sections.has(heading)).map((heading) => body.indexOf(`### ${heading}\n`));
  if (positions.some((position, index) => index > 0 && position <= positions[index - 1])) {
    return {error: 'HEADING_ORDER'};
  }
  return {sections: Object.fromEntries([...sections].map(([key, lines]) => [key, lines.join('\n').trim()]))};
}

export function authorizeActivityLogIssue(issue, allowedAuthorLogins) {
  if (typeof issue?.user?.login !== 'string' || !Array.isArray(allowedAuthorLogins)) {
    return result('unavailable', 'authorization', 'TRUSTED_AUTHOR_METADATA_MISSING', 'GitHub 投稿者情報または許可投稿者設定を確認できません');
  }
  if (allowedAuthorLogins.length === 0 || allowedAuthorLogins.some((login) => typeof login !== 'string')) {
    return result('unavailable', 'authorization', 'ALLOWLIST_UNAVAILABLE', '許可投稿者設定が空、または不正です');
  }
  const author = issue.user.login.toLowerCase();
  if (!allowedAuthorLogins.some((login) => login.toLowerCase() === author)) {
    return result('rejected', 'authorization', 'UNAUTHORIZED_AUTHOR', '投稿者は許可リストにありません');
  }
  return {status: 'authorized', authorLogin: issue.user.login};
}

export function validateActivityLogIssueMetadata(issue) {
  if (!Object.hasOwn(issue ?? {}, 'type') || !Object.hasOwn(issue ?? {}, 'labels')) {
    return result('unavailable', 'metadata', 'ISSUE_METADATA_UNAVAILABLE', 'GitHub Issue Type またはラベルのメタデータを取得できません');
  }
  if (issue.type !== null && (typeof issue.type !== 'object' || typeof issue.type.name !== 'string')) {
    return result('unavailable', 'metadata', 'ISSUE_TYPE_METADATA_INVALID', 'GitHub Issue Type のメタデータ形式を確認できません');
  }
  if (!Array.isArray(issue.labels) || issue.labels.some((label) => !label || typeof label !== 'object' || typeof label.name !== 'string')) {
    return result('unavailable', 'metadata', 'ISSUE_LABEL_METADATA_INVALID', 'GitHub ラベルのメタデータ形式を確認できません');
  }
  if (issue.type !== null && issue.type.name !== requiredIssueType) {
    return result('rejected', 'metadata', 'ISSUE_TYPE_MISMATCH', '設定された Issue Type は Operation である必要があります');
  }
  const labels = new Set(issue.labels.map(({name}) => name));
  const missing = requiredLabels.filter((label) => !labels.has(label));
  if (missing.length) {
    return {...result('rejected', 'metadata', 'REQUIRED_LABELS_MISSING', '必須ラベルが不足しています'), missing};
  }
  return {status: 'metadata_valid', issueType: issue.type?.name ?? null, labels: requiredLabels};
}

export function validateActivityLogIssueInput(issue) {
  if (typeof issue?.title !== 'string' || !issue.title.startsWith(titlePrefix)) {
    return result('out_of_scope', 'classification', 'NOT_ACTIVITY_LOG_REQUEST', 'Activity Log 更新依頼のタイトルではありません');
  }

  const titleDate = issue.title.slice(titlePrefix.length);
  if (!validDate(titleDate)) {
    return result('rejected', 'syntax', 'INVALID_TITLE_DATE', 'タイトルの日付が実在する YYYY-MM-DD ではありません');
  }

  const body = normalizeBody(issue.body);
  if (body === null) return result('rejected', 'syntax', 'BODY_NOT_TEXT', 'Issue 本文が文字列ではありません');
  const parsed = parseSections(body);
  if (parsed.error) {
    if (parsed.error === 'MISSING_HEADING') {
      return {...result('rejected', 'syntax', parsed.error, '必須見出しが不足しています'), missing: parsed.missing};
    }
    return result('rejected', 'syntax', parsed.error, parsed.error === 'DUPLICATE_HEADING' ? '必須見出しが重複しています' : '必須見出しの順序が登録仕様と異なります');
  }

  const values = parsed.sections;
  const targetDate = normalizeBodyDate(values['対象日（JST）']);
  if (!targetDate) {
    return result('rejected', 'syntax', 'INVALID_BODY_DATE', '本文の日付は実在する YYYY-MM-DD 形式（旧形式 YYYY-MM-DD（JST）も可）で指定してください');
  }
  if (targetDate !== titleDate) return result('rejected', 'syntax', 'TITLE_BODY_DATE_MISMATCH', 'タイトルと本文の日付が一致しません');

  const sourceSection = body.match(/^### 情報源\n([^\n]*)$/m);
  const source = sourceSection?.[1] ?? activityLogIssueContract.defaultSource;
  if (!validSource(source)) return result('rejected', 'syntax', 'INVALID_SOURCE', '情報源は40文字以内の文字・数字・空白・ピリオド・ハイフン・アンダースコアで指定してください');

  const taskKind = values['依頼種別'];
  if (!activityLogIssueContract.taskKinds.includes(taskKind)) {
    return result('rejected', 'syntax', 'INVALID_TASK_KIND', '依頼種別が許容値ではありません');
  }
  const collectionResult = values['情報収集結果'];
  if (!activityLogIssueContract.collectionResults.includes(collectionResult)) {
    return result('rejected', 'syntax', 'INVALID_COLLECTION_RESULT', '情報収集結果は「活動あり」のみ対象です');
  }

  const activityEntries = values['公開用活動記録'].split('\n').map((line) => line.trim()).filter(Boolean);
  if (!activityEntries.length || activityEntries.some((line) => !line.startsWith('- ') || line.slice(2).trim().length === 0)) {
    return result('rejected', 'syntax', 'INVALID_ACTIVITY_ENTRIES', '公開用活動記録は空でない箇条書きで指定してください');
  }
  const sources = values['情報収集元'].split('\n').map((line) => line.trim()).filter(Boolean);
  if (!sources.length || sources.some((line) => !line.startsWith('- ') || line.slice(2).trim().length === 0)) {
    return result('rejected', 'syntax', 'INVALID_SOURCES', '情報収集元は空でない箇条書きで指定してください');
  }
  if (values['公開可否'] !== `- [x] ${activityLogIssueContract.publicConfirmation}`) {
    return result('rejected', 'syntax', 'PUBLIC_CONFIRMATION_MISSING', '公開可否の確認チェックがありません');
  }

  return {status: 'parsed', task: {targetDate, source, taskKind, collectionResult, activityEntries: activityEntries.map((line) => line.slice(2).trim()), sources: sources.map((line) => line.slice(2).trim())}};
}

function isActivityRequest(issue) {
  if (typeof issue?.title === 'string' && issue.title.startsWith(titlePrefix)) return true;
  const body = normalizeBody(issue?.body);
  return body !== null && /^#{2,3} 対象日（JST）$/m.test(body) && /^#{2,3} 依頼種別$/m.test(body);
}

function hasActivityRequestDate(issue, targetDate) {
  if (typeof issue?.title === 'string' && issue.title.startsWith(titlePrefix)) {
    const titleDate = issue.title.slice(titlePrefix.length);
    if (validDate(titleDate) && titleDate === targetDate) return true;
  }
  const body = normalizeBody(issue?.body);
  const bodyDate = body?.match(/^#{2,3} 対象日（JST）\n([^\n]*)$/m)?.[1];
  return bodyDate !== undefined && normalizeBodyDate(bodyDate) === targetDate;
}

function activityRequestSource(issue) {
  const body = normalizeBody(issue?.body);
  if (body === null) return activityLogIssueContract.defaultSource;
  const match = body.match(/^### 情報源\n([^\n]*)$/m);
  if (!match) return activityLogIssueContract.defaultSource;
  return validSource(match[1]) ? match[1] : null;
}

export function validateActivityLogIssueState(task, state) {
  if (!state || state.issuesComplete !== true || !Array.isArray(state.issues)) {
    return result('unavailable', 'state', 'ISSUE_LIST_INCOMPLETE', 'open・closed を含む Issue 一覧を完全に確認できません');
  }
  const monthRecord = state.monthRecord;
  const monthStateValid = monthRecord?.status === 'absent'
    ? monthRecord.dateExists === false && monthRecord.sourceExists === false
    : monthRecord?.status === 'present' && typeof monthRecord.dateExists === 'boolean'
      && typeof monthRecord.sourceExists === 'boolean';
  if (!monthStateValid) return result('unavailable', 'state', 'MONTH_RECORD_UNAVAILABLE', '対象月の有無または内容を信頼できる状態で確認できません');

  const duplicates = state.issues.filter((issue) => issue?.number !== state.currentIssueNumber
    && isActivityRequest(issue)
    && hasActivityRequestDate(issue, task.targetDate)
    && (activityRequestSource(issue) === null || activityRequestSource(issue) === task.source));
  if (duplicates.length) {
    return {...result('rejected', 'state', 'DUPLICATE_ISSUE', '同じ日付・情報源の Activity Log 更新依頼が既に存在します'), duplicates: duplicates.map(({number, state: issueState}) => ({number, state: issueState}))};
  }

  if (task.taskKind === '新規追加' && monthRecord.sourceExists) {
    return result('rejected', 'state', 'SOURCE_ALREADY_RECORDED', '対象日の同じ情報源の記録が既に存在するため新規追加できません');
  }
  if (task.taskKind === '既存日の訂正' && !monthRecord.sourceExists) {
    return result('rejected', 'state', 'CORRECTION_TARGET_MISSING', '訂正対象となる日次記録が存在しません');
  }
  return {status: 'state_valid', task};
}

export function validateActivityLogIssue(issue, trustedContext) {
  if (typeof issue?.title !== 'string' || !issue.title.startsWith(titlePrefix)) {
    return result('out_of_scope', 'classification', 'NOT_ACTIVITY_LOG_REQUEST', 'Activity Log 更新依頼のタイトルではありません');
  }
  const authorization = authorizeActivityLogIssue(issue, trustedContext?.allowedAuthorLogins);
  if (authorization.status !== 'authorized') return authorization;
  const metadata = validateActivityLogIssueMetadata(issue);
  if (metadata.status !== 'metadata_valid') return metadata;
  const input = validateActivityLogIssueInput(issue);
  if (input.status !== 'parsed') return input;
  const state = validateActivityLogIssueState(input.task, {
    ...trustedContext?.state,
    currentIssueNumber: issue.number,
  });
  if (state.status !== 'state_valid') return state;
  return {
    status: 'valid',
    task: {
      issueNumber: issue.number,
      authorLogin: authorization.authorLogin,
      issueType: metadata.issueType,
      labels: metadata.labels,
      title: issue.title,
      ...state.task,
    },
  };
}
