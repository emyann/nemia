/**
 * The runners of the group's commands (`objects`' `FACTORY_WORDS`), by name: each takes its words parsed against its spec, asks the api
 * through `asked`, prints what it answers, and answers its exit code. The table is total over the group's names, so one left out does not
 * compile: the listing (`listing.ts`), a factory's own writes (`writes.ts`), what it says in words (`words.ts`), the reads
 * printed as the api answers them (`reads.ts`), what a template
 * makes of it (`templated.ts`), its move to another store (`move.ts`) and a person's own session in its home (`home.ts`).
 */
import type { FactoryCommand } from 'objects';
import type { Runner } from '../runner.ts';
import { factoryHome } from './home.ts';
import { factoryListed } from './listing.ts';
import { factoryMove } from './move.ts';
import { factoryCommands, factoryServerSignIn } from './reads.ts';
import { factoryAdopt, factoryApply, factoryDiff, factoryResolve, factoryUpgrade } from './templated.ts';
import { factoryInstruct, factoryInstruction, factoryRules } from './words.ts';
import { factoryAdd, factoryTrust } from './writes.ts';

/** Each of the group's commands' runner. */
export const FACTORY_RUNNERS: Readonly<Record<FactoryCommand, Runner>> = {
  factory: () => factoryListed('factory'),
  'factory ls': () => factoryListed('factory ls'),
  'factory add': factoryAdd,
  'factory apply': factoryApply,
  'factory adopt': factoryAdopt,
  'factory diff': factoryDiff,
  'factory upgrade': factoryUpgrade,
  'factory resolve': factoryResolve,
  'factory server sign-in': factoryServerSignIn,
  'factory rules': factoryRules,
  'factory commands': factoryCommands,
  'factory instruction': factoryInstruction,
  'factory instruct': factoryInstruct,
  'factory trust': factoryTrust,
  'factory move': factoryMove,
  'factory home': factoryHome,
};
