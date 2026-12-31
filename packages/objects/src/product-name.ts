/**
 * The name of a product, a file a step of a run left: `<run>.<folder>.<file>`, the run's id, the number of the files folder it is in, which
 * no other folder ever has, and the first 16 digits of the sha256 of its path there. A run's id holds no dot, so the run is read off the
 * name: what judges a request by its run (the api's roles) and what looks the file up read the one spelling. Pure.
 */

/** How many digits of the sha256 of a product's path its name carries. */
export const PRODUCT_FILE_DIGITS = 16;

/** What a product's name says: the run it is of, the number of its files folder, and the digits of its path's sha256. */
export type ProductNameParts = { readonly run: string; readonly folder: number; readonly file: string };

/** A folder's number, as a name spells it: digits with no zero before them. */
const FOLDER = /^[1-9]\d{0,14}$/;

/** The digits of a path's sha256, as a name spells them. */
const FILE = new RegExp(`^[0-9a-f]{${PRODUCT_FILE_DIGITS}}$`);

/**
 * What `name` says of the product it names, or null where it is no product's name.
 * @param name The name, as a list of products answered it.
 */
export const productNamed = (name: string) => {
  const [run = '', folder = '', file = '', ...more] = name.split('.');
  return run === '' || more.length > 0 || !FOLDER.test(folder) || !FILE.test(file)
    ? null
    : ({ run, folder: Number(folder), file } satisfies ProductNameParts);
};

/**
 * The name of the product `parts` says, which `productNamed` reads back.
 * @param parts The run it is of, the number of its files folder, and the digits of its path's sha256.
 */
export const productNameOf = (parts: ProductNameParts) => `${parts.run}.${parts.folder}.${parts.file}`;
