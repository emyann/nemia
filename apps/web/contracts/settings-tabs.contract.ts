/**
 * The tabs a factory's settings offer, and the one open (apps/web, src/lib/factorySettings.ts, `settingsTabs`), from what the factory
 * is and the tab its address asks (`?tab=`). The owner's canvas of 11 Dec ("Nemia Factory Settings"): the tabs are General, Template,
 * Automation and Rules, in that order; a factory made without a template has no Template tab; the default factory, which keeps no file,
 * shows General alone. A tab the address asks that the factory does not offer opens General, as no tab asked does.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A tab of a factory's settings, by the word its address keeps. */
export type SettingsTab = 'general' | 'template' | 'automation' | 'rules';

/** What decides the tabs: whether the factory is the default one, whether it is made from a template, and the tab the address asks. */
export type SettingsTabsRead = { isDefault: boolean; templated: boolean; asked: SettingsTab | undefined };

/** The tabs offered, in the order they are drawn, and the one open. */
export type SettingsTabsShown = { offered: readonly SettingsTab[]; open: SettingsTab };

/** Where each tab stands in the strip. */
const PLACE: Record<SettingsTab, number> = { general: 0, template: 1, automation: 2, rules: 3 };

/** Whether `tab` is among `offered`. */
const offers = (offered: readonly SettingsTab[], tab: SettingsTab) => offered.includes(tab);

const settingsTabsSpec = spec<(read: SettingsTabsRead) => SettingsTabsShown>({
  ensures: {
    generalAlwaysFirst: {
      description: 'Every factory offers General, first',
      condition: ({ output }) => output.offered.length >= 1 && output.offered.at(0) === 'general',
    },
    defaultShowsGeneralAlone: {
      description: 'The default factory offers General and nothing else',
      condition: ({ input: [read], output }) => (read.isDefault ? output.offered.length === 1 : true),
    },
    templateExactlyWithATemplate: {
      description: 'The Template tab is offered exactly where a factory a person made is made from a template',
      condition: ({ input: [read], output }) => offers(output.offered, 'template') === (!read.isDefault && read.templated),
    },
    automationAndRulesForAMadeFactory: {
      description: 'A factory a person made offers Automation and Rules, template or none',
      condition: ({ input: [read], output }) =>
        read.isDefault ? true : offers(output.offered, 'automation') && offers(output.offered, 'rules'),
    },
    inTheStripsOrder: {
      description: 'The tabs are offered once each, in the order General, Template, Automation, Rules',
      condition: ({ output }) => output.offered.every((tab, i) => i === 0 || PLACE[output.offered.at(i - 1) ?? 'general'] < PLACE[tab]),
    },
    theAskedTabOpensWhereOffered: {
      description: 'The tab the address asks opens where the factory offers it',
      condition: ({ input: [read], output }) =>
        read.asked !== undefined && offers(output.offered, read.asked) ? output.open === read.asked : true,
    },
    generalOpensOtherwise: {
      description: 'General opens where the address asks no tab, or one the factory does not offer',
      condition: ({ input: [read], output }) =>
        read.asked === undefined || !offers(output.offered, read.asked) ? output.open === 'general' : true,
    },
  },
});
export type SettingsTabs = Implementation<typeof settingsTabsSpec>;
