import assert from 'node:assert/strict';
import {access, readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {activityLogMonthBuildRoute, loadActivityLog} from './activity-log-data.mjs';
import {activityYearSectionsFromHtml, expectedRecentActivityLinks, hrefLinkCount, recentActivityLinksFromHtml} from './activity-log-build-expectations.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const build = path.join(root, 'build');
const exists = async (file) => access(file).then(() => true, () => false);

const publicRoutes = [
  'docs/overview/index.html', 'docs/site-guide/index.html', 'docs/about/index.html',
  'docs/philosophy/index.html', 'docs/practice/index.html',
  'docs/task-management/index.html', 'docs/practice/case-studies/index.html',
  'docs/practice/case-studies/activity-log-automation/index.html',
  'docs/practice/case-studies/activity-log-automation-details/index.html', 'docs/research/index.html',
  'docs/practice/discussions/index.html', 'docs/practice/discussions/ds-930-review/index.html',
  'docs/task-management-validation/index.html', 'docs/environment/index.html',
  'docs/activity-log/index.html', 'docs/contact/index.html',
  'docs/privacy-policy/index.html', 'docs/cookie-policy/index.html',
  'docs/terms-of-use/index.html', 'docs/copyright-license/index.html', 'docs/site-policy/index.html',
  'docs/website/index.html', 'docs/legal/index.html',
  'docs/ai-driven-development/index.html',
  'docs/ai-driven-development/01-what-is-ai-driven-development/index.html',
  'docs/ai-driven-development/02-principles/index.html',
  'docs/ai-driven-development/03-development-environment/index.html',
  'docs/ai-driven-development/04-workflow-design/index.html',
  'docs/ai-driven-development/05-continuous-improvement/index.html',
  'docs/ai-driven-development/06-agent-collaboration/index.html',
  'docs/ai-driven-development/07-evaluation/index.html',
  'docs/ai-driven-development/08-practice-and-research/index.html',
  'docs/ai-driven-development/09-future-outlook/index.html',
  'docs/ai-driven-development/references/index.html',
  'docs/ai-driven-development/references/human-ai-collaboration/index.html',
  'docs/ai-driven-development/references/ds-930/index.html',
];

for (const route of publicRoutes) {
  assert.equal(await exists(path.join(build, route)), true, `公開ページが生成されていません: ${route}`);
}


const legacyRouteTargets = new Map([
  ['docs/activity-log/operations', '/docs/activity-log/'],
  ['docs/methodology/practice-and-research', '/docs/practice/'],
]);

for (const [route, target] of legacyRouteTargets) {
  const html = await readFile(path.join(build, route, 'index.html'), 'utf8');
  const canonicalTag = html.match(/<link\b[^>]*>/gi)?.find((tag) => /\brel=["']?canonical["']?/i.test(tag));
  const canonicalHref = canonicalTag?.match(/\bhref=["']?([^"'\s>]+)["']?/i)?.[1];
  const canonicalUrl = canonicalHref ? new URL(canonicalHref, 'https://atelier-yuu.dev') : null;
  const normalizedPath = (value) => value.endsWith('/') ? value.slice(0, -1) : value;
  assert.equal(canonicalUrl?.origin, 'https://atelier-yuu.dev',
    `Legacy route has an incorrect canonical origin: /${route}`);
  assert.equal(normalizedPath(canonicalUrl.pathname), normalizedPath(target),
    `Legacy route has an incorrect canonical path: /${route}`);
  assert.ok(html.includes(normalizedPath(target)), `Legacy route does not include its new target: /${route}`);
  assert.doesNotMatch(html, /ページが見つかりません|Page Not Found|Page not found/u,
    `Legacy route rendered a Docusaurus 404: /${route}`);
}

const sitemap = await readFile(path.join(build, 'sitemap.xml'), 'utf8');
const sitemapPaths = new Set(sitemap.split('<loc>').slice(1).map((entry) => {
  const pathname = new URL(entry.split('</loc>')[0]).pathname;
  return pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}));
for (const route of [
  'workspace-docs/activity-log/operations',
  'workspace-docs/methodology/practice-and-research',
]) {
  assert.equal(sitemapPaths.has(`/${route}`), false, `Withdrawn Workspace Docs route must not appear in sitemap: /${route}`);
}
assert.equal(sitemapPaths.has('/docs/brand-colors'), false, 'brand-color implementation material must not be listed in sitemap');
for (const route of legacyRouteTargets.keys()) {
  assert.equal(sitemapPaths.has(`/${route}`), false, `Legacy redirect route must not be listed in sitemap: /${route}`);
}

const activityLog = await loadActivityLog();
assert.deepEqual(activityLog.errors, [], 'Activity Log の年・月構成が有効である必要があります');
for (const file of activityLog.monthFiles) {
  const relative = path.relative(path.join(root, 'content', 'activity-log'), file).replaceAll(path.sep, '/');
  const route = activityLogMonthBuildRoute(relative);
  assert.ok(route, `月次ファイルのパスが不正です: ${relative}`);
  assert.equal(await exists(path.join(build, route)), true,
    `月次ファイルから公開ページが生成されていません: ${relative}`);
}

const categoryPages = [
  ['docs/ai-driven-development/references/index.html', '/docs/ai-driven-development/references', ['/docs/ai-driven-development/references/human-ai-collaboration', '/docs/ai-driven-development/references/ds-930']],
  ['docs/practice/index.html', '/docs/practice', ['/docs/task-management', '/docs/practice/case-studies', '/docs/practice/discussions']],
  ['docs/practice/discussions/index.html', '/docs/practice/discussions', ['/docs/practice/discussions/ds-930-review']],
  ['docs/practice/case-studies/index.html', '/docs/practice/case-studies', ['/docs/practice/case-studies/activity-log-automation']],
  ['docs/research/index.html', '/docs/research', ['/docs/task-management-validation']],
  ['docs/website/index.html', '/docs/website', ['/docs/site-guide', '/docs/site-policy']],
  ['docs/legal/index.html', '/docs/legal', ['/docs/privacy-policy', '/docs/cookie-policy', '/docs/terms-of-use', '/docs/copyright-license']],
];

for (const [file, categoryRoute, childRoutes] of categoryPages) {
  const html = await readFile(path.join(build, file), 'utf8');
  const listStart = html.search(/<section class=(?:"row"|'row'|row)>/u);
  const listEnd = html.indexOf('</section>', listStart);
  assert.ok(listStart >= 0 && listEnd > listStart, `${file} does not render its document card list`);
  const cards = html.slice(listStart, listEnd);
  const links = Array.from(cards.matchAll(/\shref=(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gu),
    ([, double, single, bare]) => (double ?? single ?? bare).replace(/\/$/u, ''));
  for (const route of childRoutes) {
    assert.ok(links.includes(route), `${file} does not list ${route}`);
  }
  assert.equal(links.includes(categoryRoute), false, `${file} lists itself as a child`);
  for (const internalRoute of ['activity-log-issue-registration', 'activity-log-issue-validator', 'activity-log-task-handler']) {
    assert.equal(cards.includes(internalRoute), false, `${file} exposes an internal Activity Log manual`);
  }
}

const practicePage = await readFile(path.join(build, 'docs/practice/index.html'), 'utf8');
assert.ok(practicePage.includes(
  'https://github.com/Yuu503/atelier-yuu-workspace/blob/main/Docs/workflows/personal-practice-and-research-publication.md'),
'Practice must link to the Workspace publication Workflow source');

const sidebarCases = [
  ['docs/ai-driven-development/references/ds-930/index.html', ['/docs/ai-driven-development/02-principles', '/docs/ai-driven-development/references/human-ai-collaboration', '/docs/ai-driven-development/references/ds-930'], ['/docs/task-management']],
  ['docs/practice/case-studies/activity-log-automation/index.html', ['/docs/practice/case-studies/activity-log-automation', '/docs/practice/case-studies/activity-log-automation-details'], []],
  ['docs/about/index.html', ['/docs/about'], ['/docs/overview', '/docs/philosophy', '/docs/environment']],
  ['docs/website/index.html', ['/docs/website', '/docs/site-guide', '/docs/site-policy'], ['/docs/contact', '/docs/brand-colors']],
  ['docs/legal/index.html', ['/docs/legal', '/docs/privacy-policy', '/docs/cookie-policy', '/docs/terms-of-use', '/docs/copyright-license'], ['/docs/site-guide', '/docs/contact']],
];

for (const [file, includedRoutes, excludedRoutes] of sidebarCases) {
  const html = await readFile(path.join(build, file), 'utf8');
  const sidebarStart = html.indexOf('<aside class="theme-doc-sidebar-container');
  const sidebarEnd = html.indexOf('</aside>', sidebarStart);
  assert.ok(sidebarStart >= 0 && sidebarEnd > sidebarStart, `${file} does not render its expected sidebar`);
  const sidebar = html.slice(sidebarStart, sidebarEnd);
  for (const route of includedRoutes) {
    assert.ok(sidebar.includes(route), `${file} sidebar does not link ${route}`);
  }
  for (const route of excludedRoutes) {
    assert.equal(sidebar.includes(route), false, `${file} sidebar should not link outside its content group: ${route}`);
  }
}

for (const file of ['docs/overview/index.html', 'docs/philosophy/index.html', 'docs/environment/index.html', 'docs/contact/index.html']) {
  const html = await readFile(path.join(build, file), 'utf8');
  assert.equal(html.includes('<aside class="theme-doc-sidebar-container'), false, `${file} should not inherit a category sidebar`);
}

for (const route of [
  'workspace-docs/activity-log/operations/index.html',
  'workspace-docs/methodology/practice-and-research/index.html',
]) {
  assert.equal(await exists(path.join(build, route)), false, `Withdrawn Workspace Docs route was generated: /${route}`);
}

assert.equal(await exists(path.join(build, 'docs/brand-colors/index.html')), false,
  'brand-color implementation material must not generate a public page');

for (const route of [
  'docs/activity-log-issue-registration/index.html',
  'docs/activity-log-issue-validator/index.html',
  'docs/activity-log-task-handler/index.html',
  'docs/Website/docs/procedures/activity-log-issue-registration/index.html',
  'docs/Website/docs/design/activity-log-issue-validator/index.html',
  'docs/Website/docs/design/activity-log-task-handler/index.html',
  'docs/Docs/procedures/website-activity-log-update-procedure/index.html',
  'docs/Docs/workflows/autonomous-activity-and-review-analysis/index.html',
]) {
  assert.equal(await exists(path.join(build, route)), false, `内部運用文書が公開ページとして生成されています: /${route}`);
}

const introduction = await readFile(path.join(build, 'docs/practice/case-studies/activity-log-automation/index.html'), 'utf8');
assert.ok(introduction.includes('/docs/practice/case-studies/activity-log-automation-details'), '一般向けページから詳細ページへリンクされていません');
assert.doesNotMatch(introduction, /docs\/(?:procedures|design)\/|Validator|Task Handler|workflow_dispatch|GitHub Actions/u, '一般向けページに実装用語や詳細文書リンクが含まれています');
const details = await readFile(path.join(build, 'docs/practice/case-studies/activity-log-automation-details/index.html'), 'utf8');
assert.ok(details.includes('仕組みの全体像'), '詳細ページの処理説明が生成されていません');
assert.ok(details.includes('docs/procedures/activity-log-issue-registration.md'), '詳細ページの運用文書リンクが生成されていません');
const guidelineRedirect = await readFile(path.join(build, 'docs/activity-log-guidelines/index.html'), 'utf8');
assert.ok(guidelineRedirect.includes('/docs/activity-log'), '規約の旧URLがActivity Logへ転送されていません');
assert.doesNotMatch(guidelineRedirect, /Activity Log の記録・更新規約/u, '運用文書本文が旧URLに生成されています');

const november = await readFile(path.join(build, 'docs/activity-log/2026/2026-11/index.html'), 'utf8');
assert.ok(november.includes('id=2026-11-29') || november.includes('id="2026-11-29"'), '代表日付アンカーが維持されていません');

const activityIndex = await readFile(path.join(build, 'docs/activity-log/index.html'), 'utf8');
assert.ok(activityIndex.includes('https://github.com/Yuu503/atelier-yuu-workspace/blob/main/Docs/manuals/activity-log-operations.md'), 'Activity Log page does not link to the Workspace Manual source');
const activityMonths = activityLog.monthFiles.map((file) => {
  const relative = path.relative(path.join(root, 'content', 'activity-log'), file).replaceAll(path.sep, '/');
  const [, year, month] = relative.match(/^(\d{4})\/\d{4}-(\d{2})\.md$/u) ?? [];
  return `/docs/activity-log/${year}/${year}-${month}`;
});
const activityYearSections = activityYearSectionsFromHtml(activityIndex);
const activitySidebarStart = activityIndex.indexOf('<aside class="theme-doc-sidebar-container');
const activitySidebarEnd = activityIndex.indexOf('</aside>', activitySidebarStart);
assert.ok(activitySidebarStart >= 0 && activitySidebarEnd > activitySidebarStart,
  'Activity Log のサイドバーが生成されていません');
const activitySidebar = activityIndex.slice(activitySidebarStart, activitySidebarEnd);
assert.equal(hrefLinkCount(activitySidebar, '/docs/activity-log'), 1,
  'Activity Log overview should appear once as the linked sidebar category');
assert.equal(activitySidebar.includes('/workspace-docs/activity-log/operations'), false,
  'Activity Log manual should be linked from its article, not the sidebar');
const activityPagination = activityIndex.match(/<nav\b[^>]*pagination-nav[^>]*>([\s\S]*?)<\/nav>/u)?.[1] ?? '';
assert.equal(/<a\b/u.test(activityPagination), false,
  'Activity Log overview should not paginate into a month');
for (const href of activityMonths) {
  const year = href.match(/\/docs\/activity-log\/(\d{4})\//u)?.[1];
  const yearSection = activityYearSections.find((section) => section.year === year);
  assert.ok(yearSection, `Activity Log の月一覧に年セクションがありません: ${year}`);
  assert.equal(hrefLinkCount(yearSection.html, href), 1, `Activity Log の月一覧にリンクがありません: ${href}`);
  assert.ok(hrefLinkCount(activitySidebar, href) >= 1, `Activity Log のサイドバーにリンクがありません: ${href}`);
}

const home = await readFile(path.join(build, 'index.html'), 'utf8');
const expectedRecentLinks = await expectedRecentActivityLinks(path.join(root, 'content', 'activity-log'), 3);
const actualRecentLinks = recentActivityLinksFromHtml(home);
assert.deepEqual(actualRecentLinks, expectedRecentLinks,
  'Recent Activityの表示件数、順序、日付、月次URLまたはアンカーが正本と一致しません');

console.log('Website固有route、overview redirect、Activity Logの月次URL・日付anchor、Workspace Docs非掲載、内部運用文書の非公開を確認しました。');
