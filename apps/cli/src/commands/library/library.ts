/**
 * `nemia library add` and `rm`'s runners: an item added to a factory or its add taken off (`libraryadds.put`, `libraryadds.delete`),
 * printed with its
 * state. The library is read by `nemia get <kind> -A`.
 */
import { LIBRARY_ADD_WORDS, LIBRARY_RM_WORDS, serverTarget, type Args, type LibraryAdd } from 'objects';
import { asked } from '../../objects.ts';
import { said, textArg } from '../requests.ts';

/** The line of an add: its name in the factory, its state, and the local server the factory runs now. */
const addLine = (add: LibraryAdd) => {
  const runs = add.spec.server === undefined ? '' : `, runs ${serverTarget(add.spec.server)}`;
  return `${add.metadata.name} added in ${add.metadata.namespace ?? ''}: ${add.status.state}${runs}${add.status.message ? `, ${add.status.message}` : ''}`;
};

/** The factory and the add's object name `args` name. */
const addOf = (args: Args) => ({
  namespace: textArg(args, 'factory') ?? '',
  name: `${textArg(args, 'kind') ?? ''}.${textArg(args, 'name') ?? ''}`,
});

/**
 * `nemia library add <kind> <name> --factory <factory>`'s runner: the item added, and its state.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function libraryAdd(args: Args) {
  const params = addOf(args);
  said([addLine(await asked(LIBRARY_ADD_WORDS.name, (c) => c.libraryadds.put({ params, query: {}, payload: {} })))]);
  return 0;
}

/**
 * `nemia library rm <kind> <name> --factory <factory>`'s runner: the add taken off, the item left in the library.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function libraryRm(args: Args) {
  const params = addOf(args);
  const { metadata } = await asked(LIBRARY_RM_WORDS.name, (c) => c.libraryadds.delete({ params }));
  said([`${metadata.name} taken off in ${metadata.namespace ?? ''}`]);
  return 0;
}
