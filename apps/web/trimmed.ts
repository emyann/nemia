/**
 * What the board's build leaves out because no page of it reads it, so its first load does not carry it: the words a served field's schema
 * says of itself (`undescribed`), and React Aria's own strings in every language but English (`englishOnly`, in a build alone).
 */
import type { PluginObj, types } from '@babel/core';
import type { Plugin } from 'vite';

/** The source of `objects`, whose schemas the board decodes every answer with. */
export const OBJECTS_SOURCE = /\/packages\/objects\/src\/[^?]*\.ts(?:$|\?)/;

/** The methods of a schema that take annotations as one object. */
const ANNOTATES = new Set(['annotate', 'annotateKey', 'annotateEncoded']);

/** The name `key` is written with, where it is written as a name or a string. */
const nameOf = (key: types.Node) => (key.type === 'Identifier' ? key.name : key.type === 'StringLiteral' ? key.value : undefined);

/**
 * A Babel plugin that drops `description` from the object a schema is annotated with (`Schema.String.annotate({ description: '…' })`),
 * which the OpenAPI document, the reference page and the MCP port read and a decode never does. What an endpoint says of itself
 * (`OpenApi.Description`) stays: the board works a command's request out of the endpoints (`actRequest`), which refuses one that says
 * nothing.
 */
export const undescribed = () =>
  ({
    name: 'undescribed',
    visitor: {
      CallExpression({ node }) {
        const { callee } = node;
        if (callee.type !== 'MemberExpression' || !ANNOTATES.has(nameOf(callee.property) ?? '')) return;
        for (const given of node.arguments)
          if (given.type === 'ObjectExpression')
            given.properties = given.properties.filter((one) => one.type !== 'ObjectProperty' || nameOf(one.key) !== 'description');
      },
    },
  }) satisfies PluginObj;

/** A file of React Aria's strings in one language, by its locale: `react-aria/dist/private/intl/menu/fr-FR.mjs`. */
const LOCALE_FILE = /\/node_modules\/react-(?:aria|aria-components|stately)\/dist\/.*\/intl\/(?:[^/]+\/)?([a-z]{2}-[A-Z]{2})\.mjs$/;

/**
 * The Vite plugin that leaves out React Aria's strings in every language but English, the one the board is written in (`lang="en"`,
 * `index.html`): a language left out exports nothing, which React Aria's dictionary filters out and answers in English
 * (`LocalizedStringDictionary`), as its own `optimize-locales-plugin` has it. Dates and numbers keep the browser's locale.
 */
export function englishOnly() {
  return {
    name: 'nemia:english-only',
    apply: 'build',
    load(this: void, id: string) {
      const locale = LOCALE_FILE.exec(id)?.[1];
      return locale === undefined || locale.startsWith('en-') ? undefined : 'export default undefined;';
    },
  } satisfies Plugin;
}
