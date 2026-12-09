/**
 * The Add box of a factory's Skills page: a skill of your library, or one of Nemia's own, added to the factory's list, and who gets it,
 * each time — Every run, or Only where named — with neither chosen at first, so Add waits for both. A skill the list already holds, one
 * whose SKILL.md does not read, and one of Nemia's own that your library has too, are not offered (`skillAddOfferOf`).
 *
 * `AddSkillForm` is the form alone, drawn from its props, for its stories; `AddSkill` reads the library, writes the add, and puts the
 * form in a dialog that scrolls inside itself when the window is short or narrow.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { XIcon } from 'lucide-react';
import type { SkillGets } from 'objects';
import { Refusal } from '@/components/gate/Ask';
import { CutFrame, CutPress, RadioTile, RadioTileGroup, Reading, ReadingLines } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Body, Button, IconButton, Label, ModalDialog, Title } from '@/components/ui/ds';
import { CUT_MODAL } from '@/lib/classes';
import { skillAddOfferOf } from '@/lib/skills';
import { factorySkillTableQuery, librarySkillChoicesQuery, setSkillGets, type LibrarySkillChoice } from '@/lib/api/skills';

/** The two choices the box asks, who gets the skill; the third, the runs in one repository, is the row's own control. */
type Asked = Extract<SkillGets, 'every-run' | 'named'>;

/** What each choice says. */
const CHOICES: readonly { gets: Asked; title: string; description: string }[] = [
  { gets: 'every-run', title: 'Every run', description: 'Every session of every run in this factory is offered it.' },
  { gets: 'named', title: 'Only where named', description: 'Only the agents and steps that name it get it.' },
];

/** The skill's own line under its name: what it is for, then whose it is. */
const sayOf = (skill: LibrarySkillChoice) =>
  [skill.description, skill.origin === 'builtin' ? "Nemia's own" : 'Your library'].filter((part) => part !== null).join(' · ');

/**
 * The form: the skills offered, who gets the one chosen, and Add, held until both are chosen and pending while the write is out. A
 * refusal is shown in the api's words under the buttons.
 * @param props.skills The library's skills the box offers (`skillAddOfferOf` answered `add`).
 * @param props.pending Whether the write is out.
 * @param props.error The api's refusal of the last add, or null.
 * @param props.onAdd Called with the skill's name and who gets it.
 * @param props.onCancel Called where the person closes the box.
 */
export function AddSkillForm({
  skills,
  pending = false,
  error = null,
  onAdd,
  onCancel,
}: {
  skills: readonly LibrarySkillChoice[];
  pending?: boolean;
  error?: Error | null;
  onAdd: (name: string, gets: Asked) => void;
  onCancel: () => void;
}) {
  const [skill, setSkill] = useState<string | null>(null);
  const [gets, setGets] = useState<Asked | null>(null);
  const ready = skill !== null && gets !== null;
  return (
    <form
      data-add-skill
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready && !pending) onAdd(skill, gets);
      }}
    >
      {skills.length === 0 ? (
        <Body size="medium" colorRole="on-surface-variant" data-add-skill-none>
          Every skill of your library is in this factory's list already.
        </Body>
      ) : (
        <>
          <div className="flex min-w-0 flex-col gap-2">
            <Label size="large" component="span" id="add-skill-which">
              Skill
            </Label>
            <RadioTileGroup aria-labelledby="add-skill-which" value={skill ?? ''} onChange={setSkill} layout="column">
              {skills.map((one) => (
                <RadioTile key={one.name} value={one.name} title={one.name} description={sayOf(one)} data-add-skill-choice={one.name} />
              ))}
            </RadioTileGroup>
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <Label size="large" component="span" id="add-skill-gets">
              Who gets it?
            </Label>
            <RadioTileGroup
              aria-labelledby="add-skill-gets"
              value={gets ?? ''}
              onChange={(next) => setGets(CHOICES.find((one) => one.gets === next)?.gets ?? null)}
            >
              {CHOICES.map((one) => (
                <RadioTile key={one.gets} value={one.gets} title={one.title} description={one.description} data-add-skill-gets={one.gets} />
              ))}
            </RadioTileGroup>
          </div>
        </>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <CutPress type="submit" data-add-skill-press pending={pending} isDisabled={!ready}>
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
 * The Add box in its dialog: reads the library's skills and the factory's list, offers each skill the list lacks, and writes the add.
 * @param props.factory The factory's name.
 * @param props.isOpen Whether the box is open.
 * @param props.onClose Called to close it, after an add too.
 */
export function AddSkill({ factory, isOpen, onClose }: { factory: string; isOpen: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const library = useQuery({ ...librarySkillChoicesQuery(), enabled: isOpen });
  const table = useQuery({ ...factorySkillTableQuery(factory), enabled: isOpen });
  const add = useMutation({
    mutationFn: ({ name, gets }: { name: string; gets: Asked }) => setSkillGets(factory, name, gets),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['skills'] }),
        queryClient.invalidateQueries({ queryKey: ['library'] }),
      ]);
      onClose();
    },
  });
  const listed = (table.data ?? []).map((row) => row.name);
  const offered = (library.data ?? []).filter((one) => skillAddOfferOf(one, listed).kind === 'add');
  const close = () => {
    add.reset();
    onClose();
  };
  const read = library.error ?? table.error;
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
            ) : library.data === undefined || table.data === undefined ? (
              <Reading label="Reading your library…">
                <ReadingLines widths={['w-40', 'w-2/3', 'w-48']} className="gap-2 text-body-medium" />
              </Reading>
            ) : (
              <AddSkillForm
                skills={offered}
                pending={add.isPending}
                error={add.error}
                onAdd={(name, gets) => add.mutate({ name, gets })}
                onCancel={close}
              />
            )}
          </div>
        </CutFrame>
      )}
    </ModalDialog>
  );
}
