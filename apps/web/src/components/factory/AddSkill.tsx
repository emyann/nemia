/**
 * The Add box of a factory's Skills page: a skill of your library, or one of Nemia's own, added to the factory's list, and who gets it,
 * each time — Every run, or Only where named — with neither chosen at first, so Add waits for it. A skill the list already holds, one
 * whose SKILL.md does not read, and one of Nemia's own that your library has too, are not offered (`skillAddOfferOf`). It installs
 * nothing: a new skill is added in the Library, which it links.
 *
 * `AddSkillForm` is the form alone, drawn from its props, for its stories; `AddSkill` reads and writes, and puts the form in a dialog
 * that scrolls inside itself when the window is short or narrow.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { XIcon } from 'lucide-react';
import type { SkillGets } from 'objects';
import { Refusal } from '@/components/gate/Ask';
import { CutFrame, CutPress, RadioTile, RadioTileGroup, Reading, ReadingLines, TextLink } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Body, Button, IconButton, Label, ModalDialog, Title } from '@/components/ui/ds';
import { CUT_MODAL } from '@/lib/classes';
import { skillAddOfferOf } from '@/lib/skills';
import { factorySkillTableQuery, librarySkillChoicesQuery, setSkillGets, type LibrarySkillChoice } from '@/lib/api/skills';

/** The two choices the box asks, who gets the skill; the third, the runs in one repository, is the row's own control. */
type Asked = Extract<SkillGets, 'every-run' | 'named'>;

/** What each choice says. */
const CHOICES: readonly { gets: Asked; title: string }[] = [
  { gets: 'every-run', title: 'Every run' },
  { gets: 'named', title: 'Only where named' },
];

/**
 * Who gets the skill, asked each time, with neither chosen at first.
 * @param props.gets The choice made, or null.
 * @param props.onChange Called with the choice.
 */
function GetsAsked({ gets, onChange }: { gets: Asked | null; onChange: (gets: Asked | null) => void }) {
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
          <RadioTile key={one.gets} value={one.gets} title={one.title} data-add-skill-gets={one.gets} />
        ))}
      </RadioTileGroup>
    </div>
  );
}

/** What the person asks to add: a skill of the library, and who gets it. */
type Added = { name: string; gets: Asked };

/** The skill's own line under its name: what it is for, then whose it is. */
const sayOf = (skill: LibrarySkillChoice) =>
  [skill.description, skill.origin === 'builtin' ? 'Built in' : 'Library'].filter((part) => part !== null).join(' · ');

/**
 * The skills of your library and Nemia's own the box offers, one to choose; a line saying so where there are none.
 * @param props.skills The skills offered.
 * @param props.skill The one chosen, or null.
 * @param props.onChange Called with the skill chosen.
 */
function LibrarySource({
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
        Nothing to add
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
 * The form: the skill, who gets it, and Add, held until both are chosen and pending while the write is out, over the way to the Library
 * for a skill it does not hold. A refusal is shown in the api's words.
 * @param props.skills The library's skills the box offers (`skillAddOfferOf` answered `add`).
 * @param props.pending Whether the write is out.
 * @param props.error The api's refusal of the last add, or null.
 * @param props.onAdd Called with what to add and who gets it.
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
  onAdd: (added: Added) => void;
  onCancel: () => void;
}) {
  const [skill, setSkill] = useState<string | null>(null);
  const [gets, setGets] = useState<Asked | null>(null);
  const asked = skill === null || gets === null ? null : { name: skill, gets };
  return (
    <form
      data-add-skill
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (asked !== null && !pending) onAdd(asked);
      }}
    >
      <LibrarySource skills={skills} skill={skill} onChange={setSkill} />
      <Body size="medium" component="p" className="m-0 text-on-surface-variant" data-add-skill-new>
        Not here?{' '}
        <TextLink to="/library" search={{ add: 'skill' }}>
          Add it to the Library
        </TextLink>
        .
      </Body>
      {skills.length > 0 && <GetsAsked gets={gets} onChange={setGets} />}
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
 * The Add box in its dialog: reads the library's skills and the factory's list, and writes the add.
 * @param props.factory The factory's name.
 * @param props.isOpen Whether the box is open.
 * @param props.onClose Called to close it, after an add too.
 */
export function AddSkill({ factory, isOpen, onClose }: { factory: string; isOpen: boolean; onClose: () => void }) {
  const library = useQuery({ ...librarySkillChoicesQuery(), enabled: isOpen });
  const table = useQuery({ ...factorySkillTableQuery(factory), enabled: isOpen });
  const queryClient = useQueryClient();
  const add = useMutation({
    mutationFn: ({ name, gets }: Added) => setSkillGets(factory, name, gets),
    onSuccess: async () => {
      await Promise.all(['skills', 'library'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
      onClose();
    },
  });
  const listed = (table.data ?? []).map((row) => row.name);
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
              <Reading label="Reading library…">
                <ReadingLines widths={['w-40', 'w-2/3', 'w-48']} className="gap-2" />
              </Reading>
            ) : (
              <AddSkillForm
                skills={library.data.filter((one) => skillAddOfferOf(one, listed).kind === 'add')}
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
