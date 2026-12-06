/**
 * The board can be installed: its manifest parses and holds what an install asks for, each icon it names exists as a PNG of the
 * size it says, and the page's head links them. It reads `public/`, which the build copies into `dist/` unchanged, so these are
 * the bytes the api serves.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

type Icon = { src: string; sizes: string; type: string; purpose: string };
type Manifest = Record<string, unknown> & { icons: Icon[] };
const manifest = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'manifest.webmanifest'), 'utf8')) as Manifest;

function pngSize(file: string) {
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.subarray(1, 4).toString('latin1'), 'PNG', `${file} is not a PNG`);
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

function head(pattern: RegExp, what: string) {
  const found = html.match(pattern);
  assert.ok(found, `index.html has no ${what}`);
  return found;
}

test('the manifest holds what an install asks for', () => {
  assert.equal(manifest.name, 'Nemia', 'manifest name');
  assert.equal(manifest.short_name, 'Nemia', 'manifest short_name');
  assert.equal(manifest.display, 'standalone', 'manifest display');
  assert.equal(manifest.start_url, '/', 'manifest start_url');
  assert.equal(manifest.scope, '/', 'manifest scope');
  assert.equal(manifest.theme_color, '#0a0a0b', 'manifest theme_color');
  assert.equal(manifest.background_color, '#0a0a0b', 'manifest background_color');
});

test('each icon the manifest names exists as a PNG of its size', () => {
  for (const icon of manifest.icons) {
    const file = path.join(PUBLIC, icon.src);
    assert.ok(fs.existsSync(file), `manifest icon ${icon.src} is not in public/`);
    assert.equal(icon.type, 'image/png', `manifest icon ${icon.src} type`);
    assert.equal(pngSize(file), icon.sizes, `manifest icon ${icon.src} sizes`);
  }
  const has = (sizes: string, purpose: string) => manifest.icons.some((icon) => icon.sizes === sizes && icon.purpose === purpose);
  assert.ok(has('192x192', 'any'), 'manifest has no 192 icon for any');
  assert.ok(has('512x512', 'any'), 'manifest has no 512 icon for any');
  assert.ok(has('512x512', 'maskable'), 'manifest has no 512 maskable icon');
});

test('the head links the manifest, the favicon and the apple-touch icon', () => {
  assert.equal(head(/<link rel="manifest" href="([^"]+)"/, 'manifest link')[1], '/manifest.webmanifest');
  const favicon = head(/<link rel="icon" href="([^"]+)"/, 'favicon link')[1] ?? '';
  assert.ok(fs.existsSync(path.join(PUBLIC, favicon)), `favicon ${favicon} is not in public/`);
  const touch = head(/<link rel="apple-touch-icon" href="([^"]+)"/, 'apple-touch-icon link')[1] ?? '';
  assert.ok(fs.existsSync(path.join(PUBLIC, touch)), `apple-touch-icon ${touch} is not in public/`);
  assert.equal(pngSize(path.join(PUBLIC, touch)), '180x180', 'apple-touch-icon size');
});

test('the theme colour matches the manifest in dark and is the light background in light', () => {
  const dark = head(/<meta name="theme-color" content="([^"]+)" media="\(prefers-color-scheme: dark\)" \/>/, 'dark theme-color');
  assert.equal(dark[1], manifest.theme_color);
  const light = head(/<meta name="theme-color" content="([^"]+)" media="\(prefers-color-scheme: light\)" \/>/, 'light theme-color');
  assert.equal(light[1], '#faf9fa');
});
