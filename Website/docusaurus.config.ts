import {readdirSync} from 'node:fs';
import path from 'node:path';
import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

// This runs in Node.js - Don't use client-side code here (browser APIs, JSX...)

function findLatestActivityDoc(): string {
  const activityLogDirectory = path.resolve('content/activity-log');
  const years = readdirSync(activityLogDirectory, {withFileTypes: true})
    .filter((entry) => entry.isDirectory() && /^\d{4}$/.test(entry.name))
    .map((entry) => entry.name)
    .sort((left, right) => right.localeCompare(left));

  for (const year of years) {
    const month = readdirSync(path.join(activityLogDirectory, year))
      .filter((name) => /^\d{4}-\d{2}\.md$/.test(name))
      .map((name) => name.slice(0, 7))
      .filter((name) => name.startsWith(`${year}-`))
      .sort((left, right) => right.localeCompare(left))[0];
    if (month) return `/docs/activity-log/${year}/${month}`;
  }

  throw new Error('Activity Logの月次Markdownがありません');
}

const latestActivityDoc = findLatestActivityDoc();
const legacyActivityRoutes = [
  ['2026-10-29', 'assistant-design-notes'],
  ['2026-10-30', 'manual-screen-analysis'],
  ['2026-10-31', 'mvp-version'],
  ['2026-11-01', 'screen-picker'],
  ['2026-11-06', 'git-submodules'],
  ['2026-11-07', 'node-sites-mcp'],
  ['2026-11-11', 'docusaurus-process'],
  ['2026-11-12', 'nuget-feed'],
  ['2026-11-14', 'fonts-and-agents'],
  ['2026-11-15', 'github-proposals'],
  ['2026-11-17', 'orchestration-cli-mcp'],
  ['2026-11-18', 'codex-skills-review'],
  ['2026-11-19', 'github-notifications-permissions'],
].map(([date, slug]) => {
  const [year, month, day] = date.split('-');
  return {
    from: `/blog/${year}/${month}/${day}/${slug}`,
    to: `/docs/activity-log/${year}/${year}-${month}#${date}`,
  };
});

const config: Config = {
  title: 'Atelier Yuu',
  tagline: '考え、試し、記録する。',

  // Future flags, see https://docusaurus.io/docs/api/docusaurus-config#future
  future: {
    v4: true, // Improve compatibility with the upcoming Docusaurus v4
  },

  // Set the production url of your site here
  url: 'https://atelier-yuu.dev',
  // Set the /<baseUrl>/ pathname under which your site is served
  // For GitHub pages deployment, it is often '/<projectName>/'
  baseUrl: '/',

  onBrokenLinks: 'throw',
  headTags: [
    {
      tagName: 'link',
      attributes: {
        rel: 'icon',
        type: 'image/svg+xml',
        href: '/img/brand/favicon-light.svg',
        media: '(prefers-color-scheme: light)',
      },
    },
    {
      tagName: 'link',
      attributes: {
        rel: 'icon',
        type: 'image/svg+xml',
        href: '/img/brand/favicon-dark.svg',
        media: '(prefers-color-scheme: dark)',
      },
    },
    {
      tagName: 'link',
      attributes: {rel: 'preconnect', href: 'https://fonts.googleapis.com'},
    },
    {
      tagName: 'link',
      attributes: {
        rel: 'preconnect',
        href: 'https://fonts.gstatic.com',
        crossorigin: 'anonymous',
      },
    },
    {
      tagName: 'link',
      attributes: {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600;700&display=swap',
      },
    },
  ],
  markdown: {
    mermaid: true,
  },

  // Even if you don't use internationalization, you can use this field to set
  // useful metadata like html lang. For example, if your site is Chinese, you
  // may want to replace "en" with "zh-Hans".
  i18n: {
    defaultLocale: 'ja',
    locales: ['ja'],
  },

  presets: [
    [
      'classic',
      {
        docs: {
          path: 'content',
          routeBasePath: 'docs',
          include: [
            '**/*.{md,mdx}',
          ],
          sidebarPath: './sidebars.ts',
        },
        sitemap: {
          ignorePatterns: [
            'https://atelier-yuu.dev/docs/activity-log/operations',
            'https://atelier-yuu.dev/docs/methodology/practice-and-research',
          ],
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  plugins: [
    [
      '@docusaurus/plugin-client-redirects',
      {
        redirects: [
          {from: '/docs/activity-log-guidelines', to: '/docs/activity-log'},
          {from: '/blog', to: latestActivityDoc},
          {from: '/blog/page/2', to: '/docs/activity-log/2026/2026-10'},
          {from: ['/blog/archive', '/blog/tags'], to: latestActivityDoc},
          {from: '/blog/tags/cli', to: '/docs/activity-log/2026/2026-11#2026-11-19'},
          {from: ['/blog/tags/git-hub', '/blog/tags/github'], to: '/docs/activity-log/2026/2026-11#2026-11-19'},
          {from: '/blog/tags/slack', to: '/docs/activity-log/2026/2026-11#2026-11-19'},
          ...legacyActivityRoutes,
        ],
      },
    ],
    [
      '@docusaurus/plugin-content-docs',
      {
        id: 'workspaceDocs',
        path: '../Docs',
        routeBasePath: 'workspace-docs',
        tagsBasePath: 'workspace-tags',
        include: [
          'workflows/personal-practice-and-research-publication.md',
          'manuals/activity-log-operations.md',
        ],
        sidebarPath: './workspace-docs-sidebars.ts',
        editUrl: 'https://github.com/Yuu503/atelier-yuu-workspace/edit/main/Docs/',
      },
    ],
  ],

  themeConfig: {
    colorMode: {
      defaultMode: 'light',
      respectPrefersColorScheme: true,
    },
    navbar: {
      logo: {
        alt: 'Atelier Yuu',
        src: 'img/brand/atelier-yuu-combination-light.svg',
        srcDark: 'img/brand/atelier-yuu-combination-dark.svg',
      },
      items: [
        {to: '/docs/overview', label: 'Overview', position: 'left'},
        {to: '/docs/site-guide', label: 'Site Guide', position: 'left'},
        {to: '/docs/philosophy', label: 'Philosophy', position: 'left'},
        {to: '/docs/methodology', label: 'Methodology', position: 'left'},
        {to: '/docs/research', label: 'Research', position: 'left'},
        {
          to: '/docs/activity-log',
          label: 'Activity Log',
          position: 'left',
          activeBasePath: '/docs/activity-log',
        },
        {
          href: 'https://github.com/Yuu503/atelier-yuu-website',
          label: 'GitHub',
          position: 'right',
        },
        {
          type: 'docSidebar',
          sidebarId: 'aboutSidebar',
          position: 'right',
          label: 'About',
        },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Contents',
          items: [
            {label: 'Philosophy', to: '/docs/philosophy'},
            {label: 'Methodology', to: '/docs/methodology'},
            {label: 'Research', to: '/docs/research'},
            {label: 'Activity Log', to: '/docs/activity-log'},
            {label: 'About', to: '/docs/about'},
          ],
        },
        {
          title: 'Information',
          items: [
            {label: 'Overview', to: '/docs/overview'},
            {label: 'Site Guide', to: '/docs/site-guide'},
            {label: 'Contact', to: '/docs/contact'},
          ],
        },
        {
          title: 'Policies',
          items: [
            {label: 'Privacy Policy', to: '/docs/privacy-policy'},
            {label: 'Cookie Policy', to: '/docs/cookie-policy'},
            {label: 'Terms of Use', to: '/docs/terms-of-use'},
            {label: 'Copyright & License', to: '/docs/copyright-license'},
            {label: 'Website Management', to: '/docs/site-policy'},
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} Atelier Yuu. Built with Docusaurus.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
      additionalLanguages: ['csharp', 'powershell', 'yaml', 'json', 'mermaid'],
    },
  } satisfies Preset.ThemeConfig,
  themes: ['@docusaurus/theme-mermaid'],
};

export default config;
