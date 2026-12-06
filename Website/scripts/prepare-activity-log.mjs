import {mkdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import {loadActivityLog} from './activity-log-data.mjs';

const {errors, records, monthFiles} = await loadActivityLog();
if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}

const generatedDirectory = path.resolve('src/generated');
const generatedPath = path.join(generatedDirectory, 'activity-log.ts');
const activityLogDirectory = path.resolve('content/activity-log');
const latestActivityUrl = records[0]?.href ?? '/docs/activity-log';
const activityLogMonths = monthFiles
  .map((file) => {
    const relative = path.relative(activityLogDirectory, file).replaceAll(path.sep, '/');
    const [, year, month] = relative.match(/^(\d{4})\/\d{4}-(\d{2})\.md$/) ?? [];
    return {year, month, title: `${year}年${Number(month)}月`, href: `/docs/activity-log/${year}/${year}-${month}`};
  })
  .sort((left, right) => right.href.localeCompare(left.href));
const recentActivities = records.slice(0, 3).map(({date, href, notes}) => ({
  date,
  href,
  summary: notes[0],
}));
const source = [
  '// Generated from content/activity-log. Do not edit by hand.',
  `export const latestActivityUrl = ${JSON.stringify(latestActivityUrl)};`,
  `export const activityLogMonths = ${JSON.stringify(activityLogMonths, null, 2)} as const;`,
  `export const recentActivities = ${JSON.stringify(recentActivities, null, 2)} as const;`,
  '',
].join('\n');

await mkdir(generatedDirectory, {recursive: true});
await writeFile(generatedPath, source, 'utf8');
console.log(`Activity Logから${monthFiles.length}か月、最新${recentActivities.length}件を生成しました。`);
