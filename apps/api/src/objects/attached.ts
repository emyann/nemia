/**
 * The `content-disposition` of a file's bytes, which says the name to save them under (RFC 6266), its characters that are no header's
 * percent-encoded. Pure.
 */

/** A character `encodeURIComponent` leaves and a header's `filename*` does not take, percent-encoded. */
const escaped = (char: string) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`;

/**
 * The `content-disposition` of the file named `name`: shown where it can be, and saved under that name.
 * @param name The file's own name, with no folder.
 */
export const attachedAs = (name: string) => `inline; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, escaped)}`;
