import {readdir, readFile} from 'node:fs/promises';
import path from 'node:path';

const activityLogDirectory = path.resolve('content/activity-log');

export function activityLogMonthBuildRoute(relativePath) {
  const match = relativePath.match(/^(\d{4})\/(\d{4})-(\d{2})\.md$/u);
  if (!match || match[1] !== match[2]) return null;
  const [, year, , month] = match;
  return `docs/activity-log/${year}/${year}-${month}/index.html`;
}

function isValidDate(date) {
  const [year, month, day] = date.split('-').map(Number);
  const value = new Date(Date.UTC(year, month - 1, day));
  return value.getUTCFullYear() === year
    && value.getUTCMonth() === month - 1
    && value.getUTCDate() === day;
}

function parseMonth(file, content, errors, directory) {
  const relativePath = path.relative(directory, file).replaceAll(path.sep, '/');
  const match = relativePath.match(/^(\d{4})\/(\d{4})-(\d{2})\.md$/);
  if (!match) {
    errors.push(`${relativePath}: YYYY/YYYY-MM.md の配置にしてください`);
    return [];
  }

  const [, directoryYear, fileYear, fileMonth] = match;
  const title = content.match(/^title:\s*(.+)$/m)?.[1]?.trim();
  if (directoryYear !== fileYear || !title || title !== `${fileYear}年${Number(fileMonth)}月`) {
    errors.push(`${relativePath}: ディレクトリ名、ファイル名、title を一致させてください`);
  }
  if (Number(fileMonth) < 1 || Number(fileMonth) > 12) {
    errors.push(`${relativePath}: 月は01〜12にしてください`);
    return [];
  }

  const frontMatter = content.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/);
  if (!frontMatter) {
    errors.push(`${relativePath}: front matter がありません`);
    return [];
  }

  const records = [];
  let current;
  const sourcePattern = /^### ([^\n]+)$/u;
  const validSource = (source) => source.length <= 40 && source === source.trim()
    && /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(source);
  let monthWrapperStarted = false;
  let monthWrapperEnded = false;
  const finishRecord = () => {
    if (!current) return;
    if (current.notes.length === 0 || current.sources.some(({notes}) => notes.length === 0)) {
      errors.push(`${relativePath}: ${current.date} に活動メモがありません`);
    }
    records.push(current);
    current = undefined;
  };

  const body = content.slice(frontMatter[0].length);
  const lines = body.split(/\r?\n/);
  for (const [lineIndex, line] of lines.entries()) {
    if (line === '<div className="activityLogMonth">') {
      if (monthWrapperStarted || monthWrapperEnded || current || records.length > 0) {
        errors.push(`${relativePath}: 月別表示用の囲み要素が不正な位置にあります`);
      }
      monthWrapperStarted = true;
      continue;
    }
    if (line === '</div>') {
      finishRecord();
      if (!monthWrapperStarted || monthWrapperEnded || lines.slice(lineIndex + 1).some((laterLine) => laterLine.trim())) {
        errors.push(`${relativePath}: 月別表示用の囲み要素が対応していません`);
      }
      monthWrapperEnded = true;
      continue;
    }
    const heading = line.match(/^## (\d{1,2})月(\d{1,2})日 \{\/\* #(\d{4}-\d{2}-\d{2}) \*\/\}$/);
    if (heading) {
      finishRecord();
      if (!monthWrapperStarted || monthWrapperEnded) {
        errors.push(`${relativePath}: 日付見出しが月別表示用の囲み要素の外にあります`);
      }
      const [, monthText, dayText, date] = heading;
      const expectedDate = `${fileYear}-${fileMonth}-${dayText.padStart(2, '0')}`;
      if (Number(monthText) !== Number(fileMonth) || date !== expectedDate || !isValidDate(date)) {
        errors.push(`${relativePath}: ${date} の見出し日付・月・アンカーが一致しません`);
      }
      current = {
        date,
        monthTitle: `${fileYear}年${Number(fileMonth)}月`,
        href: `/docs/activity-log/${fileYear}/${fileYear}-${fileMonth}#${date}`,
        notes: [],
        sources: [],
      };
      current.sourceNames = new Set();
      continue;
    }

    if (line.startsWith('## ')) {
      errors.push(`${relativePath}: 日付見出しは「## M月D日 {#YYYY-MM-DD}」形式にしてください`);
      continue;
    }
    if (!current) {
      if (line.trim()) errors.push(`${relativePath}: 日付見出しより前に本文があります`);
      continue;
    }
    const sourceHeading = line.match(sourcePattern);
    if (sourceHeading) {
      const source = sourceHeading[1];
      if (!validSource(source) || current.sourceNames.has(source)) {
        errors.push(`${relativePath}: ${current.date} の情報源見出しが不正または重複しています`);
        continue;
      }
      current.sourceNames.add(source);
      current.currentSource = {name: source, notes: []};
      current.sources.push(current.currentSource);
      continue;
    }
    if (line.startsWith('- ')) {
      if (!current.currentSource) {
        current.currentSource = {name: 'ChatGPT', notes: []};
        current.sources.push(current.currentSource);
        current.sourceNames.add('ChatGPT');
      }
      const note = line.slice(2).trim();
      current.notes.push(note);
      current.currentSource.notes.push(note);
      continue;
    }
    if (line.trim()) errors.push(`${relativePath}: ${current.date} に規定外の記法があります (${line})`);
  }
  finishRecord();
  if (!monthWrapperStarted || !monthWrapperEnded) {
    errors.push(`${relativePath}: 月別表示用の囲み要素がありません、または閉じられていません`);
  }

  if (records.length === 0) errors.push(`${relativePath}: 活動記録がありません`);
  for (let index = 1; index < records.length; index += 1) {
    if (records[index - 1].date <= records[index].date) {
      errors.push(`${relativePath}: 活動日は日付降順に並べてください`);
    }
  }

  return records;
}

export async function loadActivityLog({directory = activityLogDirectory} = {}) {
  const errors = [];
  const records = [];
  const monthFiles = [];
  let yearDirectories;
  try {
    yearDirectories = await readdir(directory, {withFileTypes: true});
  } catch (error) {
    return {errors: [`content/activity-log を読み込めません: ${error.message}`], records, monthFiles};
  }

  for (const yearDirectory of yearDirectories) {
    if (yearDirectory.isFile() && yearDirectory.name === 'index.md') continue;
    if (!yearDirectory.isDirectory() || !/^\d{4}$/.test(yearDirectory.name)) {
      errors.push(`${yearDirectory.name}: 4桁の年フォルダーにしてください`);
      continue;
    }
    const yearPath = path.join(directory, yearDirectory.name);
    for (const entry of await readdir(yearPath, {withFileTypes: true})) {
      if (entry.name === '_category_.json' && entry.isFile()) continue;
      if (!entry.isFile() || !/^\d{4}-\d{2}\.md$/.test(entry.name)) {
        errors.push(`${path.relative(directory, path.join(yearPath, entry.name))}: YYYY-MM.md または _category_.json にしてください`);
        continue;
      }
      const file = path.join(yearPath, entry.name);
      monthFiles.push(file);
      records.push(...parseMonth(file, await readFile(file, 'utf8'), errors, directory));
    }
  }

  if (monthFiles.length === 0) errors.push('活動記録の月次Markdownがありません');
  const dates = new Set();
  for (const record of records) {
    if (dates.has(record.date)) errors.push(`${record.date}: 活動記録が重複しています`);
    dates.add(record.date);
  }

  records.sort((left, right) => right.date.localeCompare(left.date));
  return {errors, records, monthFiles};
}
