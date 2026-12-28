import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import react from '@astrojs/react';
import starlight from '@astrojs/starlight';
import tailwindcss from '@tailwindcss/vite';
import starlightLinksValidator from 'starlight-links-validator';
import { COUNTER } from './src/analytics.ts';
import { remarkCatalog } from './src/catalog.ts';
import { remarkGenerated } from './src/generated.ts';
import { remarkGlossary } from './src/glossary.ts';
import { remarkMermaid } from './src/mermaid.ts';
import { remarkRepoPaths } from './src/repo-paths.ts';
import { PICTURE } from './src/share.ts';
import { SIDEBAR } from './src/sidebar.ts';
import { remarkSnippet } from './src/snippet.ts';
import { boardColours } from './src/theme.ts';
import { scopedViews } from './src/views/scoped.ts';

/** The repository's root, where the pages read the package docs' diagrams and the contexts' glossary tables. */
const root = fileURLToPath(new URL('../..', import.meta.url));

/**
 * The addresses the docs had while they were the whole site, each sent to its page under `/docs/`: GitHub sends a reader of the site's
 * earlier hosts here with the path they asked for.
 */
const redirects = Object.fromEntries(
  SIDEBAR.flatMap((entry) => entry.items ?? [entry])
    .filter(({ link }) => link !== '/docs/')
    .map(({ link }) => [link.slice('/docs'.length, -1), link]),
);

/** What the parts of a closeout are drawn with, which Node loads as it is at build. */
const drawnWith = Object.keys(JSON.parse(fs.readFileSync(`${root}packages/ui/package.json`, 'utf8')).dependencies).filter(
  (name) => name !== 'objects',
);

/**
 * Inlines every dependency into the prerender environment on `astro build` alone, where Node cannot load `cookie`'s named
 * exports for Astro's prerenderer; in dev, Astro's own external lists stay, so Vite's runner never evaluates a CommonJS package. What the
 * parts are drawn with is left out of it (`drawnWith`): bundled a second time beside the browser's copy, it takes 400 MB more.
 */
const prerenderInlinedOnBuild = {
  name: 'prerender-inlined-on-build',
  hooks: {
    'astro:config:setup': ({ command, updateConfig }) => {
      if (command === 'build')
        updateConfig({ vite: { environments: { prerender: { resolve: { noExternal: true, external: drawnWith } } } } });
    },
  },
};

/** Gives every page the zoom of its wide diagrams and the growth of its search dialog, bundled with the site. */
const pageScripts = {
  name: 'docs:page-scripts',
  hooks: { 'astro:config:setup': ({ injectScript }) => injectScript('page', "import '/src/search.ts';\nimport '/src/zoom.ts';") },
};

/** Gives each redirect the picture its page is shared with, once it is built: Astro writes a redirect's page whole, with no head to set. */
const sharedRedirects = {
  name: 'docs:shared-redirects',
  hooks: {
    'astro:build:done': ({ dir }) => {
      const tags = PICTURE.map(({ property, content }) => `<meta property="${property}" content="${content}">`).join('');
      for (const from of Object.keys(redirects)) {
        const page = new URL(`.${from}/index.html`, dir);
        fs.writeFileSync(
          page,
          fs.readFileSync(page, 'utf8').replace('<body>', () => `${tags}<body>`),
        );
      }
    },
  },
};

/** The sheet of the drawings of a closeout's parts, alone of the site's: Tailwind builds it, and `scopedViews` keeps it to them. */
const drawingsSheet = { plugins: [tailwindcss()], css: { postcss: { plugins: [scopedViews()] } } };

/** How a block of code is drawn: in the board's own pair of code themes (`packages/ui/src/facts/highlight.ts`), on the board's well. */
const codeBlocks = {
  themes: ['one-dark-pro', 'github-light-high-contrast'],
  useStarlightUiThemeColors: false,
  styleOverrides: {
    borderRadius: '0',
    borderColor: 'var(--hairline)',
    codeBackground: 'var(--md-sys-color-surface-container-lowest)',
    codeFontFamily: 'var(--__sl-font-mono)',
    uiFontFamily: 'var(--__sl-font)',
    frames: {
      frameBoxShadowCssValue: 'none',
      terminalBackground: 'var(--md-sys-color-surface-container-lowest)',
      terminalTitlebarBackground: 'var(--md-sys-color-surface-container-low)',
      terminalTitlebarBorderBottomColor: 'var(--hairline)',
    },
  },
};

export default defineConfig({
  site: 'https://nemia.run',
  redirects,
  markdown: {
    processor: unified({
      remarkPlugins: [
        [remarkGlossary, { root }],
        [remarkCatalog, { root }],
        [remarkGenerated, { root }],
        [remarkSnippet, { root }],
        [remarkMermaid, { root }],
        [remarkRepoPaths, { root }],
      ],
    }),
  },
  vite: drawingsSheet,
  integrations: [
    react(),
    prerenderInlinedOnBuild,
    pageScripts,
    sharedRedirects,
    starlight({
      title: 'Nemia',
      logo: { src: './public/favicon.svg', alt: '' },
      head: [
        { tag: 'style', content: boardColours(root) },
        { tag: 'script', attrs: COUNTER },
        ...PICTURE.map((attrs) => ({ tag: 'meta', attrs })),
      ],
      customCss: ['./src/styles/board.css'],
      expressiveCode: codeBlocks,
      sidebar: SIDEBAR,
      plugins: [starlightLinksValidator()],
    }),
  ],
});
