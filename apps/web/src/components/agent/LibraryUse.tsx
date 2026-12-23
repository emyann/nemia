/**
 * What a skill of the store's library is to the factories: *Used by*, each factory linked to its Skills page, and Remove, offered for one
 * of yours no factory uses (`librarySkillRemoveOf`) and asked twice: the first press names the folder that goes, the second removes it at
 * the version read here. The api's refusal — a folder changed since, or one a factory has taken up meanwhile — is shown beside it.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Pending, Reading, ReadingLines, TextLink } from '@/components/look';
import { Body, Button } from '@/components/ui/ds';
import { invalidateSkills } from '@/lib/agentWrites';
import { librarySkillQuery, removeLibrarySkill, type LibrarySkill } from '@/lib/api/skills';
import { ink } from '@/lib/meaning';
import { librarySkillRemoveOf } from '@/lib/skills';

/** Remove, asked twice, of the skill `name` as it was read. */
function Remove({
  name,
  skill,
  givers,
  onRemoved,
}: {
  name: string;
  skill: LibrarySkill;
  givers: readonly string[];
  onRemoved: () => Promise<void> | void;
}) {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const remove = useMutation({
    mutationFn: () => removeLibrarySkill(name, skill.version),
    onSuccess: async () => {
      await onRemoved();
      await invalidateSkills(queryClient);
    },
  });
  if (!asking)
    return (
      <Button variant="outlined" size="xsmall" data-library-skill-remove onPress={() => setAsking(true)}>
        Remove…
      </Button>
    );
  return (
    <div data-library-skill-asks className="flex min-w-0 basis-full flex-wrap items-center gap-2">
      <Body size="small" component="p" className="m-0 min-w-0 basis-full [overflow-wrap:anywhere]">
        Remove <span className="font-mono">{skill.dir}</span> and every file in it?
        {givers.length > 0 && <span data-library-skill-givers> Still given by {givers.join(', ')}.</span>}
      </Body>
      <Button
        icon={remove.isPending ? Pending : undefined}
        variant="tonal"
        color="error"
        size="xsmall"
        onPress={() => remove.mutate()}
        isDisabled={remove.isPending}
      >
        {remove.isPending ? 'Removing…' : 'Remove'}
      </Button>
      <Button
        variant="outlined"
        size="xsmall"
        onPress={() => {
          remove.reset();
          setAsking(false);
        }}
        isDisabled={remove.isPending}
      >
        Keep it
      </Button>
      {remove.error !== null && (
        <Body
          size="small"
          component="p"
          role="alert"
          data-library-skill-refused
          className={`m-0 basis-full [overflow-wrap:anywhere] ${ink.failure}`}
        >
          Not removed: {remove.error.message}
        </Body>
      )}
    </div>
  );
}

/**
 * The factories that use a skill of the store's library, and its Remove.
 * @param props.origin Whose skill it is: yours, or Nemia's own.
 * @param props.name The skill's name.
 * @param props.givers The agents that give it, named before it is removed: one no factory uses would be left naming a skill that is gone.
 * @param props.onRemoved Called once it is removed, to leave its page.
 */
export function LibraryUse({
  origin,
  name,
  givers,
  onRemoved,
}: {
  origin: 'user' | 'builtin';
  name: string;
  givers: readonly string[];
  onRemoved: () => Promise<void> | void;
}) {
  const { data: skill, error } = useQuery(librarySkillQuery(origin, name));
  if (error instanceof Error && skill === undefined)
    return <ReadTrouble what="who uses it" error={error} className="text-on-surface-variant" />;
  if (skill === undefined)
    return (
      <Reading label="Reading factories…">
        <Body size="small" component="div">
          <ReadingLines widths={['w-40']} />
        </Body>
      </Reading>
    );
  return (
    <div data-library-skill-use className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
      <Body size="small" component="p" className="m-0 min-w-0 [overflow-wrap:anywhere]">
        {skill.factories.length === 0 ? (
          <span className="text-on-surface-variant">No factory uses it.</span>
        ) : (
          <>
            <span className="text-on-surface-variant">Used by</span>{' '}
            {skill.factories.map((factory, at) => (
              <span key={factory} data-library-skill-factory={factory}>
                {at > 0 && ', '}
                <TextLink to="/factories/$factory/skills" params={{ factory }}>
                  {factory}
                </TextLink>
              </span>
            ))}
          </>
        )}
      </Body>
      {librarySkillRemoveOf(skill).kind === 'remove' && <Remove name={name} skill={skill} givers={givers} onRemoved={onRemoved} />}
    </div>
  );
}
