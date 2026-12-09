/**
 * The two sources of the Add box beside your library — a catalog's skill, and a URL — and the facts a look at the source shows before
 * Add: where it is from, the commit it will be pinned to, its license and the catalog's trust label. Each part is drawn from its props,
 * for its stories; `AddSkill` reads and writes.
 */
import { useEffect, useState, type ReactNode } from 'react';
import type { SkillGets } from 'objects';
import type { CatalogTrust, SkillInstallPlan } from 'objects';
import type { CatalogChoice } from '../../../contracts/skill-add.contract';
import { CopyId, CutSelect, CutTextField, RadioTile, RadioTileGroup, Reading, ReadingLines, TextLink } from '@/components/look';
import { Refusal } from '@/components/gate/Ask';
import { TrustTag } from '@/components/library/TrustTag';
import { Body, Button, Label, Segment, SegmentedButton } from '@/components/ui/ds';
import type { InstallSource, LibrarySkillChoice } from '@/lib/api/skills';
import { catalogSkillOfferOf } from '@/lib/skills';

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

/**
 * The catalogs, and the skills of the one chosen that the box offers: those neither the list nor your library holds. A catalog with none
 * says why, and a marketplace's plugins are installed on its page.
 * @param props.catalogs The catalogs held.
 * @param props.listed The names of the rows the factory's list holds.
 * @param props.library The names of the skills your library holds.
 * @param props.catalog The chosen catalog's name, or null.
 * @param props.item The chosen skill's name, or null.
 * @param props.onCatalog Called with the catalog chosen.
 * @param props.onItem Called with the skill chosen.
 */
export function CatalogSource({
  catalogs,
  listed,
  library,
  catalog,
  item,
  onCatalog,
  onItem,
}: {
  catalogs: readonly CatalogOption[];
  listed: readonly string[];
  library: readonly string[];
  catalog: string | null;
  item: string | null;
  onCatalog: (name: string) => void;
  onItem: (name: string) => void;
}) {
  if (catalogs.length === 0)
    return (
      <Body size="medium" colorRole="on-surface-variant" data-add-skill-no-catalogs>
        You have no catalog yet. Add one on the <TextLink to="/catalogs">catalogs page</TextLink>, or install from a URL.
      </Body>
    );
  const chosen = catalogs.find((one) => one.name === catalog);
  const offered = (chosen?.items ?? []).filter((one) => catalogSkillOfferOf(one, listed, library).kind === 'add');
  const plugins = (chosen?.items ?? []).some((one) => one.kind === 'plugin');
  return (
    <div className="flex min-w-0 flex-col gap-3" data-add-skill-catalog>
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
              <Label size="large" component="span" id="add-skill-catalog-item">
                Skill
              </Label>
              <RadioTileGroup aria-labelledby="add-skill-catalog-item" value={item ?? ''} onChange={onItem} layout="column">
                {offered.map((one) => (
                  <RadioTile
                    key={one.name}
                    value={one.name}
                    title={one.name}
                    description={one.description ?? ''}
                    data-add-skill-item={one.name}
                  />
                ))}
              </RadioTileGroup>
            </>
          ) : (
            <Body size="medium" colorRole="on-surface-variant" data-add-skill-catalog-none>
              {plugins ? 'This catalog holds plugins, which bring several parts: install one ' : 'This catalog has no skill left to add: '}
              {plugins ? (
                <>
                  on{' '}
                  <TextLink to="/catalogs/$catalog" params={{ catalog: chosen.name }}>
                    its page
                  </TextLink>
                  .
                </>
              ) : (
                <>
                  every skill is in the list or in your library (see{' '}
                  <TextLink to="/catalogs/$catalog" params={{ catalog: chosen.name }}>
                    its page
                  </TextLink>
                  ).
                </>
              )}
            </Body>
          )}
        </div>
      )}
    </div>
  );
}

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
    <div className="flex min-w-0 flex-col gap-3" data-add-skill-url>
      <CutTextField
        label="Source"
        description="owner/repo on GitHub, a GitHub folder URL, a git URL, or the absolute path of a git repository."
        value={source}
        onChange={onSource}
        data-add-skill-source
      />
      <CutTextField label="Skill, where the source holds several" value={skill} onChange={onSkill} data-add-skill-name />
      <div>
        <Button variant="outlined" data-add-skill-look isDisabled={source.trim() === '' || pending} onPress={onLook}>
          {pending ? 'Looking it up…' : 'Look it up'}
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
      <Reading label="Looking the source up…">
        <ReadingLines widths={['w-40', 'w-2/3', 'w-48']} className="gap-2" />
      </Reading>
    );
  if (state.kind === 'refused')
    return (
      <div data-add-skill-refused>
        <Refusal error={state.error} not="Not found" />
        {severalHint && (
          <Body size="small" colorRole="on-surface-variant" className="mt-2" data-add-skill-several>
            If the source holds several skills, pick one in the Skill field, then look it up again.
          </Body>
        )}
      </div>
    );
  const { installed: found, name, description } = state.plan;
  const license = found.license.name ?? found.license.file;
  return (
    <div data-add-skill-plan={name} className="@container flex min-w-0 flex-col gap-2 border border-outline-variant p-3">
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
          <span data-add-skill-commit>
            <CopyId id={found.commit} of="commit" wrap />
          </span>
        </Fact>
        <Fact name="License">{license ?? 'No license found: check you may use it'}</Fact>
        <Fact name="Catalog">{found.catalog === undefined ? 'In no catalog of yours' : <TrustTag trust={found.catalog.trust} />}</Fact>
      </dl>
    </div>
  );
}

/** The two choices the box asks, who gets the skill; the third, the runs in one repository, is the row's own control. */
export type Asked = Extract<SkillGets, 'every-run' | 'named'>;

/** What each choice says. */
const CHOICES: readonly { gets: Asked; title: string; description: string }[] = [
  { gets: 'every-run', title: 'Every run', description: 'Every session of every run in this factory is offered it.' },
  { gets: 'named', title: 'Only where named', description: 'Only the agents and steps that name it get it.' },
];

/**
 * Who gets the skill, asked each time, with neither chosen at first.
 * @param props.gets The choice made, or null.
 * @param props.onChange Called with the choice.
 */
export function GetsAsked({ gets, onChange }: { gets: Asked | null; onChange: (gets: Asked | null) => void }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label size="large" component="span" id="add-skill-gets">
        Who gets it?
      </Label>
      <RadioTileGroup
        aria-labelledby="add-skill-gets"
        value={gets ?? ''}
        onChange={(next) => onChange(CHOICES.find((one) => one.gets === next)?.gets ?? null)}
      >
        {CHOICES.map((one) => (
          <RadioTile key={one.gets} value={one.gets} title={one.title} description={one.description} data-add-skill-gets={one.gets} />
        ))}
      </RadioTileGroup>
    </div>
  );
}

/** Where the skill comes from: your library (and Nemia's own), a catalog, or a URL. */
export type From = 'library' | 'catalog' | 'url';

/** The sources, as the switch names them. */
const SOURCES: readonly { from: From; label: string }[] = [
  { from: 'library', label: 'Your library' },
  { from: 'catalog', label: 'A catalog' },
  { from: 'url', label: 'A URL' },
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
      data-add-skill-from
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[from]}
      onSelectionChange={(keys) => onChange(SOURCES.find((one) => one.from === [...keys][0])?.from ?? 'library')}
      className="flex flex-wrap"
    >
      {SOURCES.map((one) => (
        <Segment key={one.from} id={one.from} data-add-skill-from-choice={one.from} className="flex-none">
          {one.label}
        </Segment>
      ))}
    </SegmentedButton>
  );
}

/** The skill's own line under its name: what it is for, then whose it is. */
const sayOf = (skill: LibrarySkillChoice) =>
  [skill.description, skill.origin === 'builtin' ? "Nemia's own" : 'Your library'].filter((part) => part !== null).join(' · ');

/**
 * The skills of your library and Nemia's own the box offers, one to choose; a line saying so where there are none.
 * @param props.skills The skills offered.
 * @param props.skill The one chosen, or null.
 * @param props.onChange Called with the skill chosen.
 */
export function LibrarySource({
  skills,
  skill,
  onChange,
}: {
  skills: readonly LibrarySkillChoice[];
  skill: string | null;
  onChange: (name: string) => void;
}) {
  if (skills.length === 0)
    return (
      <Body size="medium" colorRole="on-surface-variant" data-add-skill-none>
        Every skill of your library is in this factory's list already.
      </Body>
    );
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Label size="large" component="span" id="add-skill-which">
        Skill
      </Label>
      <RadioTileGroup aria-labelledby="add-skill-which" value={skill ?? ''} onChange={onChange} layout="column">
        {skills.map((one) => (
          <RadioTile key={one.name} value={one.name} title={one.name} description={sayOf(one)} data-add-skill-choice={one.name} />
        ))}
      </RadioTileGroup>
    </div>
  );
}

/**
 * What the person has chosen of a source, and the source to look up it names: a catalog's skill at once, a URL once it is looked up.
 * @param catalogs The catalogs held, whose repository a chosen skill is fetched from.
 * @param onSource Called with the source to look up, or null where none is asked.
 */
export function useSourceChoice(catalogs: readonly CatalogOption[], onSource: (source: InstallSource | null) => void) {
  const [from, setFrom] = useState<From>('library');
  const [catalog, setCatalog] = useState<string | null>(null);
  const [item, setItem] = useState<string | null>(null);
  const [url, setUrl] = useState('');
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
