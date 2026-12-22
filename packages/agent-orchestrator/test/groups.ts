/**
 * Which folders of the package are packaging, and which may reach it. Packaging is the code that brings a package (a template, an
 * add-on, a skill catalog or plugin, an agent source) into a factory and keeps it up to date. The run engine is every file of `src` and
 * `bin` under neither list: a folder added tomorrow is held by the rule the day it is written, with nothing to list.
 * Each entry is a path from the package's root: a prefix ending in `/` is a folder, any other a file or the files that start with it.
 * Where two entries match, the longer wins.
 */
export const PACKAGING: readonly string[] = [
  'src/template/',
  'src/adopt/',
  'src/archive/',
  'src/sources/',
  'src/factory/applied/',
  'src/factory/upgrade/',
  'src/skills/catalog',
  'src/skills/install',
  'src/skills/plugin',
];

/** The folders and files that are no engine and may import packaging by value, each with why. */
export const REACHES_PACKAGING: Readonly<Record<string, string>> = {
  'src/command/': "the CLI's verb table names every verb, packaging's included",
  'src/apply/': "apply writes a factory's tree and resolves an upgrade",
  'src/controller/': "the factory controller reconciles a factory's applied template",
  'src/definition-index/': 'the index lists the builtin templates beside the definitions',
  'src/factory/': 'what a factory is reads its template source and applied tree; its packaging parts match first, by the longer prefix',
  'src/library/': "the library lists a catalog's servers",
  'src/propose/': "a proposal reads a factory's resolutions and a template's map",
  'src/model/': "draws every context's model, the template's included",
  'src/runner.ts': "the package's entry re-exports packaging's verbs for the api",
};
