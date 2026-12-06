import assert from 'node:assert/strict';
import {mkdtemp, mkdir, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {activityYearSectionsFromHtml, expectedRecentActivityLinks, hrefLinkCount, recentActivityLinksFromHtml} from '../scripts/activity-log-build-expectations.mjs';

async function withActivityFiles(files, callback) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'atelier-yuu-recent-activity-'));
  try {
    for (const [relativePath, content] of Object.entries(files)) {
      const file = path.join(directory, relativePath);
      await mkdir(path.dirname(file), {recursive: true});
      await writeFile(file, content, 'utf8');
    }
    await callback(directory);
  } finally {
    await rm(directory, {recursive: true, force: true});
  }
}

function month(year, month, days) {
  const headers = ['---', 'title: ' + year + '年' + Number(month) + '月', '---', ''];
  const entries = days.map((day) => '## ' + Number(month) + '月' + Number(day) + '日 {/* #' + year + '-' + month + '-' + day + ' */}\n- 記録 ' + year + '-' + month + '-' + day);
  return headers.join('\n') + '\n' + entries.join('\n\n') + '\n';
}

test('recent-link expectations allow zero, one, or fewer than the display limit', async () => {
  await withActivityFiles({}, async (directory) => {
    assert.deepEqual(await expectedRecentActivityLinks(directory), []);
  });
  await withActivityFiles({'2026/2026-11.md': month('2026', '11', ['29'])}, async (directory) => {
    assert.deepEqual(await expectedRecentActivityLinks(directory), [
      {date: '2026-11-29', href: '/docs/activity-log/2026/2026-11#2026-11-29'},
    ]);
  });
  await withActivityFiles({
    '2026/2026-11.md': month('2026', '11', ['30']),
    '2026/2026-12.md': month('2026', '12', ['01']),
  }, async (directory) => {
    assert.deepEqual((await expectedRecentActivityLinks(directory)).map(({date}) => date), ['2026-12-01', '2026-11-30']);
  });
});

test('recent-link expectations sort across month and year boundaries and enforce the three-day limit', async () => {
  await withActivityFiles({
    '2026/2026-12.md': month('2026', '12', ['31']),
    '2027/2027-01.md': month('2027', '01', ['01', '02', '03']),
  }, async (directory) => {
    assert.deepEqual(await expectedRecentActivityLinks(directory), [
      {date: '2027-01-03', href: '/docs/activity-log/2027/2027-01#2027-01-03'},
      {date: '2027-01-02', href: '/docs/activity-log/2027/2027-01#2027-01-02'},
      {date: '2027-01-01', href: '/docs/activity-log/2027/2027-01#2027-01-01'},
    ]);
  });
});

test('12/2 candidate from Issue #56 moves 11/29 outside the latest three days', async () => {
  await withActivityFiles({
    '2026/2026-11.md': month('2026', '11', ['30', '29']),
    '2026/2026-12.md': month('2026', '12', ['02', '01']),
  }, async (directory) => {
    assert.deepEqual(await expectedRecentActivityLinks(directory), [
      {date: '2026-12-02', href: '/docs/activity-log/2026/2026-12#2026-12-02'},
      {date: '2026-12-01', href: '/docs/activity-log/2026/2026-12#2026-12-01'},
      {date: '2026-11-30', href: '/docs/activity-log/2026/2026-11#2026-11-30'},
    ]);
  });
});

test('Recent Activity extraction ignores links outside the section and the section CTA', () => {
  const html = '<a href="/docs/activity-log/1999/1999-01#1999-01-01">elsewhere</a>' +
    '<section aria-labelledby="activity-heading"><ul><li><time dateTime="2026-12-02">02/12/2026</time><a href="/docs/activity-log/2026/2026-12#2026-12-02">entry</a></li></ul>' +
    '<a href="/docs/activity-log">Activity Log を見る</a></section>';
  assert.deepEqual(recentActivityLinksFromHtml(html), [
    {date: '2026-12-02', href: '/docs/activity-log/2026/2026-12#2026-12-02'},
  ]);
  assert.equal(recentActivityLinksFromHtml('<section aria-labelledby="other-heading"></section>'), null);
  assert.equal(recentActivityLinksFromHtml('<section aria-labelledby="activity-heading"></section><section aria-labelledby="activity-heading"></section>'), null);
});

test('Recent Activity rejects extra or missing links inside the activity list', () => {
  const duplicate = '<section aria-labelledby=activity-heading><ul><li><time datetime=2026-12-02>02/12/2026</time><a href=/docs/activity-log/2026/2026-12#2026-12-02>entry</a><a href=/docs/other>extra</a></ul></section>';
  const linkWithoutDate = '<section aria-labelledby=activity-heading><ul><li><time datetime=2026-12-02>02/12/2026</time><a href=/docs/activity-log/2026/2026-12#2026-12-02>entry</a><li><a href=/docs/other>extra</a></ul></section>';
  const missingLink = '<section aria-labelledby=activity-heading><ul><li><time datetime=2026-12-02>02/12/2026</time></ul></section>';
  assert.equal(recentActivityLinksFromHtml(duplicate), null);
  assert.equal(recentActivityLinksFromHtml(linkWithoutDate), null);
  assert.equal(recentActivityLinksFromHtml(missingLink), null);
});

test('HTML link checks accept minified unquoted attributes and omitted list-item end tags', () => {
  const html = '<section aria-labelledby=activity-heading><ul><li><time datetime=2026-12-02>02/12/2026</time> <a href=/docs/activity-log/2026/2026-12#2026-12-02>entry<li><time datetime=2026-12-01>01/12/2026</time> <a href="/docs/activity-log/2026/2026-12#2026-12-01">entry</ul></section>';
  assert.deepEqual(recentActivityLinksFromHtml(html), [
    {date: '2026-12-02', href: '/docs/activity-log/2026/2026-12#2026-12-02'},
    {date: '2026-12-01', href: '/docs/activity-log/2026/2026-12#2026-12-01'},
  ]);
  assert.deepEqual(activityYearSectionsFromHtml('<section aria-labelledby=activity-log-2026><ul><li><a href=/docs/activity-log/2026/2026-12>month</ul></section>'), [
    {year: '2026', html: '<section aria-labelledby=activity-log-2026><ul><li><a href=/docs/activity-log/2026/2026-12>month</ul></section>'},
  ]);
  assert.equal(hrefLinkCount(html, '/docs/activity-log/2026/2026-12#2026-12-02'), 1);
});

test('Recent Activity rejects entries without date or link attributes', () => {
  const missingDate = '<section aria-labelledby=activity-heading><ul><li><time>02/12/2026</time><a href=/docs/activity-log/2026/2026-12#2026-12-02>entry</a></ul></section>';
  const missingHref = '<section aria-labelledby=activity-heading><ul><li><time datetime=2026-12-02>02/12/2026</time><a>entry</a></ul></section>';
  assert.equal(recentActivityLinksFromHtml(missingDate), null);
  assert.equal(recentActivityLinksFromHtml(missingHref), null);
});
