/**
 * The Add box of a factory's Skills page: a skill of your library, one of Nemia's own, one of a catalog or one from a URL, added to the
 * factory's list, and who gets it, each time — Every run, or Only where named — with neither chosen at first, so Add waits for it. From a
 * catalog or a URL the box first looks the source up (a dry run of the install) and shows its source, commit, license and the catalog's
 * trust label; Add then installs that commit into your library and adds the skill, in one press. A skill the list already holds, one whose
 * SKILL.md does not read, and one of Nemia's own that your library has too, are not offered from your library (`skillAddOfferOf`).
 *
 * `AddSkillForm` is the form alone, drawn from its props, for its stories; `AddSkill` reads, looks up and writes, and puts the
 * form in a dialog that scrolls inside itself when the window is short or narrow.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { XIcon } from 'lucide-react';
import type { Catalog, SkillInstallPlan } from 'objects';
import { Refusal } from '@/components/gate/Ask';
import { CutFrame, CutPress, Reading, ReadingLines } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Button, IconButton, ModalDialog, Title } from '@/components/ui/ds';
import { CUT_MODAL } from '@/lib/classes';
import { skillAddOfferOf } from '@/lib/skills';
import { catalogsQuery } from '@/lib/api/catalogs';
import {
  factorySkillTableQuery,
  installSkill,
  librarySkillChoicesQuery,
  setSkillGets,
  skillInstallPlanQuery,
  type InstallSource,
  type LibrarySkillChoice,
} from '@/lib/api/skills';
import {
  CatalogSource,
  GetsAsked,
  LibrarySource,
  PlanFacts,
  SourceSwitch,
  UrlSource,
  useSourceChoice,
  type Asked,
  type CatalogOption,
  type From,
  type PlanState,
} from './AddFromSource';

/** What the person asks to add: a skill of your library, or one to install from a source at the commit shown, and who gets it. */
type Added = { from: 'library'; name: string; gets: Asked } | { from: 'source'; source: InstallSource; gets: Asked };

/**
 * What Add would do, or null while something is missing: who gets it, the skill, and, from a source, a look that has read.
 * @param from Where the skill comes from.
 * @param skill The skill of your library chosen, or null.
 * @param gets Who gets it, or null.
 * @param wanted The source to look up, or null.
 * @param plan Where the look at it stands.
 */
function askedOf(from: From, skill: string | null, gets: Asked | null, wanted: InstallSource | null, plan: PlanState) {
  if (gets === null) return null;
  if (from === 'library') return skill === null ? null : ({ from: 'library', name: skill, gets } satisfies Added);
  if (wanted === null || plan.kind !== 'read') return null;
  return { from: 'source', source: { ...wanted, commit: plan.plan.installed.commit }, gets } satisfies Added;
}

/**
 * The form: where the skill comes from, the skill (or the look at its source), who gets it, and Add, held until both are chosen (and,
 * from a catalog or a URL, until the look has read) and pending while the writes are out. A refusal is shown in the api's words.
 * @param props.skills The library's skills the box offers (`skillAddOfferOf` answered `add`).
 * @param props.catalogs The catalogs held, with their items.
 * @param props.listed The names of the rows the factory's list holds.
 * @param props.library The names of the skills your library holds.
 * @param props.plan Where the look at the chosen source stands.
 * @param props.onSource Called with the source to look up, or null where none is asked.
 * @param props.pending Whether the writes are out.
 * @param props.error The api's refusal of the last add, or null.
 * @param props.onAdd Called with what to add and who gets it.
 * @param props.onCancel Called where the person closes the box.
 */
export function AddSkillForm({
  skills,
  catalogs = [],
  listed = [],
  library = [],
  plan = { kind: 'idle' },
  onSource = () => {},
  pending = false,
  error = null,
  onAdd,
  onCancel,
}: {
  skills: readonly LibrarySkillChoice[];
  catalogs?: readonly CatalogOption[];
  listed?: readonly string[];
  library?: readonly string[];
  plan?: PlanState;
  onSource?: (source: InstallSource | null) => void;
  pending?: boolean;
  error?: Error | null;
  onAdd: (added: Added) => void;
  onCancel: () => void;
}) {
  const [skill, setSkill] = useState<string | null>(null);
  const [gets, setGets] = useState<Asked | null>(null);
  const choice = useSourceChoice(catalogs, onSource);
  const { from, wanted } = choice;
  const asked = askedOf(from, skill, gets, wanted, plan);
  return (
    <form
      data-add-skill
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (asked !== null && !pending) onAdd(asked);
      }}
    >
      <SourceSwitch from={from} onChange={choice.setFrom} />
      {from === 'library' && <LibrarySource skills={skills} skill={skill} onChange={setSkill} />}
      {from === 'catalog' && (
        <CatalogSource
          catalogs={catalogs}
          listed={listed}
          library={library}
          catalog={choice.catalog}
          item={choice.item}
          onCatalog={choice.pickCatalog}
          onItem={choice.setItem}
        />
      )}
      {from === 'url' && (
        <UrlSource
          source={choice.url}
          skill={choice.urlSkill}
          onSource={choice.typeUrl}
          onSkill={choice.typeSkill}
          onLook={choice.look}
          pending={plan.kind === 'reading'}
        />
      )}
      {from !== 'library' && (
        <PlanFacts state={wanted === null ? { kind: 'idle' } : plan} severalHint={from === 'url' && (wanted?.skill ?? '') === ''} />
      )}
      {(from !== 'library' || skills.length > 0) && <GetsAsked gets={gets} onChange={setGets} />}
      <div className="flex flex-wrap items-center gap-2">
        <CutPress type="submit" data-add-skill-press pending={pending} isDisabled={asked === null}>
          Add
        </CutPress>
        <Button variant="outlined" data-add-skill-cancel onPress={onCancel}>
          Cancel
        </Button>
      </div>
      {error !== null && <Refusal error={error} not="Not added" />}
    </form>
  );
}

/**
 * The writes of an add: the skill's name given to the factory's list, after an install of its source where it comes from one. Where the
 * list refuses after the install, the refusal says the skill is in your library now.
 * @param factory The factory's name.
 * @param onClose Called after an add.
 */
function useAdd(factory: string, onClose: () => void) {
  const queryClient = useQueryClient();
  const reload = () => Promise.all(['skills', 'library', 'catalogs'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
  return useMutation({
    mutationFn: async (added: Added) => {
      if (added.from === 'library') return setSkillGets(factory, added.name, added.gets);
      const made = await installSkill(added.source).catch(async (e: unknown) => {
        await queryClient.invalidateQueries({ queryKey: ['install-plan'] });
        throw e;
      });
      try {
        return await setSkillGets(factory, made.metadata.name, added.gets);
      } catch (e) {
        await reload();
        throw new Error(
          `${made.metadata.name} is now in your library, but adding it to the list was refused: ${e instanceof Error ? e.message : String(e)} Add it from Your library.`,
          { cause: e },
        );
      }
    },
    onSuccess: async () => {
      await reload();
      onClose();
    },
  });
}

/** The catalogs held, as the box reads them. */
const optionsOf = (catalogs: readonly Catalog[]) =>
  catalogs.map((one) => ({
    name: one.metadata.name,
    trust: one.spec.trust,
    url: one.status.url,
    items: one.status.items.map(({ name, kind, installed, description }) => ({ name, kind, installed, description })),
  })) satisfies CatalogOption[];

/** Where a look at `source` stands, from its query. */
const planOf = (source: InstallSource | null, looked: { data?: SkillInstallPlan; error: unknown }) => {
  if (source === null) return { kind: 'idle' } satisfies PlanState;
  if (looked.data !== undefined) return { kind: 'read', plan: looked.data } satisfies PlanState;
  if (looked.error instanceof Error) return { kind: 'refused', error: looked.error } satisfies PlanState;
  return { kind: 'reading' } satisfies PlanState;
};

/**
 * The Add box in its dialog: reads the library's skills, the catalogs and the factory's list, looks a chosen source up, and writes the add.
 * @param props.factory The factory's name.
 * @param props.isOpen Whether the box is open.
 * @param props.onClose Called to close it, after an add too.
 */
export function AddSkill({ factory, isOpen, onClose }: { factory: string; isOpen: boolean; onClose: () => void }) {
  const library = useQuery({ ...librarySkillChoicesQuery(), enabled: isOpen });
  const table = useQuery({ ...factorySkillTableQuery(factory), enabled: isOpen });
  const catalogs = useQuery({ ...catalogsQuery, enabled: isOpen });
  const [source, setSource] = useState<InstallSource | null>(null);
  const looked = useQuery({ ...skillInstallPlanQuery(source), enabled: isOpen && source !== null });
  const add = useAdd(factory, onClose);
  const listed = (table.data ?? []).map((row) => row.name);
  const close = () => {
    add.reset();
    onClose();
  };
  const read = library.error ?? table.error ?? catalogs.error;
  return (
    <ModalDialog isOpen={isOpen} onClose={close} title={`Add a skill to ${factory}`} className={CUT_MODAL}>
      {isOpen && (
        <CutFrame size={24} className="w-[640px] max-w-full">
          <div className="flex max-h-[calc(100dvh-2rem-2px)] flex-col gap-4 overflow-y-auto p-4">
            <div className="flex items-center justify-between gap-4">
              <Title size="medium" component="h2" className="m-0">
                Add a skill
              </Title>
              <IconButton variant="standard" size="xsmall" icon={XIcon} aria-label="Close" onPress={close} className="shrink-0" />
            </div>
            {read instanceof Error ? (
              <ReadTrouble what="your library" error={read} className="text-on-surface-variant" />
            ) : library.data === undefined || table.data === undefined || catalogs.data === undefined ? (
              <Reading label="Reading your library…">
                <ReadingLines widths={['w-40', 'w-2/3', 'w-48']} className="gap-2" />
              </Reading>
            ) : (
              <AddSkillForm
                skills={library.data.filter((one) => skillAddOfferOf(one, listed).kind === 'add')}
                catalogs={optionsOf(catalogs.data)}
                listed={listed}
                library={library.data.filter((one) => one.origin === 'user').map((one) => one.name)}
                plan={planOf(source, looked)}
                onSource={setSource}
                pending={add.isPending}
                error={add.error}
                onAdd={(added) => add.mutate(added)}
                onCancel={close}
              />
            )}
          </div>
        </CutFrame>
      )}
    </ModalDialog>
  );
}
