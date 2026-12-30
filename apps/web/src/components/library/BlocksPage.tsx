import { useState } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import type { CatalogItem, CatalogTrust } from 'objects';
import { CutFrame, CutPress, TextLink, ListFilter, NothingMatches, TrustTag } from '@/components/look';
import { Glyph, type GlyphName } from 'ui/parts';
import { Body, Button, Chip, ChipGroup, Tag } from 'ui/ds';
import { catalogsQuery } from '@/lib/api/catalogs';
import { libraryQuery, type LibraryItem, type LibraryKind } from '@/lib/api/storeLibrary';
import { BLOCK_KINDS, type BlockKind } from '@/lib/blocks';
import { definitionLink, workflowLink } from '@/lib/factoryAddress';
import { matches, useFilterText } from '@/lib/listFilter';
import { store } from '@/lib/stored';
import { AddLibrarySkill } from './AddLibrarySkill';
import { CatalogAddSheet } from './CatalogAddSheet';
import { HarnessImport } from './HarnessImport';
import { keptLayout, LayoutChoice, type Layout } from './LayoutChoice';

/** What each kind is called, and the glyph that draws it. */
const KIND_WORDS: Record<BlockKind, { one: string; many: string; glyph: GlyphName }> = {
  workflow: { one: 'Workflow', many: 'Workflows', glyph: 'workflows' },
  agent: { one: 'Agent', many: 'Agents', glyph: 'agents' },
  skill: { one: 'Skill', many: 'Skills', glyph: 'skills' },
  mcp: { one: 'MCP server', many: 'MCP servers', glyph: 'mcp' },
  place: { one: 'Place', many: 'Places', glyph: 'folder' },
};

/** The kind of block each kind of the store's library is. */
const LIBRARY_BLOCK: Record<LibraryKind, BlockKind> = {
  Workflow: 'workflow',
  Agent: 'agent',
  Skill: 'skill',
  McpServer: 'mcp',
  Place: 'place',
};

/** The key the browser keeps the layout under: Grid until a person picks List. */
const LAYOUT_KEY = 'nemia.blocks.layout';

/** Where a block is from: the person's library, what Nemia comes with, or a catalog of packages, as `@<name>`. */
type Source = 'library' | 'builtin' | `@${string}`;

/** One block of the tab: a block of the store's library, or one of a catalog's, known by its name and its source. */
type Block = {
  id: string;
  kind: BlockKind;
  name: string;
  source: Source;
  trust: CatalogTrust | null;
  description: string | null;
  factories: readonly string[] | undefined;
  library: LibraryItem | null;
  addable: { catalog: string; kind: 'workflow' | 'agent' | 'skill' } | null;
};

/** The block of an item of the store's library. */
const ofLibrary = (item: LibraryItem) =>
  ({
    id: `${item.kind}.${item.name}.${item.origin}`,
    kind: LIBRARY_BLOCK[item.kind],
    name: item.name,
    source: item.origin === 'user' ? 'library' : 'builtin',
    trust: null,
    description: item.description,
    factories: item.factories,
    library: item,
    addable: null,
  }) satisfies Block;

/** The kinds of a catalog's items a factory takes as blocks. */
const CATALOG_BLOCKS = { workflow: 'workflow', agent: 'agent', skill: 'skill' } as const;

/** The block of an item of the catalog `catalog`, none for one that is not a block. */
const ofCatalog = (catalog: string, trust: CatalogTrust, item: CatalogItem) => {
  const kind = item.kind === 'workflow' || item.kind === 'agent' || item.kind === 'skill' ? CATALOG_BLOCKS[item.kind] : null;
  if (kind === null) return [] satisfies Block[];
  return [
    {
      id: `${item.kind}/${item.name}@${catalog}`,
      kind,
      name: item.name,
      source: `@${catalog}`,
      trust,
      description: item.description,
      factories: item.factories,
      library: null,
      addable: { catalog, kind },
    } satisfies Block,
  ];
};

/** The address of a library block's page, none for an MCP server, a place and a catalog's block, which have none. */
function pageOf(block: Block) {
  if (block.library === null) return null;
  const { kind, origin, name } = block.library;
  switch (kind) {
    case 'Workflow':
      return workflowLink({}, origin, name);
    case 'Agent':
      return definitionLink('agent', origin, name, {});
    case 'Skill':
      return definitionLink('skill', origin, name, {});
    case 'McpServer':
    case 'Place':
      return null;
  }
}

/** What marks a card: a library card by its kind and name, a catalog's by its address, each with its source. */
const marks = (block: Block) =>
  block.library === null
    ? { 'data-block': block.id, 'data-block-source': block.source.slice(1) }
    : {
        'data-library-item': `${block.library.kind}.${block.name}`,
        'data-block-source': block.library.origin,
        id: block.library.kind === 'McpServer' ? `McpServer.${block.name}` : undefined,
      };

/** The name of a block, a link to its page where it has one, and the kind it is. */
function Name({ block }: { block: Block }) {
  const page = pageOf(block);
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <Body size="large" component="span" className="font-mono break-all">
        {page === null ? block.name : <TextLink {...page}>{block.name}</TextLink>}
      </Body>
      <Body size="small" component="span" className="text-on-surface-variant">
        {KIND_WORDS[block.kind].one}
      </Body>
    </div>
  );
}

/** Where a block is from, as a tag: the library, Nemia's, or the catalog it is in, with its trust label, a link to the catalog. */
function SourceTag({ block }: { block: Block }) {
  if (block.source === 'library') return <Tag variant="outlined">Your library</Tag>;
  if (block.source === 'builtin') return <Tag variant="outlined">Built in</Tag>;
  const catalog = block.source.slice(1);
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5">
      <Tag variant="outlined" data-block-catalog={catalog}>
        <TextLink to="/catalogs/$catalog" params={{ catalog }} className="font-mono break-all">
          {catalog}
        </TextLink>
      </Tag>
      {block.trust !== null && <TrustTag trust={block.trust} />}
    </span>
  );
}

/** The page of a factory where a block of the library is added or attached, by its kind; for a place, where its repositories are. */
const FACTORY_PAGES = {
  Skill: '/factories/$factory/skills',
  Agent: '/factories/$factory/agents',
  McpServer: '/factories/$factory/mcp',
  Workflow: '/factories/$factory/workflows',
  Place: '/factories/$factory/settings',
} as const satisfies Record<LibraryKind, string>;

/** How many factories use a block, the names of them in its title, and for a block of the library each a link to its page of that kind. */
function UsedBy({ block }: { block: Block }) {
  const names = block.factories ?? [];
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <Body
        size="medium"
        component="span"
        className="inline-flex items-center gap-1.5"
        title={names.join(', ')}
        data-used-by={names.length}
      >
        <Glyph name="factory" size={18} className="text-on-surface-variant" />
        Used by {names.length}
      </Body>
      {block.library !== null &&
        names.map((factory) => (
          <Body key={factory} size="small" component="span" className="font-mono break-all">
            <TextLink to={FACTORY_PAGES[block.library?.kind ?? 'Skill']} params={{ factory }}>
              {factory}
            </TextLink>
          </Body>
        ))}
    </span>
  );
}

/** A block's one line, the whole text in its title. */
function Line({ text }: { text: string | null }) {
  if (text === null || text === '') return null;
  return (
    <Body size="medium" component="p" className="line-clamp-1" title={text}>
      {text}
    </Body>
  );
}

/** The tags a library block says besides its source: a builtin that has changed since a copy, and a builtin a copy replaces. */
function LibraryTags({ item }: { item: LibraryItem | null }) {
  if (item === null) return null;
  return (
    <>
      {item.builtinChanged && <Tag data-builtin-changed>the builtin changed since this copy</Tag>}
      {item.shadowed && <Tag data-library-shadowed>Your copy is used</Tag>}
    </>
  );
}

/** What a block can be asked: the press that adds a block of a catalog, none on another. */
function AddPress({ block, onAdd }: { block: Block; onAdd: (block: Block) => void }) {
  if (block.addable === null) return null;
  return (
    <Button variant="outlined" aria-label={`Add ${block.name} from ${block.addable.catalog}`} onPress={() => onAdd(block)}>
      Add
    </Button>
  );
}

/** One block as a card: its glyph, name and kind, its source, one line, how many factories use it and its Add. */
function BlockCard({ block, onAdd }: { block: Block; onAdd: (block: Block) => void }) {
  return (
    <CutFrame className="h-full">
      <article {...marks(block)} className="flex h-full min-w-0 flex-col gap-3 p-5">
        <div className="flex items-center gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center border border-outline-variant bg-background">
            <Glyph name={KIND_WORDS[block.kind].glyph} size={24} />
          </span>
          <Name block={block} />
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <SourceTag block={block} />
          <LibraryTags item={block.library} />
        </div>
        <Line text={block.description} />
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-outline-variant pt-3">
          <UsedBy block={block} />
          <AddPress block={block} onAdd={onAdd} />
        </div>
      </article>
    </CutFrame>
  );
}

/** One block as a row of the list: its name and kind, its source, its line, how many factories use it, and its Add. */
function BlockRow({ block, onAdd }: { block: Block; onAdd: (block: Block) => void }) {
  return (
    <div
      role="row"
      {...marks(block)}
      className="grid items-center gap-x-6 gap-y-2 border-t border-outline-variant py-4 @3xl/page:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,2fr)_minmax(0,0.8fr)_auto]"
    >
      <div role="cell" className="min-w-0">
        <Name block={block} />
      </div>
      <div role="cell" className="flex min-w-0 flex-wrap items-center gap-2">
        <SourceTag block={block} />
        <LibraryTags item={block.library} />
      </div>
      <div role="cell" className="min-w-0">
        <Line text={block.description} />
      </div>
      <span role="cell">
        <UsedBy block={block} />
      </span>
      <span role="cell">
        <AddPress block={block} onAdd={onAdd} />
      </span>
    </div>
  );
}

/** What the address keeps of the tab's view beside the text: the kind and the source chosen, absent for All. */
export type BlocksView = { kind?: BlockKind; source?: Source };

/** The filter chips of the tab: a kind, and a source, each a single choice with All first, its chips on more lines where they do not fit. */
function Filters({ view, sources, onView }: { view: BlocksView; sources: readonly Source[]; onView: (view: BlocksView) => void }) {
  return (
    <div className="flex min-w-0 flex-col gap-5 @3xl/page:gap-3">
      <ChipGroup
        aria-label="Kind"
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[view.kind ?? 'all']}
        onSelectionChange={(keys) => onView({ ...view, kind: BLOCK_KINDS.find((kind) => keys.has(kind)) })}
      >
        <Chip id="all" variant="filter">
          All
        </Chip>
        {BLOCK_KINDS.map((kind) => (
          <Chip key={kind} id={kind} variant="filter">
            {KIND_WORDS[kind].many}
          </Chip>
        ))}
      </ChipGroup>
      <ChipGroup
        aria-label="Source"
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[view.source ?? 'all']}
        onSelectionChange={(keys) => onView({ ...view, source: sources.find((source) => keys.has(source)) })}
      >
        <Chip id="all" variant="filter">
          All
        </Chip>
        {sources.map((source) => (
          <Chip key={source} id={source} variant="filter">
            {source === 'library' ? 'Your library' : source === 'builtin' ? 'Built in' : source.slice(1)}
          </Chip>
        ))}
      </ChipGroup>
    </div>
  );
}

/** The blocks the filters keep. */
const keep = (blocks: readonly Block[], text: string, view: BlocksView) =>
  blocks.filter(
    (block) =>
      (view.kind === undefined || block.kind === view.kind) &&
      (view.source === undefined || block.source === view.source) &&
      matches(text, block.name, block.description),
  );

/** The blocks of the store's library and of every catalog of packages, by kind then name then source. */
function useBlocks() {
  const library = useSuspenseQuery(libraryQuery()).data;
  const catalogs = useSuspenseQuery(catalogsQuery).data;
  const blocks = [
    ...[...library.user, ...library.builtin].map(ofLibrary),
    ...catalogs.flatMap((catalog) =>
      catalog.status.shape === 'packages'
        ? catalog.status.items.flatMap((item) => ofCatalog(catalog.metadata.name, catalog.spec.trust, item))
        : [],
    ),
  ];
  blocks.sort(
    (a, b) => BLOCK_KINDS.indexOf(a.kind) - BLOCK_KINDS.indexOf(b.kind) || a.name.localeCompare(b.name) || a.source.localeCompare(b.source),
  );
  const sources: Source[] = [
    'library',
    'builtin',
    ...catalogs.filter((catalog) => catalog.status.shape === 'packages').map((catalog) => `@${catalog.metadata.name}` as const),
  ];
  return { blocks, sources, library };
}

/**
 * The Library's Blocks: every workflow, agent, skill and MCP server of your library, of what Nemia comes with, its places among them, and
 * of each catalog of packages, as cards in a grid or rows in a list, as this browser last chose. A block is known by its source: two
 * workflows named `writer` from two catalogs are two cards, each with its source tag. Filtered by a word (`?q=`), by kind (`?kind=`) and
 * by source (`?source=`), each kept in the address. A catalog's block offers Add, which opens the sheet that files it to a factory; a
 * block of your library or built in links to its page, and says how many factories use it. *Add a skill* installs one into your library
 * from its source (`AddLibrarySkill`), its box kept in the address. The agents a harness keeps for its user are offered to import.
 * @param props.query The text filter the address keeps.
 * @param props.onQuery Writes the text filter to the address.
 * @param props.view The kind and the source the address keeps.
 * @param props.onView Writes the kind and the source to the address.
 * @param props.addSkill Whether the box that adds a skill to your library is open, as the address keeps it.
 * @param props.link The source that box is filled with at first; none for an empty one.
 * @param props.onAddSkill Writes to the address whether that box is open.
 */
export function BlocksPage({
  query,
  onQuery,
  view,
  onView,
  addSkill,
  link,
  onAddSkill,
}: {
  query: string;
  onQuery: (query: string) => void;
  view: BlocksView;
  onView: (view: BlocksView) => void;
  addSkill: boolean;
  link?: string;
  onAddSkill: (open: boolean) => void;
}) {
  const { blocks, sources, library } = useBlocks();
  const [text, setText] = useFilterText(query, onQuery);
  const [layout, setLayout] = useState<Layout>(() => keptLayout(LAYOUT_KEY));
  const [adding, setAdding] = useState<Block | null>(null);
  const kept = keep(blocks, text, view);
  const filtered = text.trim() !== '' || view.kind !== undefined || view.source !== undefined;
  return (
    <article className="flex flex-col gap-6" data-blocks-page data-layout={layout}>
      <div className="flex flex-wrap items-center gap-4">
        <ListFilter label="Filter" text={text} onText={setText} />
        <CutPress data-library-add-skill-open onPress={() => onAddSkill(true)}>
          Add a skill
        </CutPress>
        <span className="grow" />
        <LayoutChoice
          layout={layout}
          onLayout={(next) => {
            setLayout(next);
            store(LAYOUT_KEY, next);
          }}
        />
      </div>
      <AddLibrarySkill isOpen={addSkill} link={link} onClose={() => onAddSkill(false)} />
      <Filters view={view} sources={sources} onView={onView} />
      <Body size="medium" component="p" className="text-on-surface-variant" data-library-pages>
        Every workflow on one page: <TextLink to="/workflows">Workflows</TextLink>. Every agent and skill:{' '}
        <TextLink to="/agents">Agents and skills</TextLink>.
      </Body>
      {kept.length === 0 && filtered && (
        <NothingMatches
          text={text}
          onClear={() => {
            setText('');
            onView({});
          }}
        />
      )}
      {layout === 'grid' ? (
        <div className="grid gap-5 @3xl/page:grid-cols-2 @5xl/page:grid-cols-3">
          {kept.map((block) => (
            <BlockCard key={block.id} block={block} onAdd={setAdding} />
          ))}
        </div>
      ) : (
        <div role="table" aria-label="Blocks" className="flex flex-col">
          {kept.map((block) => (
            <BlockRow key={block.id} block={block} onAdd={setAdding} />
          ))}
        </div>
      )}
      {adding?.addable != null && (
        <CatalogAddSheet
          shape="packages"
          catalog={adding.addable.catalog}
          item={{ kind: adding.addable.kind, name: adding.name }}
          onClose={() => setAdding(null)}
        />
      )}
      <HarnessImport items={library.user} />
    </article>
  );
}
