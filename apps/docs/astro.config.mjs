import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';
import { remarkBase } from './src/base.ts';
import { remarkGenerated } from './src/generated.ts';
import { remarkGlossary } from './src/glossary.ts';
import { remarkMermaid } from './src/mermaid.ts';
import { SIDEBAR } from './src/sidebar.ts';

/** The repository's root, where the pages read the package docs' diagrams and the contexts' glossary tables. */
const root = fileURLToPath(new URL('../..', import.meta.url));

/** The path the site is served under: the repository's on GitHub Pages. Empty once the site has a domain of its own, its `site` then. */
const base = '/nemia';

/**
 * Inlines every dependency into the prerender environment on `astro build` alone, where Node cannot load `cookie`'s named
 * exports for Astro's prerenderer; in dev, Astro's own external lists stay, so Vite's runner never evaluates a CommonJS package.
 */
const prerenderInlinedOnBuild = {
  name: 'prerender-inlined-on-build',
  hooks: {
    'astro:config:setup': ({ command, updateConfig }) => {
      if (command === 'build') updateConfig({ vite: { environments: { prerender: { resolve: { noExternal: true } } } } });
    },
  },
};

export default defineConfig({
  site: 'https://emyann.github.io',
  base,
  markdown: {
    processor: unified({
      remarkPlugins: [
        [remarkGlossary, { root }],
        [remarkGenerated, { root }],
        [remarkMermaid, { root }],
        [remarkBase, { base }],
      ],
    }),
  },
  integrations: [
    prerenderInlinedOnBuild,
    starlight({
      title: 'Nemia',
      customCss: ['./src/styles/accent.css'],
      sidebar: SIDEBAR,
      plugins: [starlightLinksValidator()],
    }),
  ],
});
