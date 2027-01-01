/**
 * The runners of the group's commands (`objects`' `DEFINITION_WORDS`), by name: each takes its words parsed against its spec, asks the api
 * through `asked`, prints what it answers, and answers its exit code. A command's runner joins here in the change that moves its words;
 * the table is total over the group's names, so one left out does not compile.
 */
import type { DefinitionCommand } from 'objects';
import type { Runner } from '../runner.ts';
import { agentsCard, agentsSources } from './agents.ts';
import { agentsCustom } from './custom.ts';
import { skillsAdd, skillsDrop, skillsUpdate, skillsUse } from './skills.ts';
import { catalogsAdd, catalogsTrust, catalogsUpdate } from './catalogs.ts';
import { pluginsAdd, pluginsUpdate } from './plugins.ts';
import { agentsRun } from './library.ts';
import { answered } from '../answer.ts';
import { policy, policyConfirm, policyPropose, policyRm } from './policy.ts';
import { policyReach } from './reach.ts';
import { viewsPreview } from './views.ts';

/** Each of the group's commands' runner. */
export const DEFINITION_RUNNERS: Readonly<Record<DefinitionCommand, Runner>> = {
  'agents card': agentsCard,
  'agents sources': agentsSources,
  'agents custom': agentsCustom,
  'agents run': agentsRun,
  'skills add': skillsAdd,
  'skills update': skillsUpdate,
  'skills use': skillsUse,
  'skills drop': skillsDrop,
  'catalogs add': catalogsAdd,
  'catalogs update': catalogsUpdate,
  'catalogs trust': catalogsTrust,
  'plugins add': pluginsAdd,
  'plugins update': pluginsUpdate,
  policy,
  'policy propose': policyPropose,
  'policy confirm': policyConfirm,
  'policy rm': policyRm,
  'policy reach': policyReach,
  'workflows keys': (args) => answered('workflows keys', args, (c) => c.workflows.keys()),
  'views catalog': (args) => answered('views catalog', args, (c) => c.views.catalog()),
  'views preview': viewsPreview,
};
