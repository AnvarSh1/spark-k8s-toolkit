import { defineConfig } from 'vitepress';
import { readdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import brand from '../../brand/sites.json';

const __dirname = dirname(fileURLToPath(import.meta.url));

function rulesSidebar() {
  const rulesDir = resolve(__dirname, '../rules');
  const files = readdirSync(rulesDir)
    .filter(f => f.endsWith('.md') && f !== 'index.md')
    .sort();
  return files.map(f => {
    const slug = f.replace('.md', '');
    const title = slug.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
    return { text: title, link: `/rules/${slug}` };
  });
}

export default defineConfig({
  title: 'Tuyere',
  titleTemplate: ':title | Tuyere',
  description: brand.description,
  srcExclude: ['brand/**', 'plan.md'],
  cleanUrls: true,
  sitemap: { hostname: 'https://docs.tuyerelab.dev' },
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['link', { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:title', content: 'Tuyere Docs' }],
    ['meta', { property: 'og:description', content: brand.description }],
    ['meta', { property: 'og:image', content: '/tuyere-mark-512.png' }],
    ['meta', { name: 'twitter:card', content: 'summary' }],
  ],
  themeConfig: {
    logo: '/tuyere-mark.svg',
    nav: [
      {
        text: 'Docs',
        items: [
          { text: 'Guide', link: '/guide/getting-started' },
          { text: 'Linter Rules', link: '/rules/' },
          { text: 'API', link: '/api/' },
          { text: 'Helm', link: '/helm/' },
        ],
      },
      { text: 'Home', link: 'https://tuyerelab.dev' },
      { text: 'Calculator', link: 'https://toolkit.tuyerelab.dev' },
      { text: 'Release notes', link: 'https://changelog.tuyerelab.dev' },
    ],
    sidebar: {
      '/guide/': [
        {
          text: 'Introduction',
          items: [
            { text: 'What is Tuyere?', link: '/guide/' },
            { text: 'Getting Started', link: '/guide/getting-started' },
          ],
        },
        {
          text: 'Control Plane',
          items: [
            { text: 'Configuration', link: '/guide/configuration' },
            { text: 'Security', link: '/guide/security' },
            { text: 'Deployment', link: '/guide/deployment' },
          ],
        },
        {
          text: 'Deep Dives',
          items: [
            { text: 'Sizing Executors', link: '/guide/sizing-executors' },
            { text: 'Pod Memory Explained', link: '/guide/pod-memory-explained' },
          ],
        },
        {
          text: 'Reference',
          items: [
            { text: 'Linter Rules', link: '/rules/' },
            { text: 'Formulas', link: '/guide/formulas' },
            { text: 'Releasing', link: '/guide/releasing' },
            { text: 'Verification Status', link: '/VERIFY' },
          ],
        },
      ],
      '/rules/': [
        {
          text: 'Linter Rules',
          items: [
            { text: 'Overview', link: '/rules/' },
            ...rulesSidebar(),
          ],
        },
      ],
      '/api/': [
        {
          text: 'API Reference',
          items: [
            { text: 'Overview', link: '/api/' },
            { text: 'Authentication', link: '/api/auth' },
            { text: 'Jobs', link: '/api/jobs' },
            { text: 'Runs', link: '/api/runs' },
            { text: 'Templates', link: '/api/templates' },
            { text: 'Schedules', link: '/api/schedules' },
            { text: 'Cluster', link: '/api/cluster' },
            { text: 'Validation', link: '/api/validation' },
          ],
        },
      ],
      '/helm/': [
        {
          text: 'Helm Chart',
          items: [
            { text: 'Installation', link: '/helm/' },
            { text: 'Values Reference', link: '/helm/values' },
            { text: 'RBAC', link: '/helm/rbac' },
          ],
        },
      ],
    },
    socialLinks: [
      { icon: 'github', link: 'https://github.com/AnvarSh1/tuyere' },
    ],
    editLink: {
      pattern: 'https://github.com/AnvarSh1/tuyere/edit/main/docs/:path',
    },
    footer: {
      message: '<a href="https://tuyerelab.dev">Home</a> · <a href="https://toolkit.tuyerelab.dev">Calculator</a> · <a href="https://changelog.tuyerelab.dev">Release notes</a> · <a href="https://github.com/AnvarSh1/tuyere">GitHub</a><br>Released under the MIT License.',
      copyright: 'Apache Spark, Spark and the Spark logo are trademarks of the Apache Software Foundation. This project is not affiliated with or endorsed by the ASF.',
    },
    search: {
      provider: 'local',
    },
  },
});
