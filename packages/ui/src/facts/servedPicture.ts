/** Where the small pictures of a file the api serves are read: a strip's plate or a row's, and a frame's. Pure, with no import. */

/**
 * The address of a file a step left (`…/files/<path>`), of one its gate asks about
 * (`…/gate/files/<path>?at=<commit>`), of one of the run's base (`…/base/files/<path>`), of one a branch changed
 * (`…/changed/files/<path>?at=<commit>`), or of one the list of every run's files names (`…/products/<name>/content`).
 */
const SERVED =
  /^\/api\/(?:runs\/[^/?]+\/(?:base|changed|steps\/[^/?]+(?:\/gate)?)\/files\/[^/?]+|namespaces\/[^/?]+\/products\/[^/?]+\/content)(\?.*)?$/;

/** The address `url` asked with `query`, or as it is where the api makes no small picture at it. */
function askedAs(url: string, query: string) {
  const served = SERVED.exec(url);
  return served === null ? url : `${url}${served[1] === undefined ? '?' : '&'}${query}`;
}

/**
 * The address of the thumbnail of the file at `url`: the api answers a small picture cut from its top, or the file where it makes none. An
 * address the api makes none at is answered as it is.
 * @param url The file's address, as the api gave it.
 */
export const thumbnailOf = (url: string) => askedAs(url, 'as=thumbnail');

/**
 * The address of the preview of the file at `url`: the api answers the whole picture in few bytes, under the file's own width and height,
 * or the file where it makes none. An address the api makes none at is answered as it is.
 * @param url The file's address, as the api gave it.
 * @param beside The address of the picture it is compared with, none for one alone: the two are made at one scale and quality.
 */
export const previewOf = (url: string, beside?: string) =>
  askedAs(url, beside !== undefined && SERVED.test(beside) ? `as=preview&beside=${encodeURIComponent(beside)}` : 'as=preview');
