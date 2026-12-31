/**
 * The runners of the group's commands (`objects`' `FACTORY_WORDS`), by name: each takes its words parsed against its spec, asks the api
 * through `asked`, prints what it answers, and answers its exit code. The table is total over the group's names, so one left out does not
 * compile: a factory's own writes (`writes.ts`), what it says in words (`words.ts`), the reads
 * printed as the api answers them (`reads.ts`), its Secrets (`secrets.ts`), the search of its definitions (`search.ts`), what a template
 * makes of it (`templated.ts`), its move to another store (`move.ts`) and a person's own session in its home (`home.ts`).
 */
import type { FactoryCommand } from 'objects';
import type { Runner } from '../runner.ts';
import { factoryHome } from './home.ts';
import { factoryMove } from './move.ts';
import { factoryCommands, factoryPermissions, factoryServerSignIn, factorySettings } from './reads.ts';
import { factorySearch } from './search.ts';
import { factorySecretSet, factorySecretUnset } from './secrets.ts';
import { factoryAdopt, factoryResolve, factoryUpgrade } from './templated.ts';
import { factoryWords } from './words.ts';
import { factoryAdd, factoryTrust } from './writes.ts';

/** Each of the group's commands' runner. */
export const FACTORY_RUNNERS: Readonly<Record<FactoryCommand, Runner>> = {
  'factory add': factoryAdd,
  'factory adopt': factoryAdopt,
  'factory upgrade': factoryUpgrade,
  'factory resolve': factoryResolve,
  'factory server sign-in': factoryServerSignIn,
  'factory secret set': factorySecretSet,
  'factory secret unset': factorySecretUnset,
  'factory commands': factoryCommands,
  'factory permissions': factoryPermissions,
  'factory settings': factorySettings,
  'factory search': factorySearch,
  'factory words': factoryWords,
  'factory trust': factoryTrust,
  'factory move': factoryMove,
  'factory home': factoryHome,
};
