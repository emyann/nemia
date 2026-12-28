/**
 * A file's one key on the board, which it is drawn, keyed and opened by: its path from its step's folder, else the name it is served by,
 * else, for a file outside every folder of its step, the path its closeout gave, which is shown and never matched.
 * @param file The file, as the api serves it.
 */
export const fileKey = (file: { readonly path: string; readonly relativePath?: string | undefined; readonly name?: string }) =>
  file.relativePath ?? file.name ?? file.path;
