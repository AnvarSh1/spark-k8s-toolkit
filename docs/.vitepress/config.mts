import { defineConfig } from 'vitepress';

export default defineConfig({
  title: 'Tuyere',
  description: 'Sizing, tuning, and job management for Apache Spark on Kubernetes.',
  srcExclude: ['brand/**', 'plan.md'],
  cleanUrls: true,
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['link', { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:title', content: 'Tuyere Docs' }],
    ['meta', { property: 'og:description', content: 'Sizing, tuning, and job management for Apache Spark on Kubernetes.' }],
    ['meta', { property: 'og:image', content: '/tuyere-mark-512.png' }],
    ['meta', { name: 'twitter:card', content: 'summary' }],
  ],
  themeConfig: {
    logo: '/tuyere-mark.svg',
    nav: [
      { text: 'Guide', link: '/guide/getting-started' },
      { text: 'API', link: '/api/' },
      { text: 'Helm', link: '/helm/' },
      { text: 'Calculator', link: 'https://toolkit.tuyerelab.dev' },
      { text: 'Release Notes', link: 'https://changelog.tuyerelab.dev' },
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
          text: 'Reference',
          items: [
            { text: 'Linter Rules', link: '/guide/linter-rules' },
            { text: 'Formulas', link: '/guide/formulas' },
            { text: 'Releasing', link: '/guide/releasing' },
            { text: 'Verification Status', link: '/VERIFY' },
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
      message: 'Released under the MIT License.',
      copyright: 'Apache Spark, Spark and the Spark logo are trademarks of the Apache Software Foundation. This project is not affiliated with or endorsed by the ASF.',
    },
    search: {
      provider: 'local',
    },
  },
});
