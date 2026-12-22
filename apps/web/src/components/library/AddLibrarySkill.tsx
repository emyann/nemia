/**
 * The Library's Add: a skill from a URL or a catalog, installed into your library once. The source is looked up first (a dry run of the
 * install) and its source, commit, license and the catalog's trust label shown; Add then installs that commit, and leads to the skill's
 * page. No factory is asked here: each picks the skill from the library on its own Skills page.
 *
 * `AddLibrarySkillForm` is the form alone, drawn from its props, for its stories; `AddLibrarySkill` reads, looks up and writes, and puts
 * the form in a dialog that scrolls inside itself when the window is short or narrow.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { XIcon } from 'lucide-react';
import type { Catalog, SkillInstallPlan } from 'objects';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Refusal } from '@/components/gate/Ask';
import { CutFrame, CutPress, Reading, ReadingLines } from '@/components/look';
import { Button, IconButton, ModalDialog, Title } from '@/components/ui/ds';
import { invalidateSkills } from '@/lib/agentWrites';
import { catalogsQuery } from '@/lib/api/catalogs';
import { installSkill, librarySkillChoicesQuery, skillInstallPlanQuery, type InstallSource } from '@/lib/api/skills';
import { CUT_MODAL } from '@/lib/classes';
import { definitionLink } from '@/lib/factoryAddress';
import { CatalogSource, PlanFacts, SourceSwitch, UrlSource, useSourceChoice, type CatalogOption, type PlanState } from './SkillSource';

/**
 * The form: the source, what the look at it found, and Add, held until the look has read and pending while the install is out. A refusal
 * is shown in the api's words.
 * @param props.catalogs The catalogs held, with their items.
 * @param props.library The names of the skills your library holds.
 * @param props.link The source the URL is filled with at first.
 * @param props.plan Where the look at the chosen source stands.
 * @param props.onSource Called with the source to look up, or null where none is asked.
 * @param props.pending Whether the install is out.
 * @param props.error The api's refusal of the last add, or null.
 * @param props.onAdd Called with the source to install, at the commit shown.
 * @param props.onCancel Called where the person closes the box.
 */
export function AddLibrarySkillForm({
  catalogs,
  library,
  link = '',
  plan,
  onSource,
  pending = false,
  error = null,
  onAdd,
  onCancel,
}: {
  catalogs: readonly CatalogOption[];
  library: readonly string[];
  link?: string;
  plan: PlanState;
  onSource: (source: InstallSource | null) => void;
  pending?: boolean;
  error?: Error | null;
  onAdd: (source: InstallSource) => void;
  onCancel: () => void;
}) {
  const choice = useSourceChoice(catalogs, onSource, link);
  const { from, wanted } = choice;
  const asked = wanted !== null && plan.kind === 'read' ? { ...wanted, commit: plan.plan.installed.commit } : null;
  return (
    <form
      data-library-add-skill
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (asked !== null && !pending) onAdd(asked);
      }}
    >
      <SourceSwitch from={from} onChange={choice.setFrom} />
      {from === 'url' ? (
        <UrlSource
          source={choice.url}
          skill={choice.urlSkill}
          onSource={choice.typeUrl}
          onSkill={choice.typeSkill}
          onLook={choice.look}
          pending={wanted !== null && plan.kind === 'reading'}
        />
      ) : (
        <CatalogSource
          catalogs={catalogs}
          library={library}
          catalog={choice.catalog}
          item={choice.item}
          onCatalog={choice.pickCatalog}
          onItem={choice.setItem}
        />
      )}
      <PlanFacts state={wanted === null ? { kind: 'idle' } : plan} severalHint={from === 'url' && (wanted?.skill ?? '') === ''} />
      <div className="flex flex-wrap items-center gap-2">
        <CutPress type="submit" data-library-add-skill-press pending={pending} isDisabled={asked === null}>
          Add
        </CutPress>
        <Button variant="outlined" data-library-add-skill-cancel onPress={onCancel}>
          Cancel
        </Button>
      </div>
      {error !== null && <Refusal error={error} not="Not added" />}
    </form>
  );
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
 * The Library's Add in its dialog: reads your library's skills and the catalogs, looks a chosen source up, installs it, and opens the
 * page of the skill added.
 * @param props.isOpen Whether the box is open.
 * @param props.link The source the URL is filled with, from the address; none for an empty one.
 * @param props.onClose Called to close it.
 */
export function AddLibrarySkill({ isOpen, link, onClose }: { isOpen: boolean; link?: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const library = useQuery({ ...librarySkillChoicesQuery(), enabled: isOpen });
  const catalogs = useQuery({ ...catalogsQuery, enabled: isOpen });
  const [source, setSource] = useState<InstallSource | null>(null);
  const looked = useQuery({ ...skillInstallPlanQuery(source), enabled: isOpen && source !== null });
  const add = useMutation({
    mutationFn: installSkill,
    onSuccess: async (made) => {
      await invalidateSkills(queryClient);
      await navigate(definitionLink('skill', 'user', made.metadata.name, {}));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['install-plan'] }),
  });
  const close = () => {
    add.reset();
    onClose();
  };
  const read = library.error ?? catalogs.error;
  return (
    <ModalDialog isOpen={isOpen} onClose={close} title="Add a skill to your library" className={CUT_MODAL}>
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
            ) : library.data === undefined || catalogs.data === undefined ? (
              <Reading label="Reading library…">
                <ReadingLines widths={['w-40', 'w-2/3', 'w-48']} className="gap-2" />
              </Reading>
            ) : (
              <AddLibrarySkillForm
                catalogs={optionsOf(catalogs.data)}
                library={library.data.filter((one) => one.origin === 'user').map((one) => one.name)}
                link={link}
                plan={planOf(source, looked)}
                onSource={setSource}
                pending={add.isPending}
                error={add.error}
                onAdd={(asked) => add.mutate(asked)}
                onCancel={close}
              />
            )}
          </div>
        </CutFrame>
      )}
    </ModalDialog>
  );
}
