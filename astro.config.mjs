import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import { unified } from '@astrojs/markdown-remark';
import sitemap from '@astrojs/sitemap';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeImageLoading from './src/plugins/rehype-image-loading.mjs';
import rehypeBlogImages from './src/plugins/rehype-blog-images.mjs';
import rehypeYouTubeEmbeds from './src/plugins/rehype-youtube-embeds.mjs';

const remarkPlugins = [remarkGfm, remarkMath];
const rehypePlugins = [rehypeImageLoading, rehypeYouTubeEmbeds, rehypeKatex, rehypeBlogImages];

export default defineConfig({
  site: 'https://tung.mockingbird.team',
  trailingSlash: 'ignore',
  vite: {
    // Use native watching on local disks. Opt in to polling for synced/network folders.
    server: {
      watch: {
        usePolling: process.env.ASTRO_USE_POLLING === '1',
        interval: 300,
        // Local image processing and caches can hold files open on Windows.
        ignored: [/[\\/](?:\.tmp|\.gallery-cache)(?:[\\/]|$)/],
      },
    },
  },
  integrations: [
    mdx(),
    sitemap({
      filter: (page) => new URL(page).pathname.replace(/\/$/, '') !== '/academic',
    }),
  ],
  markdown: {
    // Image structure is finalized at build time; the browser only handles interaction.
    processor: unified({
      gfm: false,
      remarkPlugins,
      rehypePlugins,
    }),
  },
});
