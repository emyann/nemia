#!/usr/bin/env node
/**
 * `nemia-sdk build <file> --to <folder> [--check]`: exits 0 built or unchanged, 1 where a file drifted or the build is refused, 2 on a
 * wrong line.
 */
import { parseArgs } from 'node:util';
import { BuildRefused, buildInto, driftedIn } from '../src/build.ts';

const HELP = `nemia-sdk build <file> --to <folder> [--check]

Bundles the program of <file> into carried/<name>.mjs and writes its programs/<name>/program.yaml, both in <folder>, a template or an
add-on. Commit both.

  --to <folder>  the folder that holds the template's or the add-on's nemia.yaml
  --check        write nothing; exit 1 where either file is not what the code makes now
`;

/** The words of the command line, or why they are wrong. */
const asked = () => {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { to: { type: 'string' }, check: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
    });
    const [verb, file, ...more] = positionals;
    if (values.help === true || verb === undefined) return { help: true } as const;
    if (verb !== 'build' || file === undefined || more.length > 0 || values.to === undefined)
      return { wrong: 'write: nemia-sdk build <file> --to <folder> [--check]' } as const;
    return { file, to: values.to, check: values.check === true } as const;
  } catch (err) {
    return { wrong: err instanceof Error ? err.message : String(err) } as const;
  }
};

/** Does what is asked and answers the exit code. */
const main = async () => {
  const line = asked();
  if (line.wrong !== undefined) {
    process.stderr.write(`nemia-sdk: ${line.wrong}\n`);
    return 2;
  }
  if (line.help) {
    process.stdout.write(HELP);
    return 0;
  }
  try {
    if (!line.check) {
      for (const file of await buildInto(line.file, line.to)) process.stdout.write(`wrote ${file}\n`);
      return 0;
    }
    const drifted = await driftedIn(line.file, line.to);
    for (const file of drifted)
      process.stderr.write(`${file} is not what ${line.file} makes: run nemia-sdk build ${line.file} --to ${line.to}, and commit it\n`);
    return drifted.length === 0 ? 0 : 1;
  } catch (err) {
    if (!(err instanceof BuildRefused)) throw err;
    process.stderr.write(`nemia-sdk: ${err.message}\n`);
    return 1;
  }
};

process.exitCode = await main();
