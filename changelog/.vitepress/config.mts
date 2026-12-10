import { defineConfig } from 'vitepress';

export default defineConfig({
  title: 'Tuyere',
  titleTemplate: 'Release notes | Tuyere',
  description: 'Sizing and tuning for Apache Spark on Kubernetes. The calculator runs in your browser with no backend, no telemetry, no ads, no paid services.',
  cleanUrls: true,
  sitemap: { hostname: 'https://changelog.tuyerelab.dev' },
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['link', { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' }],
    ['link', { rel: 'alternate', type: 'application/atom+xml', title: 'Tuyere Releases', href: '/feed.xml' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:title', content: 'Release notes | Tuyere' }],
    ['meta', { property: 'og:description', content: 'Sizing and tuning for Apache Spark on Kubernetes. The calculator runs in your browser with no backend, no telemetry, no ads, no paid services.' }],
    ['meta', { property: 'og:image', content: '/tuyere-mark-512.png' }],
    ['meta', { name: 'twitter:card', content: 'summary' }],
  ],
  themeConfig: {
    logo: '/tuyere-mark.svg',
    nav: [
      { text: 'Home', link: 'https://tuyerelab.dev' },
      { text: 'Docs', link: 'https://docs.tuyerelab.dev' },
      { text: 'Calculator', link: 'https://toolkit.tuyerelab.dev' },
    ],
    socialLinks: [
      { icon: 'github', link: 'https://github.com/AnvarSh1/tuyere' },
    ],
    footer: {
      message: '<a href="https://tuyerelab.dev">Home</a> · <a href="https://docs.tuyerelab.dev">Docs</a> · <a href="https://toolkit.tuyerelab.dev">Calculator</a> · <a href="https://github.com/AnvarSh1/tuyere">GitHub</a><br>Released under the MIT License.',
      copyright: 'Apache Spark, Spark and the Spark logo are trademarks of the Apache Software Foundation. This project is not affiliated with or endorsed by the ASF.',
    },
  },
});
