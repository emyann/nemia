/**
 * The two sources of the Library's Add — a URL and a catalog's skill — and the facts a look at the source shows before Add: where it is
 * from, the commit it will be pinned to, its license and the catalog's trust label. Each part is drawn from its props; `AddLibrarySkill`
 * reads and writes.
 */
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import type { CatalogTrust, SkillInstallPlan } from 'objects';
import type { CatalogChoice } from '../../../contracts/library-skill.contract';
import { CopyId, CutSelect, CutTextField, RadioTile, RadioTileGroup, Reading, ReadingLines, TextLink } from '@/components/look';
import { Refusal } from '@/components/gate/Ask';
import { Body, Button, Label, Segment, SegmentedButton } from '@/components/ui/ds';
import type { InstallSource } from '@/lib/api/skills';
import { definitionLink } from '@/lib/factoryAddress';
import { catalogSkillOfferOf } from '@/lib/skills';
import { TrustTag } from './TrustTag';

/** A catalog the box offers, with the items it holds as the box reads them. */
export type CatalogOption = {
  name: string;
  trust: CatalogTrust;
  /** The repository the catalog was read from, which an install of its skill fetches. */
  url: string;
  items: readonly (CatalogChoice & { description: string | null })[];
};

/** Where a look at the source stands: not asked, out, refused in the api's words, or read. */
export type PlanState =
  | { kind: 'idle' }
  | { kind: 'reading' }
  | { kind: 'refused'; error: Error }
  | { kind: 'read'; plan: SkillInstallPlan };

/** The catalog's skills your library has already, each linked to its page; nothing where it has none. */
function Held({ names }: { names: readonly string[] }) {
  if (names.length === 0) return null;
  return (
    <Body size="small" component="p" data-skill-source-held className="m-0 text-on-surface-variant [overflow-wrap:anywhere]">
      In your library:{' '}
      {names.map((name, at) => (
        <Fragment key={name}>
          {at > 0 && ', '}
          <TextLink {...definitionLink('skill', 'user', name, {})}>{name}</TextLink>
        </Fragment>
      ))}
    </Body>
  );
}

/**
 * The catalogs, and the skills of the one chosen that your library does not hold, one to choose; those it holds are
 * linked under them. A catalog with none to add says why, and a marketplace's plugins are installed on its page.
 * @param props.catalogs The catalogs held.
 * @param props.library The names of the skills your library holds.
 * @param props.catalog The chosen catalog's name, or null.
 * @param props.item The chosen skill's name, or null.
 * @param props.onCatalog Called with the catalog chosen.
 * @param props.onItem Called with the skill chosen.
 */
export function CatalogSource({
  catalogs,
  library,
  catalog,
  item,
  onCatalog,
  onItem,
}: {
  catalogs: readonly CatalogOption[];
  library: readonly string[];
  catalog: string | null;
  item: string | null;
  onCatalog: (name: string) => void;
  onItem: (name: string) => void;
}) {
  if (catalogs.length === 0)
    return (
      <Body size="medium" colorRole="on-surface-variant" data-skill-source-no-catalogs>
        No catalogs. Add one in <TextLink to="/catalogs">Catalogs</TextLink>.
      </Body>
    );
  const chosen = catalogs.find((one) => one.name === catalog);
  const offered = (chosen?.items ?? []).filter((one) => catalogSkillOfferOf(one, library).kind === 'add');
  const held = (chosen?.items ?? []).filter((one) => ['installed', 'held'].includes(catalogSkillOfferOf(one, library).kind));
  const plugins = (chosen?.items ?? []).some((one) => one.kind === 'plugin');
  return (
    <div className="flex min-w-0 flex-col gap-3" data-skill-source-catalog>
      <CutSelect
        label="Catalog"
        choices={catalogs.map((one) => ({ id: one.name, label: one.name }))}
        value={catalog ?? ''}
        onChange={onCatalog}
      />
      {chosen !== undefined && (
        <div className="flex min-w-0 flex-col gap-2">
          {offered.length > 0 ? (
            <>
              <Label size="large" component="span" id="skill-source-item">
                Skill
              </Label>
              <RadioTileGroup aria-labelledby="skill-source-item" value={item ?? ''} onChange={onItem} layout="column">
                {offered.map((one) => (
                  <RadioTile
                    key={one.name}
                    value={one.name}
                    title={one.name}
                    description={one.description ?? ''}
                    data-skill-source-item={one.name}
                  />
                ))}
              </RadioTileGroup>
            </>
          ) : (
            <Body size="medium" colorRole="on-surface-variant" data-skill-source-catalog-none>
              {plugins ? 'Plugins only. Install one on ' : 'Nothing to add. See '}
              <TextLink to="/catalogs/$catalog" params={{ catalog: chosen.name }}>
                its page
              </TextLink>
              .
            </Body>
          )}
          <Held names={held.map((one) => one.name)} />
        </div>
      )}
    </div>
  );
}

/** A field whose text takes the field's whole width, so a link is read whole where the room holds it. */
const WHOLE = '[&_input]:w-full';

/**
 * A URL, or the path of a git repository, and the skill's name where it holds several, with the press that looks it up.
 * @param props.source The text of the source.
 * @param props.skill The skill's name, or ''.
 * @param props.onSource Called with the source's text.
 * @param props.onSkill Called with the skill's name.
 * @param props.onLook Called where the person asks to look the source up.
 * @param props.pending Whether the look is out.
 */
export function UrlSource({
  source,
  skill,
  onSource,
  onSkill,
  onLook,
  pending,
}: {
  source: string;
  skill: string;
  onSource: (text: string) => void;
  onSkill: (name: string) => void;
  onLook: () => void;
  pending: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3" data-skill-source-url>
      <CutTextField
        label="Source"
        description="A skills.sh link, owner/repo, a git URL or a local path."
        value={source}
        onChange={onSource}
        className={WHOLE}
        data-skill-source-text
      />
      <CutTextField label="Skill (optional)" value={skill} onChange={onSkill} data-skill-source-name />
      <div>
        <Button variant="outlined" data-skill-source-look isDisabled={source.trim() === '' || pending} onPress={onLook}>
          {pending ? 'Looking up…' : 'Look it up'}
        </Button>
      </div>
    </div>
  );
}

/** One line of the facts: its name, and what it says. */
function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 @sm:flex-row @sm:gap-3">
      <dt className="w-20 shrink-0 text-on-surface-variant">
        <Label size="medium" component="span">
          {name}
        </Label>
      </dt>
      <dd className="m-0 min-w-0 break-words [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/**
 * What a look at the source found, shown before Add: the source, the commit it will be pinned to, its license and the catalog's trust
 * label, or the api's words where the look was refused.
 * @param props.state Where the look stands.
 * @param props.severalHint Whether a refusal also says where to name one skill: the look named none, so the source may hold several.
 */
export function PlanFacts({ state, severalHint = false }: { state: PlanState; severalHint?: boolean }) {
  if (state.kind === 'idle') return null;
  if (state.kind === 'reading')
    return (
      <Reading label="Looking up…">
        <ReadingLines widths={['w-40', 'w-2/3', 'w-48']} className="gap-2" />
      </Reading>
    );
  if (state.kind === 'refused')
    return (
      <div data-skill-source-refused>
        <Refusal error={state.error} not="Not found" />
        {severalHint && (
          <Body size="small" colorRole="on-surface-variant" className="mt-2" data-skill-source-several>
            Several skills? Name one in Skill.
          </Body>
        )}
      </div>
    );
  const { installed: found, name, description } = state.plan;
  const license = found.license.name ?? found.license.file;
  return (
    <div data-skill-source-plan={name} className="@container flex min-w-0 flex-col gap-2 border border-outline-variant p-3">
      <Body size="medium" component="div">
        <strong>{name}</strong>
        {description !== null && <span className="text-on-surface-variant"> · {description}</span>}
      </Body>
      <dl className="m-0 flex min-w-0 flex-col gap-2">
        <Fact name="Source">
          <span className="font-mono">{found.source}</span>
          <span className="text-on-surface-variant"> · {found.ref}</span>
        </Fact>
        <Fact name="Commit">
          <span data-skill-source-commit>
            <CopyId id={found.commit} of="commit" wrap />
          </span>
        </Fact>
        <Fact name="License">{license ?? 'No license found: check you may use it'}</Fact>
        <Fact name="Catalog">{found.catalog === undefined ? 'None' : <TrustTag trust={found.catalog.trust} />}</Fact>
      </dl>
    </div>
  );
}

/** Where the skill comes from: a URL (or a repository's name or path), or a catalog. */
export type From = 'url' | 'catalog';

/** The sources, as the switch names them. */
const SOURCES: readonly { from: From; label: string }[] = [
  { from: 'url', label: 'URL' },
  { from: 'catalog', label: 'Catalog' },
];

/**
 * The switch between the sources.
 * @param props.from The source shown.
 * @param props.onChange Called with the source chosen.
 */
export function SourceSwitch({ from, onChange }: { from: From; onChange: (from: From) => void }) {
  return (
    <SegmentedButton
      aria-label="Where the skill comes from"
      data-skill-source-from
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[from]}
      onSelectionChange={(keys) => onChange(SOURCES.find((one) => one.from === [...keys][0])?.from ?? 'url')}
      className="flex flex-wrap"
    >
      {SOURCES.map((one) => (
        <Segment key={one.from} id={one.from} data-skill-source-from-choice={one.from} className="flex-none">
          {one.label}
        </Segment>
      ))}
    </SegmentedButton>
  );
}

/**
 * What the person has chosen of a source, and the source to look up it names: a catalog's skill at once, a URL once it is looked up.
 * @param catalogs The catalogs held, whose repository a chosen skill is fetched from.
 * @param onSource Called with the source to look up, or null where none is asked.
 * @param link The source the URL is filled with at first, not looked up until the person asks.
 */
export function useSourceChoice(catalogs: readonly CatalogOption[], onSource: (source: InstallSource | null) => void, link: string) {
  const [from, setFrom] = useState<From>('url');
  const [catalog, setCatalog] = useState<string | null>(null);
  const [item, setItem] = useState<string | null>(null);
  const [url, setUrl] = useState(link);
  const [urlSkill, setUrlSkill] = useState('');
  const [looked, setLooked] = useState<InstallSource | null>(null);
  const url0 = catalogs.find((one) => one.name === catalog)?.url;
  const wanted: InstallSource | null =
    from === 'catalog' && url0 !== undefined && item !== null ? { source: url0, skill: item } : from === 'url' ? looked : null;
  const key = wanted === null ? '' : `${wanted.source}\n${wanted.skill ?? ''}`;
  useEffect(() => onSource(wanted), [key]); // oxlint-disable-line react-hooks/exhaustive-deps -- the key says when the source changed
  return {
    from,
    setFrom,
    catalog,
    item,
    setItem,
    pickCatalog: (name: string) => {
      setCatalog(name);
      setItem(null);
    },
    url,
    urlSkill,
    typeUrl: (text: string) => {
      setUrl(text);
      setLooked(null);
    },
    typeSkill: (name: string) => {
      setUrlSkill(name);
      setLooked(null);
    },
    look: () => setLooked({ source: url, skill: urlSkill }),
    wanted,
  };
}
