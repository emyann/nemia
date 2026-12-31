/**
 * `nemia download <product> [--out <path>]`: the bytes of a file a step left, written where it is typed: under the name `--out` gives, else
 * under its own in the folder the command is typed in. A file there already is never written over. The product is found across factories by
 * its name, which is its own.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_NAMESPACE, DOWNLOAD_WORDS, type Args } from 'objects';
import { asked } from '../../objects.ts';
import { Refused } from '../../refused.ts';
import { said, textArg } from '../requests.ts';

/** `bytes` written to `out`, a new file: refused where something is there already, or where it cannot be written. */
const writtenNew = (name: string, out: string, bytes: Uint8Array) => {
  try {
    fs.writeFileSync(out, bytes, { flag: 'wx' });
  } catch (err) {
    const there = (err as NodeJS.ErrnoException).code === 'EEXIST';
    const why = there ? `${out} is there already, and is not written over` : `${out} could not be written (${(err as Error).message})`;
    throw new Refused(`nemia download: ${why}: name another path, nemia download ${name} --out <path>`);
  }
};

/**
 * `nemia download`'s runner, on the words parsed against its words.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function download(args: Args) {
  const verb = DOWNLOAD_WORDS.name;
  const name = textArg(args, 'name') ?? '';
  const product = await asked(verb, (c) => c.products.getAll({ params: { name } }));
  const namespace = product.metadata.namespace ?? DEFAULT_NAMESPACE;
  const { body } = await asked(verb, (c) => c.products.content({ params: { namespace, name }, query: {} }));
  const out = textArg(args, 'out') ?? path.posix.basename(product.spec.path);
  writtenNew(name, out, body);
  said([`${product.spec.path}  ${body.length} bytes  written to ${out}`]);
  return 0;
}
