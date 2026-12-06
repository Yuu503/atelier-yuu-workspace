import type {SidebarsConfig} from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  workspaceDocsSidebar: [
    {
      type: 'category',
      label: 'Workspace Docs',
      items: [
        {type: 'doc', id: 'workflows/personal-practice-and-research-publication'},
        {type: 'doc', id: 'manuals/activity-log-operations'},
      ],
    },
  ],
};

export default sidebars;
