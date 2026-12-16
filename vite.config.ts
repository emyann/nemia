/**
 * Vite+'s root config, which `vp check` (`npm run check`) reads for its format and its lint: the format is `.oxfmtrc.json` and the lint
 * `.oxlintrc.json`, each read here as the tools read them, JSON with comments, so the guards that read those two files read what runs.
 * `vp check` takes no shared config by its path: the presets `.oxlintrc.json` extends (`@interfere/landmines`') are read here into
 * objects, by the package's own resolution.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { parse } from 'jsonc-parser';
import { defineConfig } from 'vite-plus';

const read = (file: string) => parse(fs.readFileSync(file, 'utf8'));
const lint = read(new URL('./.oxlintrc.json', import.meta.url).pathname);
const require = createRequire(import.meta.url);
lint.extends = lint.extends.map((preset: string) => read(require.resolve(preset.replace(/^\.\/node_modules\//, ''))));

export default defineConfig({
  lint,
  fmt: read(new URL('./.oxfmtrc.json', import.meta.url).pathname),
});
