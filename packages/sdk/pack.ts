/**
 * The published package, made from the source: `node packages/sdk/pack.ts --out <dir>` writes `nemia-sdk-<version>.tgz` there and prints
 * its path. The code is bundled into plain JavaScript with its declarations beside it, and the manifest is written for npm: nothing of this
 * repository's other packages is in either. It publishes nothing (`tools/release/sdk.ts` does).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';

const PKG = import.meta.dirname;
const ROOT = path.join(PKG, '../..');

type Manifest = {
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly license: string;
  readonly dependencies: Readonly<Record<string, string>>;
};

/** The manifest npm is given, from the one of the source, less the package whose types alone the source reads. */
const published = ({ name, version, description, license, dependencies: { objects: _types, ...dependencies } }: Manifest) => ({
  name,
  version,
  description,
  license,
  type: 'module',
  sideEffects: false,
  homepage: 'https://nemia.run/docs/write-a-program/',
  repository: { type: 'git', url: 'git+https://github.com/emyann/nemia.git', directory: 'packages/sdk' },
  engines: { node: '>=22' },
  bin: { 'nemia-sdk': 'dist/bin/nemia-sdk.js' },
  exports: {
    '.': { types: './dist/src/index.d.ts', default: './dist/src/index.js' },
    './run': { types: './dist/src/run.d.ts', default: './dist/src/run.js' },
    './package.json': './package.json',
  },
  files: ['dist'],
  dependencies,
  publishConfig: { access: 'public' },
});

/** Writes the JavaScript of each entry and of the command into `dist`. */
const bundleInto = (dist: string) =>
  build({
    absWorkingDir: PKG,
    entryPoints: ['src/index.ts', 'src/run.ts', 'bin/nemia-sdk.ts'],
    outbase: '.',
    outdir: dist,
    bundle: true,
    splitting: true,
    chunkNames: 'src/[name]-[hash]',
    format: 'esm',
    platform: 'node',
    target: 'node22',
    external: ['esbuild'],
    legalComments: 'inline',
    logLevel: 'warning',
  });

/** Writes the declarations the two entries reach into `dist`, each import naming the file as it is published. */
const declareInto = (dist: string, scratch: string) => {
  const config = path.join(scratch, 'tsconfig.json');
  fs.writeFileSync(
    config,
    JSON.stringify({
      extends: path.join(PKG, 'tsconfig.json'),
      compilerOptions: {
        noEmit: false,
        declaration: true,
        emitDeclarationOnly: true,
        rootDir: PKG,
        outDir: path.join(scratch, 'types'),
        resolveJsonModule: true,
        typeRoots: [path.join(ROOT, 'node_modules/@types')],
      },
      files: [path.join(PKG, 'src/index.ts'), path.join(PKG, 'src/run.ts')],
      include: [],
      exclude: [],
    }),
  );
  execFileSync(path.join(ROOT, 'node_modules/.bin/tsrs'), ['-p', config], { cwd: PKG, stdio: ['ignore', 'inherit', 'inherit'] });
  const seen = new Set<string>();
  const copy = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const text = fs.readFileSync(path.join(scratch, 'types', file), 'utf8');
    for (const [, specifier] of text.matchAll(/(?:from |import\()['"](\.[^'"]+)\.ts['"]/g))
      copy(path.join(path.dirname(file), `${specifier}.d.ts`));
    fs.mkdirSync(path.dirname(path.join(dist, file)), { recursive: true });
    fs.writeFileSync(path.join(dist, file), text.replaceAll(/((?:from |import\()['"]\.[^'"]+)\.ts(['"])/g, '$1.js$2'));
  };
  for (const entry of ['src/index.d.ts', 'src/run.d.ts']) copy(entry);
};

/**
 * Packs the package into `out` and answers the tarball's path.
 * @param out The folder the tarball goes in, made where it is not there.
 */
export const packInto = async (out: string) => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'nemia-sdk-pack-'));
  try {
    const stage = path.join(scratch, 'package');
    await bundleInto(path.join(stage, 'dist'));
    declareInto(path.join(stage, 'dist'), scratch);
    const manifest = published(JSON.parse(fs.readFileSync(path.join(PKG, 'package.json'), 'utf8')) as Manifest);
    fs.writeFileSync(path.join(stage, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    fs.copyFileSync(path.join(PKG, 'README.md'), path.join(stage, 'README.md'));
    fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(stage, 'LICENSE'));
    fs.mkdirSync(out, { recursive: true });
    const [made] = JSON.parse(
      execFileSync('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', path.resolve(out)], {
        cwd: stage,
        encoding: 'utf8',
      }),
    ) as readonly { readonly filename: string }[];
    if (made === undefined) throw new Error(`npm packed nothing of ${stage}: run npm pack there and read what it says`);
    return path.join(path.resolve(out), made.filename);
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
};

if (import.meta.main) {
  const { out } = parseArgs({ options: { out: { type: 'string' } } }).values;
  if (out === undefined) {
    process.stderr.write('write: node packages/sdk/pack.ts --out <dir>\n');
    process.exitCode = 2;
  } else process.stdout.write(`${await packInto(out)}\n`);
}
