import { defineConfig } from 'vitepress';

export default defineConfig({
  title: 'Tuyere Release Notes',
  description: 'Release notes and changelog for Tuyere.',
  cleanUrls: true,
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['link', { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' }],
    ['link', { rel: 'alternate', type: 'application/atom+xml', title: 'Tuyere Releases', href: '/feed.xml' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:title', content: 'Tuyere Release Notes' }],
    ['meta', { property: 'og:description', content: 'Release notes and changelog for Tuyere.' }],
    ['meta', { property: 'og:image', content: '/tuyere-mark-512.png' }],
    ['meta', { name: 'twitter:card', content: 'summary' }],
  ],
  themeConfig: {
    logo: '/tuyere-mark.svg',
    nav: [
      { text: 'Docs', link: 'https://docs.tuyerelab.dev' },
      { text: 'Calculator', link: 'https://toolkit.tuyerelab.dev' },
    ],
    socialLinks: [
      { icon: 'github', link: 'https://github.com/AnvarSh1/tuyere' },
    ],
    footer: {
      message: 'Released under the MIT License.',
      copyright: 'Apache Spark, Spark and the Spark logo are trademarks of the Apache Software Foundation. This project is not affiliated with or endorsed by the ASF.',
    },
  },
});
