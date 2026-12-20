import { useSuspenseQuery } from '@tanstack/react-query';
import { Tag, Title } from '@/components/ui/ds';
import { TextLink } from '@/components/look';
import { ListFilter, NothingMatches } from '../filter/ListFilter';
import { HarnessImport } from './HarnessImport';
import { LIBRARY_KINDS, libraryQuery, type LibraryItem, type LibraryKind } from '@/lib/api/storeLibrary';
import { definitionLink, workflowLink } from '@/lib/factoryAddress';
import { matches, useFilterText } from '@/lib/listFilter';

/** Each kind's heading on the Library page. */
const HEADINGS: Record<LibraryKind, string> = { Skill: 'Skills', Agent: 'Agents', McpServer: 'MCP servers', Workflow: 'Workflows' };

/** The page of a factory where an item of each kind is added or attached. */
const FACTORY_PAGES = {
  Skill: '/factories/$factory/skills',
  Agent: '/factories/$factory/agents',
  McpServer: '/factories/$factory/mcp',
  Workflow: '/factories/$factory/workflows',
} as const satisfies Record<LibraryKind, string>;

/** The two groups of the page: the person's own library, and what Nemia comes with. */
const GROUPS = [
  { group: 'user', heading: 'Your library', none: 'Nothing in your library yet.' },
  { group: 'builtin', heading: 'Built in', none: 'Nothing built in.' },
] as const;

/**
 * The Library's Blocks: the store's library, in no factory, in two groups: your library, then what Nemia comes with (Built in), under
 * the links to the Workflows page and the Agents and skills page, each a kind's own. Each group draws each kind's items, each with what
 * it says it is for, the factories that use it and a link to its page (an MCP server has none, and is found by its name on this page);
 * a copy of a builtin that has changed since it was made, and a builtin your own copy replaces, are
 * said so. A group that holds nothing is one line. The agents a harness keeps for its user are offered to import. A factory adds an
 * item on its own page for that kind. The items are filtered by the address's `query` (`?q=`) as a person types, each keystroke
 * handed to `onQuery`: while it holds a text, a kind a group keeps nothing of is not drawn, and where the page keeps nothing at all
 * it says nothing matches.
 */
export function LibraryPage({ query, onQuery }: { query: string; onQuery: (query: string) => void }) {
  const { data } = useSuspenseQuery(libraryQuery());
  const [text, setText] = useFilterText(query, onQuery);
  const filtering = text.trim() !== '';
  const kept = (group: 'user' | 'builtin') => data[group].filter((one) => matches(text, one.name, one.description));
  const nothing = filtering && kept('user').length === 0 && kept('builtin').length === 0;
  return (
    <article className="flex flex-col gap-8" data-library-page>
      <div className="flex flex-col gap-3">
        <ListFilter label="Filter" text={text} onText={setText} />
        <p className="text-body-medium text-on-surface-variant" data-library-pages>
          Every workflow on one page: <TextLink to="/workflows">Workflows</TextLink>. Every agent and skill:{' '}
          <TextLink to="/agents">Agents and skills</TextLink>.
        </p>
      </div>
      {nothing && <NothingMatches text={text} onClear={() => setText('')} />}
      {!nothing &&
        GROUPS.map(({ group, heading, none }) => (
          <LibraryGroup key={group} group={group} heading={heading} none={none} items={kept(group)} filtering={filtering} />
        ))}
      <HarnessImport items={data.user} />
    </article>
  );
}

/** One group of the library: its kinds, each with its items, or one line where it holds nothing (and nothing is drawn while filtering). */
function LibraryGroup({
  group,
  heading,
  none,
  items,
  filtering,
}: {
  group: 'user' | 'builtin';
  heading: string;
  none: string;
  items: readonly LibraryItem[];
  filtering: boolean;
}) {
  if (filtering && items.length === 0) return null;
  return (
    <section aria-label={heading} data-library-group={group} className="flex flex-col gap-6">
      <Title size="large" component="h2" className="border-b border-outline-variant pb-1">
        {heading}
      </Title>
      {items.length === 0 ? (
        <p className="text-body-medium text-on-surface-variant">{none}</p>
      ) : (
        LIBRARY_KINDS.filter((kind) => items.some((one) => one.kind === kind)).map((kind) => (
          <LibrarySection key={kind} kind={kind} group={group} items={items.filter((one) => one.kind === kind)} />
        ))
      )}
    </section>
  );
}

/** The address of an item's page, none for an MCP server, which has none. */
function pageOf(item: LibraryItem) {
  switch (item.kind) {
    case 'Workflow':
      return workflowLink({}, item.origin, item.name);
    case 'Agent':
      return definitionLink('agent', item.origin, item.name, {});
    case 'Skill':
      return definitionLink('skill', item.origin, item.name, {});
    case 'McpServer':
      return null;
  }
}

/** One kind of a group: its items under the kind's heading. */
function LibrarySection({ kind, group, items }: { kind: LibraryKind; group: string; items: readonly LibraryItem[] }) {
  return (
    <section
      aria-label={`${HEADINGS[kind]}, ${group === 'user' ? 'your library' : 'built in'}`}
      data-library-kind={kind}
      className="flex flex-col gap-2"
    >
      <h3 className="text-title-medium">{HEADINGS[kind]}</h3>
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <LibraryRow key={item.name} item={item} />
        ))}
      </ul>
    </section>
  );
}

/** One item: its name (linked to its page), what is said of it, the factories that use it, and what it says it is for. */
function LibraryRow({ item }: { item: LibraryItem }) {
  const page = pageOf(item);
  return (
    <li
      id={item.kind === 'McpServer' ? `McpServer.${item.name}` : undefined}
      data-library-item={`${item.kind}.${item.name}`}
      className="flex min-w-0 flex-col gap-1"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-body-medium">
        {page === null ? (
          <span className="font-mono break-all">{item.name}</span>
        ) : (
          <TextLink {...page} className="font-mono break-all">
            {item.name}
          </TextLink>
        )}
        {item.builtinChanged && <Tag data-builtin-changed>the builtin changed since this copy</Tag>}
        {item.shadowed && <Tag data-library-shadowed>Your copy is used</Tag>}
        <span className="text-body-small text-on-surface-variant">{item.factories.length === 0 ? 'used by no factory' : 'used by'}</span>
        {item.factories.map((factory) => (
          <TextLink key={factory} to={FACTORY_PAGES[item.kind]} params={{ factory }} className="font-mono text-body-small">
            {factory}
          </TextLink>
        ))}
      </div>
      {item.description && (
        <p data-library-description className="text-body-small text-on-surface-variant">
          {item.description}
        </p>
      )}
    </li>
  );
}
