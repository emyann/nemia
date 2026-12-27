/** Where the small picture of a file the api serves is read, for a strip's plate or a row's preview. Pure, with no import. */

/**
 * The address of a file a step left (`…/files/<path>`, with `?from=folder` or not) or its gate asks about
 * (`…/gate/files/<path>?at=<commit>`).
 */
const SERVED = /^\/api\/runs\/[^/?]+\/steps\/[^/?]+\/(?:gate\/)?files\/[^/?]+(\?.*)?$/;

/**
 * The address of the thumbnail of the file at `url`: the api answers a small picture of it, or the file where it makes none. An address
 * the api makes none at is answered as it is.
 * @param url The file's address, as the api gave it.
 */
export function thumbnailOf(url: string) {
  const served = SERVED.exec(url);
  return served === null ? url : `${url}${served[1] === undefined ? '?' : '&'}as=thumbnail`;
}
