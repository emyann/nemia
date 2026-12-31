/**
 * The rule of the store's layout: who writes a thing says where it lives. Each thing the store keeps is of one class (`FileClass`), and
 * `FILE_CLASSES` says of each who writes it, where it lives and the tables that hold it. The database's document is written from it
 * (`test/database-schema.ts`), so a class with no line does not compile. Pure.
 */

/**
 * The class of a thing the store keeps, by who writes it.
 * @public
 */
export type FileClass = 'definition' | 'setting' | 'record' | 'product' | 'byproduct' | 'upload';

/** What the rule says of one class: who writes its things, where they live, and the tables that hold a row for each, if any. */
type ClassRule = { readonly writer: string; readonly lives: string; readonly tables: readonly string[] };

/** Each class, in the order the document says them. */
export const FILE_CLASSES: Readonly<Record<FileClass, ClassRule>> = {
  definition: {
    writer: 'A person, or an agent whose proposal a person approved',
    lives:
      'A file of its factory’s own files or of a repository, which git can hold. The store keeps an index of it, and a clone of the repository under `clones/`, shared by every run, which has no row.',
    tables: ['definitions'],
  },
  setting: {
    writer: 'A person, through the board or a command',
    lives: 'A row of the database',
    tables: ['factories', 'access', 'retention', 'servers'],
  },
  record: {
    writer: 'Nemia, of what it did and saw',
    lives: 'A row of the database',
    tables: ['runs', 'tries', 'checks', 'changes', 'feed', 'frozen', 'strays'],
  },
  product: {
    writer: 'A step of a run, for whoever reads its work',
    lives: 'A file under `runs/<id>/artifacts/<step>`, with a row',
    tables: ['product_folders', 'products'],
  },
  byproduct: {
    writer: 'A step or a tool as it works, for itself alone',
    lives:
      'A folder of its run, such as its worktrees, its installs, its cache and its check logs, with a row for the folder and none for a file in it. What the runtime keeps of its own has none.',
    tables: ['run_folders'],
  },
  upload: {
    writer: 'A person, who hands a file to Nemia',
    lives: 'A file under `files/<namespace>/`, by its id, with a row; or a copy in the inputs folder of a run, which has one row',
    tables: ['files', 'run_folders'],
  },
};
