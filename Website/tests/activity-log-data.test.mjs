import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {loadActivityLog} from '../scripts/activity-log-data.mjs';

async function createFixture(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'atelier-yuu-activity-log-'));
  t.after(() => rm(directory, {recursive: true, force: true}));
  return directory;
}

function monthContent(year, month, day = 1) {
  return `---\ntitle: ${year}年${Number(month)}月\n---\n\n<div className="activityLogMonth">\n\n## ${Number(month)}月${day}日 {/* #${year}-${month}-${String(day).padStart(2, '0')} */}\n- fixture activity\n\n</div>\n`;
}

test('情報源見出しの前後に空白がある場合は不正形式とする', async (t) => {
  const directory = await createFixture(t);
  await mkdir(path.join(directory, '2026'));
  const content = ['---', 'title: 2026年11月', '---', '', '<div className="activityLogMonth">', '', '## 11月29日 {/* #2026-11-29 */}', '', '### ChatGPT ', '', '- ChatGPTの記録。', '', '</div>', ''].join('\n');
  await writeFile(path.join(directory, '2026', '2026-11.md'), content);
  const result = await loadActivityLog({directory});
  assert.ok(result.errors.some((error) => error.includes('情報源見出しが不正または重複')));
});
test('month discovery supports added months and a new year while excluding index and category metadata', async (t) => {
  const directory = await createFixture(t);
  await writeFile(path.join(directory, 'index.md'), '# Activity Log index\n');
  await mkdir(path.join(directory, '2026'));
  await writeFile(path.join(directory, '2026', '_category_.json'), '{"label":"2026年"}\n');
  await writeFile(path.join(directory, '2026', '2026-11.md'), monthContent('2026', '11', 30));
  await writeFile(path.join(directory, '2026', '2026-12.md'), monthContent('2026', '12'));
  await mkdir(path.join(directory, '2027'));
  await writeFile(path.join(directory, '2027', '_category_.json'), '{"label":"2027年"}\n');
  await writeFile(path.join(directory, '2027', '2027-01.md'), monthContent('2027', '01'));

  const result = await loadActivityLog({directory});
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.monthFiles.map((file) => path.relative(directory, file).replaceAll(path.sep, '/')).sort(), [
    '2026/2026-11.md', '2026/2026-12.md', '2027/2027-01.md',
  ]);
  assert.equal(result.records.length, 3);
});

test('month discovery reports unexpected paths and does not count them as sources', async (t) => {
  const directory = await createFixture(t);
  await mkdir(path.join(directory, '2026'));
  await writeFile(path.join(directory, '2026', '_category_.json'), '{"label":"2026年"}\n');
  await writeFile(path.join(directory, '2026', '2026-11.md'), monthContent('2026', '11', 30));
  await writeFile(path.join(directory, '2026', 'notes.md'), 'not a monthly source\n');
  await mkdir(path.join(directory, '2026', 'nested'));

  const result = await loadActivityLog({directory});
  assert.deepEqual(result.monthFiles.map((file) => path.relative(directory, file).replaceAll(path.sep, '/')), ['2026/2026-11.md']);
  const normalizedErrors = result.errors.map((error) => error.replaceAll(path.sep, '/'));
  assert.ok(normalizedErrors.some((error) => error.includes('2026/notes.md')));
  assert.ok(normalizedErrors.some((error) => error.includes('2026/nested')));
});

test('日付内の情報源見出しを検証し、各情報源の活動を同じ日付に保つ', async (t) => {
  const directory = await createFixture(t);
  await mkdir(path.join(directory, '2026'));
  await writeFile(path.join(directory, '2026', '2026-11.md'), `---\ntitle: 2026年11月\n---\n\n<div className="activityLogMonth">\n\n## 11月29日 {/* #2026-11-29 */}\n\n### ChatGPT\n\n- ChatGPTの記録。\n\n### Claude\n\n- Claudeの記録。\n\n</div>\n`);
  const result = await loadActivityLog({directory});
  assert.deepEqual(result.errors, []);
  assert.equal(result.records.length, 1);
  assert.deepEqual(result.records[0].sources.map(({name}) => name), ['ChatGPT', 'Claude']);
  assert.deepEqual(result.records[0].notes, ['ChatGPTの記録。', 'Claudeの記録。']);
});
