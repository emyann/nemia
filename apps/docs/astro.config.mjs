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
import { boardColours } from './src/theme.ts';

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

/** Gives every page the zoom of its wide diagrams, bundled with the site. */
const diagramZoom = {
  name: 'docs:diagram-zoom',
  hooks: { 'astro:config:setup': ({ injectScript }) => injectScript('page', "import '/src/zoom.ts';") },
};

/** How a block of code is drawn: in the board's own pair of code themes (`apps/web/src/lib/highlight.ts`), on the board's well. */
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
    diagramZoom,
    starlight({
      title: 'Nemia',
      logo: { src: './public/favicon.svg', alt: '' },
      head: [{ tag: 'style', content: boardColours(root) }],
      customCss: ['./src/styles/board.css'],
      expressiveCode: codeBlocks,
      sidebar: SIDEBAR,
      plugins: [starlightLinksValidator()],
    }),
  ],
});
