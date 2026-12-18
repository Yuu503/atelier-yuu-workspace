import test from 'node:test';
import assert from 'node:assert/strict';
import {access, readFile, readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = new URL('../', import.meta.url);
const exists = async (path) => access(new URL(path, root)).then(() => true, () => false);
const read = async (path) => (await readFile(new URL(path, root), 'utf8')).replaceAll('\r\n', '\n');

test('Docusaurus publishes Website content only and keeps the /docs route', async () => {
  const config = await read('docusaurus.config.ts');
  assert.match(config, /docs:\s*\{\s*path:\s*['"]content['"]\s*,\s*routeBasePath:\s*['"]docs['"]/);
  assert.match(config, /'\*\*\/\*\.\{md,mdx\}'/);
  assert.doesNotMatch(config, /workspaceDocs|workspace-docs|path:\s*['"]\.\.\/Docs['"]/u,
    'Workspace Docs must not be a Docusaurus source or route');
  for (const [route, target] of [
    ['/docs/activity-log/operations', '/docs/activity-log'],
    ['/docs/methodology/practice-and-research', '/docs/practice'],
  ]) {
    assert.ok(config.includes(`from: '${route}'`) && config.includes(`to: '${target}'`),
      `The retired route ${route} should lead to its relevant Website overview`);
  }
});

test('public pages follow the approved category structure and contact remains independent', async () => {
  const expected = [
    'contact.md',
    'about/index.md', 'about/overview.md', 'about/philosophy.md', 'about/environment.md',
    'practice/index.md', 'practice/task-management.md',
    'practice/case-studies/index.md', 'practice/case-studies/activity-log-automation.md',
    'practice/case-studies/activity-log-automation-details.md',
    'practice/discussions/index.md', 'practice/discussions/ds-930-review.md',
    'research/index.md', 'research/task-management-validation.md',
    'activity-log/index.md', 'activity-log/2026/_category_.json',
    'activity-log/2026/2026-10.md', 'activity-log/2026/2026-11.md',
    'website/index.md', 'website/site-guide.md', 'website/site-policy.md',
    'legal/index.md', 'legal/privacy-policy.md', 'legal/cookie-policy.md',
    'legal/terms-of-use.md', 'legal/copyright-license.md',
  ];
  for (const file of expected) {
    assert.equal(await exists(`content/${file}`), true, `content/${file} should exist`);
  }

  const topLevelFiles = (await readdir(new URL('content/', root), {withFileTypes: true}))
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name);
  assert.deepEqual(topLevelFiles, ['contact.md'], 'only the independent contact page belongs at content/ root');

  for (const file of [
    'about.md', 'overview.md', 'philosophy.md', 'environment.md', 'methodology.md',
    'task-management.md', 'task-management-validation.md', 'research.md', 'activity-log.md',
    'site-guide.md', 'site-policy.md', 'brand-colors.md', 'privacy-policy.md',
    'cookie-policy.md', 'copyright-license.md', 'terms-of-use.md',
  ]) {
    assert.equal(await exists(`content/${file}`), false, `content/${file} should not remain at the root`);
  }
});

test('moved documents preserve their existing public slugs', async () => {
  const slugs = {
    'about/index.md': '/about',
    'about/overview.md': '/overview',
    'about/philosophy.md': '/philosophy',
    'about/environment.md': '/environment',
    'practice/index.md': '/practice',
    'practice/task-management.md': '/task-management',
    'practice/case-studies/index.md': '/practice/case-studies',
    'practice/case-studies/activity-log-automation.md': '/practice/case-studies/activity-log-automation',
    'practice/case-studies/activity-log-automation-details.md': '/practice/case-studies/activity-log-automation-details',
    'practice/discussions/index.md': '/practice/discussions',
    'practice/discussions/ds-930-review.md': '/practice/discussions/ds-930-review',
    'research/index.md': '/research',
    'research/task-management-validation.md': '/task-management-validation',
    'activity-log/index.md': '/activity-log',
    'website/site-guide.md': '/site-guide',
    'website/site-policy.md': '/site-policy',
    'legal/privacy-policy.md': '/privacy-policy',
    'legal/cookie-policy.md': '/cookie-policy',
    'legal/copyright-license.md': '/copyright-license',
    'legal/terms-of-use.md': '/terms-of-use',
  };

  for (const [file, slug] of Object.entries(slugs)) {
    const source = await read(`content/${file}`);
    assert.match(source, new RegExp(`^---\\n[\\s\\S]*?^slug: ${slug.replaceAll('/', '\\/')}\\n`, 'mu'), `${file} must keep ${slug}`);
  }
});

test('category pages use Docusaurus document cards and sidebars include their directories', async () => {
  for (const file of [
    'practice/index.md', 'practice/case-studies/index.md', 'practice/discussions/index.md', 'research/index.md', 'website/index.md', 'legal/index.md',
  ]) {
    const source = await read(`content/${file}`);
    assert.match(source, /import DocCardList from '@theme\/DocCardList';/u, `${file} should render its category children`);
    assert.match(source, /<DocCardList\s*\/>/u, `${file} should render the standard page list`);
  }
  const activityIndex = await read('content/activity-log/index.md');
  assert.match(activityIndex, /<ActivityLogMonths\s*\/>/u, 'Activity Log retains its month listing');

  const sidebars = await read('sidebars.ts');
  for (const [category, docId] of Object.entries({
    practice: 'practice/index',
    research: 'research/index',
    website: 'website/index',
    legal: 'legal/index',
  })) {
    assert.match(sidebars, new RegExp(`link: \\{type: 'doc', id: '${docId}'\\}`, 'u'), `${category} index should link its manual sidebar category`);
  }
  assert.match(sidebars, /link: \{type: 'doc', id: 'activity-log\/index'\}/u, 'Activity Log category should link its single overview entry');
  assert.match(sidebars, /activityLogYears\.map[\s\S]*?dirName: `activity-log\/\$\{year\}`/u, 'Activity Log year and month items should remain generated');
  assert.match(activityIndex, /pagination_prev: null[\s\S]*?pagination_next: null/u, 'Activity Log overview should not paginate into a month');
  for (const docId of [
    'practice/task-management', 'research/task-management-validation',
    'practice/case-studies/index', 'practice/case-studies/activity-log-automation',
    'practice/case-studies/activity-log-automation-details',
    'practice/discussions/index', 'practice/discussions/ds-930-review',
    'website/site-guide', 'website/site-policy',
    'legal/privacy-policy', 'legal/cookie-policy', 'legal/terms-of-use', 'legal/copyright-license',
  ]) {
    assert.match(sidebars, new RegExp(`id: '${docId}'`, 'u'), `${docId} should appear in its sidebar`);
  }
  assert.match(await read('content/practice/index.md'), /\[実践事例\]\(\/docs\/practice\/case-studies\)/u, 'Practice should link to its case studies');
  const introduction = await read('content/practice/case-studies/activity-log-automation.md');
  const details = await read('content/practice/case-studies/activity-log-automation-details.md');
  assert.match(introduction, /\[Activity Log の詳細\]\(\.\/activity-log-automation-details\)/u, 'the introduction should link to its technical details');
  assert.doesNotMatch(introduction, /github\.com|Validator|Task Handler|workflow_dispatch/u, 'the general introduction should avoid implementation terms and docs links');
  assert.doesNotMatch(introduction, /タスク管理をするのではなく/u, 'the general introduction should not include the repeated site-wide motto');
  assert.doesNotMatch(details, /タスク管理をするのではなく/u, 'the technical detail page should not repeat the site-wide motto');
  assert.match(introduction, /```mermaid\nflowchart TD[\s\S]*?問題あり[\s\S]*?公開せず保留/u, 'the general introduction should show the publication flow and hold path');
  assert.match(details, /```mermaid\nflowchart TD/u, 'the details page should retain its processing diagram');
  assert.match(details, /docs\/procedures\/activity-log-issue-registration\.md/u, 'the details page should retain operational references');
  assert.match(sidebars, /label: 'Activity Log の自動運用',[\s\S]*?id: 'practice\/case-studies\/activity-log-automation-details'/u, 'the details page should be nested below the case study');
});

test('sidebars stay within their content groups and About is the last internal navbar item', async () => {
  const [sidebars, config, profile, overview, philosophy, environment, contact, siteGuide] = await Promise.all([
    read('sidebars.ts'),
    read('docusaurus.config.ts'),
    read('content/about/index.md'),
    read('content/about/overview.md'),
    read('content/about/philosophy.md'),
    read('content/about/environment.md'),
    read('content/contact.md'),
    read('content/website/site-guide.md'),
  ]);
  const aboutSection = sidebars.slice(sidebars.indexOf('aboutSidebar:'), sidebars.indexOf('practiceSidebar:'));
  assert.match(aboutSection, /about\/index/u);
  assert.doesNotMatch(aboutSection, /about\/(?:overview|philosophy|environment)/u, 'only the Profile page should appear in its sidebar');
  assert.doesNotMatch(profile, /DocCardList/u, 'the Profile page should not force links to other categories');

  const websiteSection = sidebars.slice(sidebars.indexOf('websiteSidebar:'), sidebars.indexOf('activityLogSidebar:'));
  assert.match(websiteSection, /website\/(?:index|site-guide|site-policy)/u);
  assert.doesNotMatch(websiteSection, /brand-colors/u, 'brand color design should not be part of public navigation');
  assert.doesNotMatch(websiteSection, /contact/u, 'the standalone Contact page must not be forced into Website');
  assert.doesNotMatch(sidebars, /guideSidebar|philosophySidebar|policiesSidebar/u, 'unused cross-category sidebars must be removed');

  for (const source of [overview, philosophy, environment, contact]) {
    assert.match(source, /^displayed_sidebar: null$/mu, 'standalone content should not inherit another category sidebar');
  }
  assert.match(siteGuide, /^displayed_sidebar: websiteSidebar$/mu);
  assert.equal(await exists('docs/design/brand-colors.md'), true, 'brand implementation reference should remain internal');
  assert.equal(await exists('content/website/brand-colors.md'), false, 'brand colors should not remain published');
  assert.match(await read('../Docs/manuals/activity-log-operations.md'), /## 記録の原則/u);
  assert.doesNotMatch(await read('../Docs/manuals/activity-log-operations.md'), /\/docs\/activity-log/u,
    'Workspace Manual must not depend on a Website URL');
  assert.doesNotMatch(await read('../Docs/workflows/personal-practice-and-research-publication.md'), /slug:|\/docs\/methodology/u,
    'Workspace Workflow must not depend on Website front matter or return links');

  const navbar = config.slice(config.indexOf('navbar: {'), config.indexOf('footer: {'));
  const githubIndex = navbar.indexOf("label: 'GitHub'");
  const aboutIndex = navbar.indexOf("label: 'About'");
  assert.ok(githubIndex >= 0 && aboutIndex > githubIndex, 'About must be the final, right-aligned navbar item');
  assert.match(navbar, /sidebarId: 'aboutSidebar',\s+position: 'right',\s+label: 'About'/u);
  assert.equal((navbar.match(/label: 'About'/gu) ?? []).length, 1, 'About must appear once in the navbar');
});

test('Activity Log publication sources remain at their fixed paths and month anchors remain intact', async () => {
  const [october, november] = await Promise.all([
    read('content/activity-log/2026/2026-10.md'),
    read('content/activity-log/2026/2026-11.md'),
  ]);
  assert.ok(october.includes('## 10月31日 {/* #2026-10-31 */}'));
  assert.ok(november.includes('## 11月29日 {/* #2026-11-29 */}'));

  const [handler, automation, data] = await Promise.all([
    read('scripts/activity-log-task-handler.mjs'),
    read('scripts/activity-log-task-automation.mjs'),
    read('scripts/activity-log-data.mjs'),
  ]);
  assert.match(handler, /path\.resolve\(root, 'content', 'activity-log'/);
  assert.match(automation, /return `content\/activity-log\/\$\{year\}/);
  assert.match(automation, /https:\/\/atelier-yuu\.dev\/docs\/activity-log\/\$\{year\}/);
  assert.match(automation, /\/docs\/activity-log\/\$\{year\}\/\$\{year\}-\$\{month\}/);
  assert.doesNotMatch(automation, /atelier-yuu\.dev\/content\//);
  assert.match(data, /path\.resolve\('content\/activity-log'\)/);
  assert.match(data, /href: `\/docs\/activity-log\//);

  const {activityLogMonthBuildRoute} = await import('../scripts/activity-log-data.mjs');
  assert.equal(activityLogMonthBuildRoute('2026/2026-10.md'), 'docs/activity-log/2026/2026-10/index.html');
  assert.equal(activityLogMonthBuildRoute('2027/2026-01.md'), null, 'month route paths must use one consistent year');
});

test('published Activity Log month sources exactly match independent filesystem discovery', async () => {
  const activityLogDirectory = fileURLToPath(new URL('../content/activity-log/', import.meta.url));
  const entries = await readdir(activityLogDirectory, {withFileTypes: true});
  const monthPaths = [];

  for (const entry of entries) {
    if (entry.isFile() && entry.name === 'index.md') continue;
    assert.equal(entry.isDirectory() && /^\d{4}$/u.test(entry.name), true,
      `unexpected Activity Log entry: ${entry.name}`);

    const year = entry.name;
    for (const yearEntry of await readdir(path.join(activityLogDirectory, year), {withFileTypes: true})) {
      if (yearEntry.isFile() && yearEntry.name === '_category_.json') continue;
      const match = yearEntry.name.match(/^(\d{4})-(\d{2})\.md$/u);
      assert.equal(yearEntry.isFile() && match?.[1] === year && Number(match?.[2]) >= 1 && Number(match?.[2]) <= 12, true,
        `unexpected Activity Log year entry: ${year}/${yearEntry.name}`);
      monthPaths.push(`${year}/${yearEntry.name}`);
    }
  }

  const {loadActivityLog} = await import('../scripts/activity-log-data.mjs');
  const activityLog = await loadActivityLog();
  assert.deepEqual(activityLog.errors, [], 'Activity Log paths and records must be valid');
  const loadedPaths = activityLog.monthFiles.map((file) =>
    path.relative(activityLogDirectory, file).replaceAll(path.sep, '/'));
  assert.equal(new Set(loadedPaths).size, loadedPaths.length, 'month discovery must not return duplicate sources');
  assert.deepEqual(loadedPaths.sort(), monthPaths.sort(), 'loader must discover exactly the published monthly source files');
});

test('Activity Log methods use Workspace Docs and Website implementation contracts stay private', async () => {
  assert.equal(await exists('../Docs/manuals/activity-log-operations.md'), true, 'Workspace recording manual should remain the source');
  assert.equal(await exists('docs/policies/activity-log-guidelines.md'), false, 'duplicate Website recording manual should be retired');
  for (const file of [
    'procedures/activity-log-issue-registration.md',
    'design/activity-log-issue-validator.md', 'design/activity-log-task-handler.md',
  ]) {
    assert.equal(await exists(`docs/${file}`), true, `docs/${file} should remain`);
    assert.equal(await exists(`content/${file}`), false, `content/${file} must not be published`);
  }
});

test('Workspace Docs links stay contextual without a user-facing category', async () => {
  const [activity, workflow] = await Promise.all([
    read('content/activity-log/index.md'),
    read('../Docs/workflows/personal-practice-and-research-publication.md'),
  ]);
  assert.match(activity, /公開Activity Log記録Manual/);
  assert.match(activity, /https:\/\/github\.com\/Yuu503\/atelier-yuu-workspace\/blob\/main\/Docs\/manuals\/activity-log-operations\.md/u);
  assert.doesNotMatch(workflow, /slug:|Websiteの概要へ戻る/u);
  assert.equal(await exists('../Docs/workflows/personal-practice-and-research-publication.md'), true);
  assert.equal(await exists('workspace-docs-sidebars.ts'), false, 'unused Workspace Docs sidebar should be removed');
});

test('docs/ keeps its established indexes and only the used classification folders', async () => {
  for (const file of [
    'README.md', 'INDEX.md',
    'policies/README.md', 'design/README.md', 'design/brand-colors.md', 'procedures/README.md',
  ]) {
    assert.equal(await exists(`docs/${file}`), true, `docs/${file} should exist`);
  }
  for (const folder of ['policies', 'design', 'procedures']) {
    assert.equal(await exists(`docs/${folder}/INDEX.md`), false, `docs/${folder}/INDEX.md is unnecessary`);
  }
  assert.equal(await exists('docs/reports'), false, 'unused docs/reports should not be created');
});
