import {createHash, randomUUID} from 'node:crypto';
import {link, lstat, mkdir, open, readFile, readdir, realpath, rename, rm, rmdir, stat} from 'node:fs/promises';
import path from 'node:path';

const prefix = 'Activity Log 更新依頼 - ';
const requiredLabels = ['activity-log', 'automated'];

function result(status, code, message, extra = {}) {
  return {status, reason: {code, message}, ...extra};
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return year > 0 && date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function validateTask(task) {
  if (!task || typeof task !== 'object' || !validDate(task.targetDate)) {
    return 'TARGET_DATE_INVALID';
  }
  if (!['新規追加', '既存日の訂正'].includes(task.taskKind)
    || typeof task.source !== 'string' || task.source.length > 40 || task.source !== task.source.trim()
    || !/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(task.source)
    || task.collectionResult !== '活動あり'
    || !Number.isInteger(task.issueNumber) || task.issueNumber < 1
    || typeof task.authorLogin !== 'string' || !task.authorLogin
    || !Array.isArray(task.labels) || requiredLabels.some((label) => !task.labels.includes(label))) {
    return 'VALIDATED_TASK_INVALID';
  }
  if (!Array.isArray(task.activityEntries) || task.activityEntries.length === 0
    || task.activityEntries.some((line) => !safeEntry(line))) {
    return 'ACTIVITY_ENTRIES_INVALID';
  }
  return null;
}

function safeEntry(value) {
  return typeof value === 'string' && value.trim() === value && value.length > 0
    && !/[\r\n\u0000-\u001f\u007f-\u009f]/u.test(value)
    && !/^#{1,6}\s|^```/u.test(value)
    && !/<\s*\/?\s*[A-Za-z!][^>]*>/u.test(value);
}

function monthPathFor(rootDir, date) {
  const [year, month] = date.split('-');
  const root = path.resolve(rootDir);
  const target = path.resolve(root, 'content', 'activity-log', year, `${year}-${month}.md`);
  const relative = path.relative(root, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return {root, target, year, month};
}

function parseMonth(content, year, month) {
  const newline = content.includes('\r\n') ? '\r\n' : '\n';
  if ((content.includes('\r') && newline === '\n')
    || (newline === '\r\n' && content.replaceAll('\r\n', '').includes('\n'))) return null;
  const lines = content.split(/\r?\n/);
  if (lines[0] !== '---' || lines.indexOf('---', 1) < 0) return null;
  const fmEnd = lines.indexOf('---', 1);
  const title = `${year}年${Number(month)}月`;
  if (!lines.slice(1, fmEnd).includes(`title: ${title}`)) return null;
  const openIndex = lines.indexOf('<div className="activityLogMonth">', fmEnd + 1);
  if (openIndex < 0 || lines.lastIndexOf('</div>') <= openIndex) return null;
  const closeIndex = lines.lastIndexOf('</div>');
  if (lines.slice(fmEnd + 1, openIndex).some((line) => line.trim())
    || lines.slice(closeIndex + 1).some((line) => line.trim())
    || lines.filter((line) => line === '<div className="activityLogMonth">').length !== 1
    || lines.filter((line) => line === '</div>').length !== 1) return null;

  const records = [];
  for (let index = openIndex + 1; index < closeIndex; index += 1) {
    const line = lines[index];
    if (!line.trim()) continue;
    const heading = line.match(/^## (\d{1,2})月(\d{1,2})日 \{\/\* #(\d{4}-\d{2}-\d{2}) \*\/\}$/);
    if (!heading) return null;
    const [, headingMonth, day, date] = heading;
    if (Number(headingMonth) !== Number(month) || date !== `${year}-${month}-${day.padStart(2, '0')}` || !validDate(date)) return null;
    const start = index;
    const sourceRecords = [];
    const sourceNames = new Set();
    let current;
    let sawSourceHeading = false;
    for (index += 1; index < closeIndex && !lines[index].startsWith('## '); index += 1) {
      const item = lines[index];
      if (!item.trim()) continue;
      const sourceHeading = item.match(/^### ([^\n]+)$/u);
      if (sourceHeading) {
        sawSourceHeading = true;
        const name = sourceHeading[1];
        if (name.length > 40 || name !== name.trim() || !/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(name) || sourceNames.has(name)) return null;
        current = {name, entries: []};
        sourceNames.add(name);
        sourceRecords.push(current);
        continue;
      }
      if (item.startsWith('- ') && item.slice(2).trim()) {
        if (!current) {
          if (sawSourceHeading) return null;
          current = {name: 'ChatGPT', entries: []};
          sourceNames.add('ChatGPT');
          sourceRecords.push(current);
        }
        current.entries.push(item.slice(2));
        continue;
      }
      return null;
    }
    if (!sourceRecords.length || sourceRecords.some(({entries}) => entries.length === 0)) return null;
    records.push({date, sources: sourceRecords, start, end: index});
    index -= 1;
  }
  for (let index = 1; index < records.length; index += 1) {
    if (records[index - 1].date <= records[index].date) return null;
  }
  const dates = new Set(records.map(({date}) => date));
  if (dates.size !== records.length) return null;
  return {lines, records, openIndex, closeIndex, newline};
}

async function dateExistsElsewhere(activityRoot, targetDate, targetPath) {
  const years = await readdir(activityRoot, {withFileTypes: true});
  for (const yearEntry of years) {
    if (!yearEntry.isDirectory() || !/^\d{4}$/.test(yearEntry.name)) continue;
    const yearPath = path.join(activityRoot, yearEntry.name);
    for (const item of await readdir(yearPath, {withFileTypes: true})) {
      if (!item.isFile() || !/^\d{4}-\d{2}\.md$/.test(item.name)) continue;
      const file = path.join(yearPath, item.name);
      if (path.resolve(file) === path.resolve(targetPath)) continue;
      const data = await readFile(file, 'utf8');
      if (data.split(/\r?\n/).some((line) => line === `## ${Number(targetDate.slice(5, 7))}月${Number(targetDate.slice(8, 10))}日 {/* #${targetDate} */}`)) return true;
    }
  }
  return false;
}

function renderEntry(task, includeDate = true) {
  const [, month, day] = task.targetDate.split('-');
  const dateHeading = `## ${Number(month)}月${Number(day)}日 {/* #${task.targetDate} */}`;
  return [...(includeDate ? [dateHeading] : []), `### ${task.source}`, ...task.activityEntries.map((line) => `- ${line}`)].join('\n');
}

function planUpdate(content, task, year, month) {
  const parsed = parseMonth(content, year, month);
  if (!parsed) return {error: 'MONTH_RECORD_INVALID'};
  const existing = parsed.records.find(({date}) => date === task.targetDate);
  const existingSource = existing?.sources.find(({name}) => name === task.source);
  if (existingSource) {
    if (existingSource.entries.length === task.activityEntries.length
      && existingSource.entries.every((entry, index) => entry === task.activityEntries[index])) return {unchanged: true};
    if (task.taskKind === '新規追加') return {error: 'SOURCE_ALREADY_RECORDED'};
    return {error: 'CORRECTION_POLICY_UNDEFINED'};
  }
  if (task.taskKind === '既存日の訂正') return {error: 'CORRECTION_TARGET_MISSING'};

  const entry = renderEntry(task, !existing);
  const before = parsed.lines.slice(0, parsed.openIndex + 1).join(parsed.newline);
  const monthBody = parsed.lines.slice(parsed.openIndex + 1, parsed.closeIndex);
  const after = parsed.lines.slice(parsed.closeIndex).join(parsed.newline);
  const insertion = parsed.records.find(({date}) => date === task.targetDate);
  if (insertion) {
    const lineIndex = insertion.end - parsed.openIndex - 1;
    monthBody.splice(lineIndex, 0, '', ...renderEntry(task, false).split('\n'), '');
  } else {
    const dateInsertion = parsed.records.findIndex(({date}) => date < task.targetDate);
    if (dateInsertion >= 0) {
      const lineIndex = parsed.records[dateInsertion].start - parsed.openIndex - 1;
      monthBody.splice(lineIndex, 0, entry, '');
    } else {
      while (monthBody.length && !monthBody.at(-1).trim()) monthBody.pop();
      monthBody.push('', entry, '');
    }
  }
  return {content: [before, ...monthBody, after].join(parsed.newline)};
}

function equivalentTask(left, right) {
  const fields = ['issueNumber', 'authorLogin', 'targetDate', 'source', 'taskKind', 'collectionResult', 'activityEntries', 'sources'];
  return fields.every((field) => JSON.stringify(left?.[field]) === JSON.stringify(right?.[field]));
}

async function revalidateTask(task, revalidate, allowAlreadyRecorded = false) {
  if (typeof revalidate !== 'function') return result('unavailable', 'REVALIDATION_REQUIRED', '書込前に最新 Issue と信頼済み状態を Validator で再検証する必要があります');
  let fresh;
  try {
    fresh = await revalidate();
  } catch {
    return result('unavailable', 'REVALIDATION_FAILED', '書込前の最新 Issue 状態を取得できません');
  }
  if (allowAlreadyRecorded && fresh?.status === 'rejected' && ['SOURCE_ALREADY_RECORDED', 'DATE_ALREADY_RECORDED'].includes(fresh.reason?.code)) {
    return {alreadyRecorded: true};
  }
  if (fresh?.status === 'unavailable') {
    return result('unavailable', 'REVALIDATION_UNAVAILABLE', '再検証に必要な信頼済み状態を取得できません', {cause: fresh.reason?.code});
  }
  if (!fresh || !['valid', 'rejected', 'out_of_scope'].includes(fresh.status)) {
    return result('unavailable', 'REVALIDATION_INVALID', '再検証結果の形式を確認できません');
  }
  if (fresh?.status !== 'valid' || !equivalentTask(task, fresh.task)) {
    return result('rejected', 'TASK_CHANGED', '再検証結果が元の構造化タスクと一致しません', {cause: fresh.reason?.code});
  }
  return null;
}

export async function applyActivityLogTask(task, {rootDir, revalidate} = {}) {
  const invalid = validateTask(task);
  if (invalid) return result('rejected', invalid, 'Validator が生成した構造化タスクの形式が不正です');
  if (typeof rootDir !== 'string' || !rootDir) return result('rejected', 'ROOT_DIRECTORY_REQUIRED', 'リポジトリのルートディレクトリが必要です');
  const paths = monthPathFor(rootDir, task.targetDate);
  if (!paths) return result('rejected', 'TARGET_PATH_INVALID', '対象月のパスがリポジトリ外になります');

  const activityRoot = path.join(paths.root, 'content', 'activity-log');
  const yearPath = path.join(activityRoot, paths.year);
  let yearExists = true;
  try {
    const yearStat = await stat(yearPath);
    if (!yearStat.isDirectory()) return result('unavailable', 'TARGET_YEAR_UNAVAILABLE', '対象年の Activity Log フォルダーではありません');
  } catch (error) {
    if (error.code !== 'ENOENT') return result('unavailable', 'TARGET_YEAR_UNAVAILABLE', '対象年の Activity Log フォルダーを確認できません');
    yearExists = false;
    if (task.taskKind !== '新規追加') return result('rejected', 'CORRECTION_TARGET_MISSING', '訂正対象となる年フォルダーがありません');
  }
  try {
    const rootRealPath = await realpath(paths.root);
    const activityRealPath = await realpath(activityRoot);
    const relativeActivity = path.relative(rootRealPath, activityRealPath);
    if (relativeActivity.startsWith('..') || path.isAbsolute(relativeActivity)) return result('rejected', 'TARGET_PATH_INVALID', 'Activity Log フォルダーがリポジトリ外を指しています');
    if (yearExists) {
      const yearRealPath = await realpath(yearPath);
      const relativeYear = path.relative(activityRealPath, yearRealPath);
      if (relativeYear.startsWith('..') || path.isAbsolute(relativeYear)) return result('rejected', 'TARGET_PATH_INVALID', '対象年フォルダーが Activity Log 外を指しています');
    }
    const targetInfo = await lstat(paths.target).catch((error) => error.code === 'ENOENT' ? null : Promise.reject(error));
    if (targetInfo?.isSymbolicLink()) return result('rejected', 'TARGET_PATH_INVALID', '月次ファイルがシンボリックリンクのため更新を停止しました');
  } catch {
    return result('unavailable', 'TARGET_PATH_UNAVAILABLE', '対象月の実パスを安全に確認できません');
  }

  const lockPath = path.join(paths.root, `.activity-log-${paths.year}.task-handler.lock`);
  let lock;
  try { lock = await open(lockPath, 'wx'); } catch (error) {
    return error.code === 'EEXIST'
      ? result('unavailable', 'MONTH_LOCKED', '対象月は別の Handler 実行が使用中です。ロックは自動解除しません')
      : result('failed', 'LOCK_FAILED', '対象月の排他ロックを作成できません');
  }

  let tempPath;
  let createdYear = false;
  let createdCategory = false;
  let monthCreated = false;
  try {
    const validation = await revalidateTask(task, revalidate, true);
    if (validation && !validation.alreadyRecorded) return validation;
    if (!yearExists) {
      await mkdir(yearPath);
      createdYear = true;
      const createdYearPath = await realpath(yearPath);
      const createdYearRelative = path.relative(await realpath(activityRoot), createdYearPath);
      if (createdYearRelative.startsWith('..') || path.isAbsolute(createdYearRelative)) {
        return result('rejected', 'TARGET_PATH_INVALID', '新しい年フォルダーが Activity Log 外を指しています');
      }
      const categoryPath = path.join(yearPath, '_category_.json');
      const category = `${JSON.stringify({label: `${paths.year}年`, position: -Number(paths.year), collapsible: true, collapsed: false}, null, 2)}\n`;
      const categoryHandle = await open(categoryPath, 'wx');
      createdCategory = true;
      try { await categoryHandle.writeFile(category, 'utf8'); await categoryHandle.sync(); } finally { await categoryHandle.close(); }
    }
    let content;
    let originalHash = null;
    let existed = false;
    try {
      const original = await readFile(paths.target);
      originalHash = createHash('sha256').update(original).digest('hex');
      content = original.toString('utf8');
      existed = true;
    } catch (error) {
      if (error.code !== 'ENOENT') return result('failed', 'MONTH_READ_FAILED', '対象月の Markdown を読み込めません');
      if (validation?.alreadyRecorded) return result('rejected', 'SOURCE_ALREADY_RECORDED', 'Validator は対象日の同じ情報源が記録済みと返しましたが、月次ファイルを確認できません');
      if (task.taskKind !== '新規追加') return result('rejected', 'CORRECTION_TARGET_MISSING', '訂正対象となる月次記録がありません');
      if (await dateExistsElsewhere(activityRoot, task.targetDate, paths.target)) return result('rejected', 'DATE_EXISTS_IN_OTHER_MONTH', '対象日が別の月次ファイルに存在します');
      content = `---\ntitle: ${paths.year}年${Number(paths.month)}月\ndescription: ${paths.year}年${Number(paths.month)}月の活動記録。\nsidebar_label: ${Number(paths.month)}月\nsidebar_position: -${paths.year}${paths.month}\n---\n\n<div className="activityLogMonth">\n\n${renderEntry(task)}\n\n</div>\n`;
      const parsed = parseMonth(content, paths.year, paths.month);
      if (!parsed) return result('failed', 'MONTH_TEMPLATE_INVALID', '新しい月次 Markdown の初期形式を検証できません');
    }

    let planned;
    if (existed) {
      if (await dateExistsElsewhere(activityRoot, task.targetDate, paths.target)) return result('rejected', 'DATE_EXISTS_IN_OTHER_MONTH', '対象日が別の月次ファイルに存在します');
      planned = planUpdate(content, task, paths.year, paths.month);
      if (planned.error) return result('rejected', planned.error, planned.error === 'CORRECTION_POLICY_UNDEFINED'
        ? '訂正の根拠と変更判定基準が未定義のため、既存記録の変更を停止しました'
        : '対象月の記録状態と依頼種別が一致しません');
      if (planned.unchanged) return result('unchanged', 'ALREADY_APPLIED', '同じ活動記録が既に存在します');
      content = planned.content;
    }

    tempPath = path.join(yearPath, `.${paths.year}-${paths.month}.${randomUUID()}.tmp`);
    const handle = await open(tempPath, 'wx');
    try { await handle.writeFile(content, 'utf8'); await handle.sync(); } finally { await handle.close(); }

    const lastCheck = await revalidateTask(task, revalidate);
    if (lastCheck) return lastCheck;
    if (existed) {
      const currentHash = createHash('sha256').update(await readFile(paths.target)).digest('hex');
      if (currentHash !== originalHash) return result('unavailable', 'MONTH_CHANGED', '読み込み後に対象月が変更されたため書込を停止しました');
    } else {
      try { await stat(paths.target); return result('unavailable', 'MONTH_CREATED_CONCURRENTLY', '対象月が処理中に作成されたため書込を停止しました'); }
      catch (error) { if (error.code !== 'ENOENT') return result('failed', 'MONTH_READ_FAILED', '対象月の状態を再確認できません'); }
    }
    if (existed) {
      await rename(tempPath, paths.target);
    } else {
      try { await link(tempPath, paths.target); }
      catch (error) {
        if (error.code === 'EEXIST') return result('unavailable', 'MONTH_CREATED_CONCURRENTLY', '対象月が処理中に作成されたため書込を停止しました');
        throw error;
      }
      monthCreated = true;
      await rm(tempPath, {force: true});
    }
    tempPath = undefined;
    return result('updated', 'ACTIVITY_LOG_UPDATED', 'Activity Log を更新しました', {path: path.relative(paths.root, paths.target).replaceAll(path.sep, '/')});
  } catch {
    return result('failed', 'HANDLER_FAILED', 'Activity Log の更新処理に失敗しました');
  } finally {
    if (tempPath) await rm(tempPath, {force: true}).catch(() => {});
    await lock.close().catch(() => {});
    await rm(lockPath, {force: true}).catch(() => {});
    if (createdYear && !monthCreated) {
      if (createdCategory) await rm(path.join(yearPath, '_category_.json'), {force: true}).catch(() => {});
      await rmdir(yearPath).catch(() => {});
    }
  }
}
