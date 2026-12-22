/**
 * The one path test the wall's decision and its contract share (`wall.ts`, `contracts/wall.contract.ts`): whether a folder holds a path.
 */

/**
 * Whether the folder `a` holds the path `b`: `b` is `a` or lies inside it.
 * @param a The folder, as `path.resolve` gives it.
 * @param b The path, as `path.resolve` gives it.
 */
export const holds = (a: string, b: string) => a === b || b.startsWith(a === '/' ? '/' : `${a}/`);
