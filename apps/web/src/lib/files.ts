/**
 * The Files page's facts, read by its rows, its filters and the viewer's sheet: what a person may do to a file of the list (`fileActs`,
 * proved by `contracts/file-acts.contract.ts`), what the page's address asks of the list (`filesSearch`, `filesAsked`), the factories it
 * offers (`factoryChoices`), a file as the viewer draws one (`fileFactsOf`), and what files come to in words (`totalsSaid`). Pure.
 */
import { bytesWords, PRODUCT_STATES, type Product, type ProductState, type ProductTotals } from 'objects';
import type { FileFacts } from 'ui/facts/filesShown';
import type { FileActsOf } from '../../contracts/file-acts.contract.ts';
import { type ProductsAsked, productFileUrl } from './api/products.ts';

/**
 * What a person may do to a file of the list: whether it opens and downloads, and whether its bytes are removed, its line is cleared from
 * the list, or neither.
 * @param file What the list says of it: its state, and whether its run is there.
 */
export const fileActs: FileActsOf = (file) => {
  const opens = file.state === 'kept';
  if (opens) return { opens, away: 'remove' };
  return { opens, away: file.owner === 'removed' ? 'clear' : null };
};

/**
 * What the page's address asks: the files of one factory there is, or those kept from a deleted one (`from`), of one run, in one state, and
 * those whose run was deleted alone (`owner`). A factory and a deleted one of its name are two keys, so neither is taken for the other.
 */
export type FilesSearch = {
  readonly namespace?: string;
  readonly from?: string;
  readonly run?: string;
  readonly state?: ProductState;
  readonly owner?: 'removed';
};

/** A name the api's selector can hold, which has no escape: no comma, `=`, `!` or space in it. */
const NAMED = /^[^\s,=!]+$/;

/** `value` where it is a name the selector can hold. */
const nameOf = (value: unknown) => (typeof value === 'string' && NAMED.test(value) ? value : undefined);

/**
 * The page's search, what it does not know dropped, and `namespace` where `from` is given too.
 * @param search The page's search, as the router parsed it.
 */
export const filesSearch = (search: Record<string, unknown>) => {
  const { state, owner } = search;
  const [from, namespace, run] = [nameOf(search.from), nameOf(search.namespace), nameOf(search.run)];
  const known = PRODUCT_STATES.find((one) => one === state);
  return {
    ...(from === undefined ? (namespace === undefined ? {} : { namespace }) : { from }),
    ...(run === undefined ? {} : { run }),
    ...(known === undefined ? {} : { state: known }),
    ...(owner === 'removed' ? { owner } : {}),
  } satisfies FilesSearch as FilesSearch;
};

/**
 * What the api's list is asked for the page's search: a factory there is as the list's namespace, everything else as its selector.
 * @param search The page's search (`filesSearch`).
 */
export const filesAsked = ({ namespace, from, run, state, owner }: FilesSearch) => {
  const terms = [
    ['spec.factory', from],
    ['spec.run', run],
    ['status.state', state],
    ['status.owner', owner],
  ].flatMap(([field, value]) => (value === undefined ? [] : [`${field}=${value}`]));
  return { namespace: namespace ?? null, ...(terms.length === 0 ? {} : { fieldSelector: terms.join(',') }) } satisfies ProductsAsked;
};

/**
 * The factory a file came from, and whether it was deleted since.
 * @param product The file, as the list has it.
 */
export const factoryOf = ({ metadata, spec }: Pick<Product, 'metadata' | 'spec'>) =>
  spec.factory === undefined ? { name: metadata.namespace ?? '', deleted: false } : { name: spec.factory, deleted: true };

/**
 * A factory's name as the page says it.
 * @param factory The factory, and whether it was deleted.
 */
export const factorySaid = ({ name, deleted }: { readonly name: string; readonly deleted: boolean }) =>
  deleted ? `${name} (deleted)` : name;

/** The id of the choice that narrows nothing, of any of the page's filters. */
export const ALL = 'all';

/** The id of a choice of the Factory filter: a deleted factory's apart from the one of its name there is now. */
const choiceId = ({ name, deleted }: { readonly name: string; readonly deleted: boolean }) => `${deleted ? 'from' : 'factory'}:${name}`;

/**
 * The choices of the Factory filter: every one, the factories there are, then the deleted ones as far as the files read name them; the one
 * the address asks for always among them.
 * @param live The names of the factories there are.
 * @param files The files read.
 * @param search The page's search.
 */
export const factoryChoices = (live: readonly string[], files: readonly Pick<Product, 'spec'>[], search: FilesSearch) => {
  const asked = (name: string | undefined) => (name === undefined ? [] : [name]);
  const gone = new Set([...asked(search.from), ...files.flatMap(({ spec }) => asked(spec.factory))]);
  const choice = (deleted: boolean) => (name: string) => ({
    id: choiceId({ name, deleted }),
    label: factorySaid({ name, deleted }),
  });
  return [
    { id: ALL, label: 'All' },
    ...[...new Set([...live, ...asked(search.namespace)])].map(choice(false)),
    ...[...gone].sort().map(choice(true)),
  ];
};

/**
 * The choice of the Factory filter the page's search stands on.
 * @param search The page's search.
 */
export const factoryChosen = ({ namespace, from }: FilesSearch) => {
  if (from !== undefined) return choiceId({ name: from, deleted: true });
  return namespace === undefined ? ALL : choiceId({ name: namespace, deleted: false });
};

/**
 * The part of the page's search a choice of the Factory filter writes.
 * @param id The id of the choice, as `factoryChoices` gives it.
 */
export const factoryPicked = (id: string) => {
  const name = id.slice(id.indexOf(':') + 1);
  return { namespace: id.startsWith('factory:') ? name : undefined, from: id.startsWith('from:') ? name : undefined };
};

/**
 * A file of the list as the viewer draws a step's: served from its own address where its bytes are there, else which way they are gone.
 * @param product The file, as the list has it.
 */
export const fileFactsOf = (product: Product) => {
  const { path, kind } = product.spec;
  const { state, size } = product.status;
  const said = { path, relativePath: path, name: path, kind };
  return (state === 'kept'
    ? { ...said, state, url: productFileUrl(product), size: size ?? undefined }
    : { ...said, state, size }) satisfies FileFacts as FileFacts;
};

/**
 * What files come to in words: how many, the size of those kept, and how many are gone, where some are.
 * @param totals How many files there are, the bytes of those kept, and how many were removed or lost.
 */
export const totalsSaid = ({ count, size, gone }: { readonly count: number; readonly size: number; readonly gone: number }) =>
  [`${count} ${count === 1 ? 'file' : 'files'}`, bytesWords(size), ...(gone > 0 ? [`${gone} gone`] : [])].join(' · ');

/**
 * What every file a list matches comes to, as `totalsSaid` takes it.
 * @param totals The list's totals, by state.
 */
export const totalsOf = ({ kept, removed, lost }: ProductTotals) => {
  const gone = removed.files + lost.files;
  return { count: kept.files + gone, size: kept.bytes, gone };
};
