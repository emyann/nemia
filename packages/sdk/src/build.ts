/**
 * The build of a program: its file and all it imports bundled into one, `carried/<name>.mjs`, and its document written from what the
 * bundle itself says of the program, `programs/<name>/program.yaml`, both in the folder of a template or an add-on. Asked to check, it
 * writes nothing and says which of the two is not what the code makes now.
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { build } from 'esbuild';
import yaml from 'js-yaml';
import type { Declaration } from './declaration.ts';
import { messageOf } from './working.ts';

/** What a person has to mend before a program is built, in words. */
export class BuildRefused extends Error {
  override readonly name = 'BuildRefused';
}

/** The line a bundle opens with: a dependency written for CommonJS asks for `require`, which a module has none of. */
const REQUIRE = "import { createRequire as nemiaRequire } from 'node:module';\nconst require = nemiaRequire(import.meta.url);";

/** The program of `source` and all it imports, as the text of one module that runs it. */
const bundled = async (source: string) => {
  const dir = path.dirname(source);
  const built = await build({
    absWorkingDir: dir,
    stdin: {
      contents: `import program from ${JSON.stringify(`./${path.basename(source)}`)};\nimport { run } from '@nemia/sdk/run';\nawait run(program);\n`,
      resolveDir: dir,
      sourcefile: 'nemia-program.js',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    banner: { js: REQUIRE },
    charset: 'utf8',
    write: false,
    logLevel: 'silent',
  }).catch((err: unknown) => {
    throw new BuildRefused(`${source} does not bundle: ${messageOf(err)}`, { cause: err });
  });
  return built.outputFiles[0]?.text ?? '';
};

/** What the bundle `text` says of its program: its document, and the type of each setting it reads. */
const described = async (text: string, source: string) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nemia-sdk-'));
  try {
    const file = path.join(dir, 'program.mjs');
    fs.writeFileSync(file, text);
    const { stdout } = await promisify(execFile)(process.execPath, [file, '--describe'], { encoding: 'utf8' }).catch((err: unknown) => {
      const said = (err as { stderr?: string }).stderr?.trim();
      throw new BuildRefused(`${source} says no program: ${said ? said : messageOf(err)}`, { cause: err });
    });
    return JSON.parse(stdout.trim().split('\n').at(-1) ?? '') as { document: Declaration; settings: Readonly<Record<string, string>> };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

/** Refuses a setting the manifest of `to` declares with a type other than the program's. */
const typesHeld = (to: string, settings: Readonly<Record<string, string>>) => {
  const manifest = path.join(to, 'nemia.yaml');
  if (!fs.existsSync(manifest))
    throw new BuildRefused(`${to} holds no nemia.yaml: give --to the folder of the template or the add-on the program goes with`);
  const read = yaml.load(fs.readFileSync(manifest, 'utf8')) as { spec?: { settings?: Record<string, { type?: string }> } } | undefined;
  for (const [name, type] of Object.entries(settings)) {
    const declared = read?.spec?.settings?.[name]?.type;
    if (declared !== undefined && declared !== type)
      throw new BuildRefused(`the setting ${name} is a ${declared} in ${manifest}, and the program reads a ${type}: make the two alike`);
  }
};

/** The two files a program is built into, by their path in the folder, each with its text. */
const filesOf = async (source: string, to: string) => {
  if (!fs.existsSync(source)) throw new BuildRefused(`${source} is not there: give the program's file`);
  const text = await bundled(path.resolve(source));
  const { document, settings } = await described(text, source);
  typesHeld(to, settings);
  const { name } = document.metadata;
  const note = `# Written by \`nemia-sdk build\` from ${path.basename(source)}: change that file and build again.\n`;
  return [
    [`carried/${name}.mjs`, text],
    [`programs/${name}/program.yaml`, note + yaml.dump(document, { lineWidth: -1, noRefs: true })],
  ] as const;
};

/**
 * Builds a program into the folder of a template or an add-on, and answers the paths written.
 * @param source The program's file.
 * @param to The folder, which holds a `nemia.yaml`.
 */
export const buildInto = async (source: string, to: string) => {
  const files = await filesOf(source, to);
  return files.map(([file, text]) => {
    const target = path.join(to, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
    return target;
  });
};

/**
 * The files of a program that are not what its code makes now: missing, or changed on either side. Writes nothing.
 * @param source The program's file.
 * @param to The folder it was built into.
 */
export const driftedIn = async (source: string, to: string) => {
  const files = await filesOf(source, to);
  return files
    .map(([file, text]) => ({ target: path.join(to, file), text }))
    .filter(({ target, text }) => !fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== text)
    .map(({ target }) => target);
};
