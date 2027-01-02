/**
 * What the factory group's runners share: the words a parsed argument holds (`textOf`), a repository as it is sent (`repoSent`: a git
 * URL as typed, a folder through `pathSent`), the settings a template asks (`askedLines`), the trust asked for a factory's places
 * (`trustedLines`) as a person reads them. Ported word for word from the orchestrator's printer
 * (`trust/trust.ts`), as the old path printed them. Pure but for `pathSent`.
 */
import type { Args, FactoryPlaceTrust, SettingAsked } from 'objects';
import { pathSent, textArg } from '../requests.ts';

/**
 * The text `args` holds under `key`, or `''` where none was given: a required positional, which the parse refuses left out.
 * @param args The words parsed against the command's words.
 * @param key The name of the positional or flag to read.
 */
export const textOf = (args: Args, key: string) => textArg(args, key) ?? '';

/** A git URL, `scheme://…` or `user@host:…`, which the daemon clones: sent as typed, never resolved as a path. */
const GIT_URL = /^(?:[a-z][a-z0-9+.-]*:\/\/|[^/\s@]+@[^/\s:]+:)/i;

/**
 * A repository a command line names, as it is sent: a git URL as typed, a folder through `pathSent`.
 * @param typed The repository as typed: a git URL or a folder.
 * @param env The environment whose chosen context says how a folder is sent; this process's by default.
 */
export const repoSent = (typed: string, env: NodeJS.ProcessEnv = process.env) => (GIT_URL.test(typed) ? typed : pathSent(typed, env));

/**
 * A volume as it is sent: its folder or git URL as `repoSent` sends it and its mark as typed; one with no mark the api reads (`:ro`,
 * `:rw`) sent as typed, for the api to refuse in its words.
 * @param spelled The volume as typed: a folder or a git URL, then `:ro` or `:rw`.
 * @param env The environment whose chosen context says how a folder is sent; this process's by default.
 */
export function volumeSent(spelled: string, env: NodeJS.ProcessEnv = process.env) {
  const at = spelled.lastIndexOf(':');
  const mark = at < 0 ? '' : spelled.slice(at + 1);
  const given = at < 0 ? '' : spelled.slice(0, at);
  return (mark === 'ro' || mark === 'rw') && given.trim() !== '' ? `${repoSent(given, env)}:${mark}` : spelled;
}

/**
 * What a factory works on, as its first line says it: its writable volumes' paths, or that it works on none yet.
 * @param volumes The factory's volumes, as the api answers them.
 */
export const worksOnLine = (volumes: readonly { readonly path: string; readonly readOnly: boolean }[]) =>
  volumes
    .filter((v) => !v.readOnly)
    .map((v) => v.path)
    .join(', ') || 'works on no repository yet';

/**
 * The line `nemia factory add` prints of the add-ons the factory started with, none where it started with none.
 * @param addOns The add-ons the template's listing attached, as the api answers the factory's template.
 */
export const startedLines = (addOns: readonly { readonly name: string; readonly version: string }[] | undefined) =>
  addOns === undefined || addOns.length === 0 ? [] : [`with the add-ons ${addOns.map((one) => `${one.name} ${one.version}`).join(', ')}`];

/**
 * The lines `nemia factory add` prints of the settings its template asks that list their values: each setting with the value taken, a
 * line for each value with what it means, and how another is taken. None where the template asks none.
 * @param asked The settings asked, as the api answers them; undefined where there is none.
 * @param another The words typed before `--set` to take another value: what it does, then the command where it is one of its own.
 */
export const askedLines = (asked: readonly SettingAsked[] | undefined, another: string) =>
  (asked ?? []).flatMap(({ name, value, oneOf }) => {
    const width = Math.max(...oneOf.map((one) => one.const.length));
    return [
      `${name}: ${value}`,
      ...oneOf.map((one) => `  ${one.const.padEnd(width)}  ${one.description}`),
      `  ${another} --set ${name}=<value>`,
    ];
  });

/** The command that asks the trust of a factory's places again. */
const trustCommandOf = (factory: string) => `nemia factory trust ${factory}`;

/** `folder` said after `place` where the trust is kept under another folder than the place itself. */
const keptUnder = (place: string, folder: string) => (folder === place ? place : `${place} (kept under ${folder})`);

/**
 * The lines `nemia factory add` and `trust` print of the trust asked for `factory`'s places: for each one written, the place,
 * the harness, what it grants and how to take it back; for each one not given, why and what repairs it. None for a place already
 * trusted, nor for a harness that keeps no trust.
 * @param factory The factory's name, said in the command that asks the trust again.
 * @param asked The trust asked for each of the factory's places, as the api answers it.
 */
export const trustedLines = (factory: string, asked: readonly FactoryPlaceTrust[]) =>
  asked.flatMap((one) => {
    if ('unasked' in one) return [`not trusted: ${one.place} was not asked of — ${one.unasked}. Ask again: ${trustCommandOf(factory)}`];
    if (one.wrote)
      return [
        `trusted for ${one.harness}: ${keptUnder(one.place, one.folder)}`,
        `  it grants ${one.grants}`,
        `  take it back: ${one.back}`,
      ];
    return one.refused === null ? [] : [`not trusted for ${one.harness}: ${keptUnder(one.place, one.folder)} — ${one.refused}`];
  });
