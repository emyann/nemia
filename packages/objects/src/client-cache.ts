/**
 * Where the command line keeps its cache on the machine it runs on: the one place the client that writes it and the daemon that sizes it
 * both read. Pure.
 */

/**
 * The folder of the command line's cache: `nemia` in `XDG_CACHE_HOME`, else in `.cache` of the home.
 * @param env The environment the command runs under, of which `XDG_CACHE_HOME` alone is read; an empty one names none.
 * @param home The home of the user it runs as, an absolute path.
 */
export const clientCacheIn = (env: { readonly [name: string]: string | undefined }, home: string) =>
  `${env.XDG_CACHE_HOME === undefined || env.XDG_CACHE_HOME === '' ? `${home}/.cache` : env.XDG_CACHE_HOME}/nemia`;
